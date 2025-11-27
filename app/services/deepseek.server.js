import Redis from 'ioredis';

// Redis client for rate limiting and caching
// Ensure REDIS_URL is in your .env (e.g., redis://localhost:6379)
const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
  retryStrategy: (times) => {
    if (times > 3) return null; // Stop retrying after 3 attempts
    return Math.min(times * 200, 1000); // Exponential backoff
  },
  lazyConnect: true, // Don't connect until first command
});

// Connect on startup
redis.connect().catch(err => {
  console.warn('⚠️  Redis connection failed (rate limiting disabled):', err.message);
});

export class DeepSeekService {
  constructor() {
    this.apiKey = process.env.DEEPSEEK_API_KEY;
    this.baseUrl = 'https://api.deepseek.com';
    this.model = 'deepseek-chat';
    this.maxRetries = 3;
    this.timeout = 30000; // 30 seconds
  }

  /**
   * Rate limiter: Check if shop can make request
   */
  async checkRateLimit(shop) {
    if (!shop || redis.status !== 'ready') return; // Skip if no shop or Redis down
    
    try {
      const key = `ratelimit:${shop}`;
      const limit = parseInt(process.env.MAX_REQUESTS_PER_MINUTE) || 20;
      
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, 60); // 1 minute window
      }
      
      if (count > limit) {
        throw new Error(`Rate limit exceeded. Please wait a moment.`);
      }
      
