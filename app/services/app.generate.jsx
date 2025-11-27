import { json } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import OpenAI from "openai";

// 1. Setup DeepSeek (The Maverick Move)
const deepseek = new OpenAI({
  baseURL: 'https://api.deepseek.com',
  apiKey: process.env.DEEPSEEK_API_KEY, 
});

export const action = async ({ request }) => {
  const { admin } = await authenticate.admin(request);
  const formData = await request.formData();
  
  const actionType = formData.get("actionType");
  const productId = formData.get("productId"); // Format: gid://shopify/Product/123
  
  // --- A: GENERATE COPY ---
  if (actionType === "generate") {
    try {
      // 1. Fetch Product Context (Description & Metafields) from Shopify
      const productQuery = await admin.graphql(
        `#graphql
        query getProductContext($id: ID!) {
          product(id: $id) {
            title
            descriptionHtml
            metafields(first: 10) {
              edges {
                node {
                  key
                  value
                  namespace
                }
              }
            }
          }
        }`,
        { variables: { id: productId } }
      );
      
      const productJson = await productQuery.json();
      const productData = productJson.data.product;
      
      // Prepare Context String
      const metaString = productData.metafields.edges
        .map(edge => `${edge.node.key}: ${edge.node.value}`)
        .join(", ");
      
      const oldDescription = productData.descriptionHtml.replace(/<[^>]*>?/gm, ''); // Strip HTML
      
      // 2. Build the Prompt
      const vibe = formData.get("vibe");
      const format = formData.get("format");
      const keywords = formData.get("keywords");
      const includeSocials = formData.get("includeSocials") === "true";

      let systemPrompt = "You are a professional, high-impact copywriter. Write clearly and confidently.";
      if (vibe === "edgy") systemPrompt += " Be bold, authoritative, and direct. Focus on performance.";
      if (vibe === "minimalist") systemPrompt += " Be extremely concise. Use fragments. Focus on utility and design.";
      if (vibe === "roast") systemPrompt += " Use a 'Real Talk' tone. Compare this product favorably against inferior competitors. Be persuasive.";

      if (format === "bullets") systemPrompt += " Return the output as an HTML Unordered List (<ul>).";
      else systemPrompt += " Return the output as HTML Paragraphs (<p>).";

      const userPrompt = `
        Product: ${productData.title}
        Keywords to include: ${keywords}
        Context (Metafields): ${metaString}
        Old Description Context: ${oldDescription}
        
        Write a product description based on the context provided. Do not use corporate fluff words like 'tapestry', 'delve', or 'elevate'.
      `;

      // 3. Call DeepSeek
      const completion = await deepseek.chat.completions.create({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        model: "deepseek-chat",
      });

      const description = completion.choices[0].message.content;
      
      // 4. Generate Socials (Optional Parallel Call)
      let socials = null;
      if (includeSocials) {
         const socialCompletion = await deepseek.chat.completions.create({
            messages: [
               { role: "system", content: "You are a social media manager. Generate 1 Tweet and 1 Instagram Caption." },
               { role: "user", content: `Product: ${productData.title}. Description: ${description}` }
            ],
            model: "deepseek-chat",
         });
         // A simple parse (in production you'd ask for JSON schema)
         const text = socialCompletion.choices[0].message.content;
         socials = {
            twitter: text.slice(0, 150), // Rough cut
            instagram: text
         };
      }

      return json({ status: "success", data: { description, socials } });

    } catch (error) {
      console.error("DeepSeek API Error:", error);
      return json({ status: "error", message: "Failed to generate copy" }, { status: 500 });
    }
  }

  // --- B: SAVE TO SHOPIFY ---
  if (actionType === "save") {
    const descriptionHtml = formData.get("descriptionHtml");
    
    const response = await admin.graphql(
      `#graphql
      mutation updateProduct($input: ProductInput!) {
        productUpdate(input: $input) {
          product {
            id
          }
          userErrors {
            field
            message
          }
        }
      }`,
      {
        variables: {
          input: {
            id: productId,
            descriptionHtml: descriptionHtml
          },
        },
      }
    );

    const responseJson = await response.json();
    
    if (responseJson.data.productUpdate.userErrors.length > 0) {
       return json({ status: "error", message: responseJson.data.productUpdate.userErrors[0].message });
    }

    return json({ status: "saved" });
  }

  return json({ status: "error", message: "Invalid action" });
};