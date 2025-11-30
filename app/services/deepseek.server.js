// app/services/deepseek.server.js
import crypto from "crypto";
import Redis from "ioredis";
import { sanitizeHTML } from "../utils/sainitize.server.js";

/**
 * DeepSeekService
 * - Uses the DeepSeek OpenAI-compatible HTTP endpoint.
 * - Caches results in Redis (if available).
 * - Enforces per-shop rate limits and monthly usage tracking.
 * - Parses messy AI responses and extracts JSON safely.
 */

// ---------- Config / Client ----------
const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
const DEEPSEEK_BASE = process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com";
const RATE_LIMIT_PER_MIN = parseInt(process.env.MAX_REQUESTS_PER_MINUTE ?? "30", 10);
const MONTHLY_LIMIT = parseInt(process.env.FREE_TIER_LIMIT ?? "150", 10);

// Redis client (lazy connect)
const redis = new Redis(REDIS_URL, {
  maxRetriesPerRequest: 1,
  enableReadyCheck: true,
  lazyConnect: true,
  retryStrategy: (times) => (times > 5 ? null : Math.min(times * 200, 2000)),
});

redis.connect().catch((err) => {
  // Redis optional — we only warn and continue without caching/rate-limits.
  console.warn("⚠ Redis connection failed (caching & rate-limits disabled):", err?.message ?? err);
});

// ---------- Utilities ----------
const sha1 = (s) => crypto.createHash("sha1").update(String(s)).digest("hex").slice(0, 12);

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

function normalizeMetafields(product) {
  // Accepts both array-of-strings or Shopify structure product.metafields.edges
  try {
    if (!product) return [];
    if (Array.isArray(product.metafields)) return product.metafields;
    const edges = product.metafields?.edges;
    if (Array.isArray(edges)) {
      return edges.map((e) => {
        const node = e.node ?? e;
        // try to represent key:value for prompt
        if (typeof node.value === "string") return `${node.key}: ${node.value}`;
        return `${node.key}: ${JSON.stringify(node.value)}`;
      });
    }
  } catch (e) {
    // ignore
  }
  return [];
}

function buildCacheKey({ productId, vibe, format, keywords, includeSocials }) {
  const small = sha1(`${productId}|${vibe}|${format}|${keywords ?? ""}|${includeSocials}`);
  return `deepseek:cache:${small}`;
}

function usageKey(shop) {
  return `deepseek:usage:${shop}:${new Date().toISOString().slice(0, 7)}`;
}

function rateLimitKey(shop) {
  return `deepseek:ratelimit:${shop}`;
}