      return { remaining: limit - count, limit };
    } catch (error) {
      console.warn('Rate limit check failed:', error.message);
      // Continue without rate limiting if Redis fails
    }
  }

  /**
   * Generate product description using DeepSeek
   */
  async generateDescription({ product, vibe, format, keywords, includeSocials, shop }) {
    // 1. Check rate limit
    await this.checkRateLimit(shop);

    // 2. Check cache first (Save money)
    const cacheKey = this.getCacheKey({ productId: product.id, vibe, format, keywords, includeSocials });
    
    if (redis.status === 'ready') {
      try {
        const cached = await redis.get(cacheKey);
        if (cached) {
          console.log(`✅ Cache hit for product ${product.id}`);
          return JSON.parse(cached);
        }
      } catch (error) {
        console.warn('Cache read failed:', error.message);
      }
    }

    // 3. Build prompt
    const prompt = this.buildPrompt({ product, vibe, format, keywords, includeSocials });

    // 4. Call DeepSeek API with retry logic
    let lastError;
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const result = await this.callDeepSeekAPI(prompt);
        
        // Cache result for 24 hours
        if (redis.status === 'ready') {
          try {
            await redis.setex(cacheKey, 86400, JSON.stringify(result));
          } catch (error) {
            console.warn('Cache write failed:', error.message);
          }
        }
        
        // Track usage stats
        if (shop) await this.incrementUsage(shop);

        return result;
      } catch (error) {
        lastError = error;
        console.error(`❌ Attempt ${attempt}/${this.maxRetries} failed:`, error.message);
        
        if (attempt < this.maxRetries) {
          // Exponential backoff: 1s, 2s, 4s
          await this.sleep(1000 * Math.pow(2, attempt - 1));
        }
      }
    }
    throw new Error(`Generation failed: ${lastError.message}`);
  }

  /**
   * Call DeepSeek API
   */
  async callDeepSeekAPI(prompt) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          messages: [
            {
              role: 'system',
              content: 'You are an expert e-commerce copywriter. Generate compelling product descriptions in the requested style and format. Return ONLY valid JSON with no markdown formatting.'
            },
            {
              role: 'user',
              content: prompt
            }
          ],
          temperature: 0.8, // Slightly higher for creativity
          max_tokens: 1500,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`DeepSeek API error (${response.status}): ${error}`);
      }

      const data = await response.json();
      
      if (!data.choices || !data.choices[0]) {
        throw new Error('Invalid response from DeepSeek API');
      }

      // Parse the JSON response
      const content = data.choices[0].message.content;
      return this.parseAIResponse(content);

    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error('DeepSeek API request timed out');
      }
      throw error;
    }
  }

  /**
   * Build the AI prompt based on product and settings
   */
  buildPrompt({ product, vibe, format, keywords, includeSocials }) {
    const { title, description, metafields = [] } = product;
    
    // Vibe templates
    const vibeInstructions = {
      edgy: 'Write bold, confident copy that challenges the status quo. Use direct language. Focus on status and performance.',
      minimalist: 'Write clean, concise copy focused on essential features. Avoid adjectives. Every word must earn its place.',
      roast: 'Write brutally honest "Real Talk" copy. Compare this product favorably against inferior alternatives. Be persuasive but slightly aggressive.'
    };

    const formatInstructions = {
      paragraph: 'Write 2-3 compelling paragraphs in flowing prose using HTML <p> tags.',
      bullets: 'Write 4-6 bullet points using HTML <ul><li><strong>Label:</strong> Description</li></ul> format.'
    };

    return `Generate a product description with the following requirements:
PRODUCT CONTEXT:
- Title: ${title}
- Old Description: ${description || 'None'}
- Technical Specs (Metafields): ${metafields.length > 0 ? metafields.join(', ') : 'None available'}

STYLE REQUIREMENTS:
- Vibe: ${vibeInstructions[vibe] || vibeInstructions.edgy}
- Format: ${formatInstructions[format] || formatInstructions.paragraph}
${keywords ? `- SEO Keywords to include naturally: ${keywords}` : ''}
${includeSocials ? `- SOCIAL MEDIA: Also generate a Twitter/X post (max 280 chars) and an Instagram caption (2-3 lines with hashtags).` : ''}

OUTPUT FORMAT (Strict JSON - no markdown, no code blocks):
{
  "description": "<p>Your HTML description here...</p>",
  ${includeSocials ? '"socials": { "twitter": "...", "instagram": "..." }' : '"socials": null'}
}
Return ONLY the JSON object above. No explanations, no markdown code blocks, no backticks.`.trim();
  }

  /**
   * Parse AI response and validate
   */
  parseAIResponse(content) {
    try {
      // Clean markdown code blocks if the AI adds them
      let cleaned = content.trim();
      if (cleaned.startsWith('```json')) {
        cleaned = cleaned.replace(/^```json\s*/, '').replace(/\s*```$/, '');
      } else if (cleaned.startsWith('```')) {
        cleaned = cleaned.replace(/^```\s*/, '').replace(/\s*```$/, '');
      }
      
      const parsed = JSON.parse(cleaned);
      
      if (!parsed.description) {
        throw new Error('Missing description field');
      }
      
      // Sanitize HTML
      parsed.description = this.sanitizeHTML(parsed.description);
      
      return parsed;
    } catch (error) {
      console.error('Failed to parse AI response:', content.substring(0, 200));
      throw new Error(`Invalid AI response format: ${error.message}`);
    }
  }

  /**
   * Basic HTML sanitization (Allow only safe tags)
   */
  sanitizeHTML(html) {
    const allowedTags = ['p', 'br', 'strong', 'b', 'em', 'i', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4'];
    // Basic regex-based sanitizer (Production tip: use 'dompurify' for more robust sanitization)
    return html.replace(/<(?!\/?(p|br|strong|b|em|i|ul|ol|li|h[1-4])\b)[^>]+>/gi, '');
  }

  /**
   * Generate cache key
   */
  getCacheKey({ productId, vibe, format, keywords, includeSocials }) {
    // Create a deterministic key based on inputs
    const keywordHash = keywords ? Buffer.from(keywords).toString('base64').substring(0, 8) : 'no';
    return `cache:desc:${productId}:${vibe}:${format}:${keywordHash}:${includeSocials}`;
  }

  /**
   * Sleep utility
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Increment usage counter
   */
  async incrementUsage(shop) {
    if (redis.status !== 'ready') return;
    
    try {
      const key = `usage:${shop}:${new Date().toISOString().slice(0, 7)}`; // YYYY-MM
      await redis.incr(key);
      // Auto-expire at end of next month
      const nextMonth = new Date();
      nextMonth.setMonth(nextMonth.getMonth() + 2, 1);
      const ttl = Math.floor((nextMonth - Date.now()) / 1000);
      await redis.expire(key, ttl);
    } catch (error) {
      console.warn('Usage tracking failed:', error.message);
    }
  }

  /**
   * Get usage stats for a shop
   */
  async getUsageStats(shop) {
    if (redis.status !== 'ready') {
      return { used: 0, limit: 50 };
    }
    
    try {
      const key = `usage:${shop}:${new Date().toISOString().slice(0, 7)}`;
      const count = await redis.get(key) || 0;
      return {
        used: parseInt(count),
        limit: parseInt(process.env.FREE_TIER_LIMIT) || 50
      };
    } catch (error) {
      console.warn('Failed to get usage stats:', error.message);
      return { used: 0, limit: 50 };
    }
  }

  /**
   * Clear cache for a product (useful for manual refresh)
   */
  async clearCache(productId) {
    if (redis.status !== 'ready') return;
    
    try {
      const pattern = `cache:desc:${productId}:*`;
      const keys = await redis.keys(pattern);
      if (keys.length > 0) {
        await redis.del(...keys);
        console.log(`🗑️  Cleared ${keys.length} cache entries for ${productId}`);
      }
    } catch (error) {
      console.warn('Cache clear failed:', error.message);
    }
  }
}

// Singleton export
export const deepseek = new DeepSeekService();

// Graceful shutdown
if (typeof process !== 'undefined') {
  process.on('SIGTERM', async () => {
    console.log('Closing Redis connection...');
    await redis.quit();
  });
}