// Try to extract JSON object from a noisy text response.
// Looks for the first top-level {...} block and JSON.parse's it.
function extractJsonFromText(text) {
  if (!text || typeof text !== "string") throw new Error("Empty response");
  // Remove common markdown fence wrappers
  const cleaned = text.replace(/```(json)?/g, "").trim();

  // If the whole thing is valid JSON, return it
  try {
    return JSON.parse(cleaned);
  } catch {}

  // Otherwise attempt a greedy search for the first {...} balanced braces block
  const start = cleaned.indexOf("{");
  if (start === -1) throw new Error("No JSON object found in AI response");

  let depth = 0;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        const candidate = cleaned.slice(start, i + 1);
        try {
          return JSON.parse(candidate);
        } catch (e) {
          // continue searching if parse fails
        }
      }
    }
  }

  // fallback: try to find a JSON block using regex (non-perfect but helps)
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      return JSON.parse(match[0]);
    } catch {}
  }

  throw new Error("Could not extract valid JSON from AI response");
}

// ---------- DeepSeekService ----------
export class DeepSeekService {
  constructor(opts = {}) {
    this.baseUrl = opts.baseUrl ?? DEEPSEEK_BASE;
    this.apiKey = opts.apiKey ?? DEEPSEEK_API_KEY;
    this.model = opts.model ?? "deepseek-chat";
    this.maxRetries = opts.maxRetries ?? 3;
    this.timeout = opts.timeout ?? 25_000;
  }

  // Rate limit check (per-shop). Returns an object { allowed, remaining }.
  async checkRateLimit(shop) {
    if (!shop) return { allowed: true, remaining: RATE_LIMIT_PER_MIN };
    if (redis.status !== "ready") return { allowed: true, remaining: RATE_LIMIT_PER_MIN };

    try {
      const key = rateLimitKey(shop);
      const count = await redis.incr(key);
      if (count === 1) await redis.expire(key, 60);
      if (count > RATE_LIMIT_PER_MIN) return { allowed: false, remaining: 0 };
      return { allowed: true, remaining: RATE_LIMIT_PER_MIN - count };
    } catch (err) {
      console.warn("Rate limit check failed:", err?.message ?? err);
      return { allowed: true, remaining: RATE_LIMIT_PER_MIN };
    }
  }

  // Monthly usage check (per-shop). Returns { allowed, used, limit }.
  async checkMonthlyLimit(shop) {
    if (!shop) return { allowed: true, used: 0, limit: MONTHLY_LIMIT };
    if (redis.status !== "ready") return { allowed: true, used: 0, limit: MONTHLY_LIMIT };

    try {
      const key = usageKey(shop);
      const used = parseInt((await redis.get(key)) ?? "0", 10);
      if (used >= MONTHLY_LIMIT) return { allowed: false, used, limit: MONTHLY_LIMIT };
      return { allowed: true, used, limit: MONTHLY_LIMIT };
    } catch (err) {
      console.warn("Monthly usage check failed:", err?.message ?? err);
      return { allowed: true, used: 0, limit: MONTHLY_LIMIT };
    }
  }

  // Increment monthly usage and set TTL to expire after the next month boundary
  async incrementUsage(shop, increment = 1) {
    if (!shop) return;
    if (redis.status !== "ready") return;
    try {
      const key = usageKey(shop);
      await redis.incrby(key, increment);
      // set TTL to expire at the start of the next month + one month buffer
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth() + 2, 1);
      const ttl = Math.floor((next.getTime() - now.getTime()) / 1000);
      await redis.expire(key, ttl);
    } catch (err) {
      console.warn("incrementUsage failed:", err?.message ?? err);
    }
  }

  // Main public entry: generate description + optional socials
  async generateDescription({ product, vibe = "edgy", format = "paragraph", keywords = "", includeSocials = false, shop = null } = {}) {
    // 1) enforce rate limit and monthly limit
    const rl = await this.checkRateLimit(shop);
    if (!rl.allowed) throw new Error("Rate limit exceeded. Try again shortly.");

    const ml = await this.checkMonthlyLimit(shop);
    if (!ml.allowed) throw new Error(`Monthly limit reached: ${ml.used}/${ml.limit}`);

    // 2) cache lookup
    const cacheKey = buildCacheKey({ productId: product?.id ?? "unknown", vibe, format, keywords, includeSocials });
    if (redis.status === "ready") {
      try {
        const cached = await redis.get(cacheKey);
        if (cached) {
          try {
            return JSON.parse(cached);
          } catch {}
        }
      } catch (e) {
        // ignore cache errors
      }
    }

    // 3) build prompt
    const prompt = this.buildPrompt({ product, vibe, format, keywords, includeSocials });

    // 4) attempt generation with retries
    let lastErr = null;
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const result = await this._callDeepSeekHTTP(prompt);
        // sanitize description
        if (result?.description) result.description = sanitizeHTML(String(result.description));
        // cache & increment usage
        if (redis.status === "ready") {
          try {
            await redis.setex(cacheKey, 60 * 60 * 24, JSON.stringify(result)); // 24h
          } catch (e) {}
        }
        if (shop) await this.incrementUsage(shop);
        return result;
      } catch (err) {
        lastErr = err;
        // exponential backoff
        if (attempt < this.maxRetries) await sleep(500 * attempt);
        else break;
      }
    }

    throw new Error(`Generation failed: ${lastErr?.message ?? "unknown error"}`);
  }

  // Internal HTTP call to DeepSeek (OpenAI-compatible endpoint)
  async _callDeepSeekHTTP(prompt) {
    if (!this.apiKey) throw new Error("DeepSeek API key is not configured");
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const res = await fetch(`${this.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          messages: [
            { role: "system", content: "You are an expert e-commerce copywriter. Return valid JSON only." },
            { role: "user", content: prompt },
          ],
          temperature: 0.7,
          max_tokens: 1500,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(`DeepSeek HTTP ${res.status}: ${txt}`);
      }

      const payload = await res.json().catch(async () => {
        // If JSON parse fails, try to read text and extract possible JSON later
        const txt = await res.text();
        return { rawText: txt };
      });

      // If the API returned a standard choices structure, extract text/answer:
      // Support both response.choices[0].message.content and response.choices[0].text
      let aiText = null;
      if (payload?.choices?.[0]?.message?.content) aiText = payload.choices[0].message.content;
      else if (payload?.choices?.[0]?.text) aiText = payload.choices[0].text;
      else if (payload?.rawText) aiText = payload.rawText;
      else if (typeof payload === "string") aiText = payload;
      else aiText = JSON.stringify(payload);

      // Try to extract JSON from aiText
      const parsed = extractJsonFromText(String(aiText));
      // parsed expected shape: { description: "<p>..</p>", socials: {...} | null }
      if (!parsed || typeof parsed !== "object") throw new Error("AI returned invalid JSON object");

      // ensure description exists (may be empty)
      if (!("description" in parsed)) parsed.description = "";
      // ensure socials presence
      if (!("socials" in parsed)) parsed.socials = null;

      return parsed;
    } catch (err) {
      if (err?.name === "AbortError") throw new Error("DeepSeek request timed out");
      throw err;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  // Build a prompt optimized for returning strict JSON
  buildPrompt({ product, vibe, format, keywords, includeSocials } = {}) {
    const title = product?.title ?? "Untitled";
    const oldDescription = (product?.description ?? "").replace(/\n/g, " ");
    const metafieldsArray = normalizeMetafields(product);
    const metafields = metafieldsArray.length ? metafieldsArray.join(", ") : "None";

    const vibeMap = {
      edgy: "Bold. Punchy. Minimal fluff.",
      minimalist: "Ultra concise. Functional. No adjectives.",
      roast: "Real Talk. Brutally honest. Persuasive, not rude.",
    };

    const formatMap = {
      paragraph: "Return HTML paragraphs using <p> tags (2-3 short paragraphs).",
      bullets: "Return an unordered list using <ul><li> ... </li></ul> with 4-6 concise bullets.",
    };

    // Strict JSON schema in the instructions, to encourage valid JSON-only output.
    const instructions = [
      `Title: ${title}`,
      `Meta: ${metafields}`,
      `Old Description: ${oldDescription || "None"}`,
      `Tone: ${vibeMap[vibe] ?? vibeMap.edgy}`,
      `Format: ${formatMap[format] ?? formatMap.paragraph}`,
      keywords ? `SEO Keywords: ${keywords}` : "",
      includeSocials ? "Also generate a 'socials' object with keys 'twitter' and 'instagram'." : "",
      "",
      "RETURN: Only valid JSON object with exactly these keys:",
      `{
  "description": "<p>HTML product description here...</p>",
  "socials": { "twitter": "...", "instagram": "..." }  // or null
}`,
      "Do NOT include Markdown fenced code blocks. Do NOT include any explanation text. Just return JSON.",
    ]
      .filter(Boolean)
      .join("\n");

    return instructions;
  }

  // Fallback sanitizer if needed (kept minimal) — prefer sanitizeHTML import
  sanitizeFallback(html) {
    try {
      return sanitizeHTML(String(html));
    } catch {
      // last resort: strip tags (unsafe), but better than nothing
      return String(html).replace(/<[^>]+>/g, "");
    }
  }
}

// Export a singleton
export const deepseek = new DeepSeekService();
