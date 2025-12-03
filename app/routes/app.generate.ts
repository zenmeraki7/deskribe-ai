// app/routes/generate.ts
import { json } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import { deepseek } from "../services/deepseek.server.js"; // use the service singleton
// Note: Ensure this route file is registered as POST /generate in Remix (filename & router)

export const action = async ({ request }) => {
  const { admin, shop } = await authenticate.admin(request);
  const formData = await request.formData();

  const actionType = formData.get("actionType");
  const productId = String(formData.get("productId") || "");

  if (!actionType || !productId) {
    return json({ status: "error", message: "Missing required parameters" }, { status: 400 });
  }

  // --- GENERATE ---
  if (actionType === "generate") {
    try {
      // 1) fetch full product context
      const productQuery = await admin.graphql(
        `#graphql
        query getProductContext($id: ID!) {
          product(id: $id) {
            id
            title
            descriptionHtml
            metafields(first: 50) {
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
      const productData = productJson.data?.product;
      if (!productData) {
        return json({ status: "error", message: "Product not found" }, { status: 404 });
      }

      const vibe = String(formData.get("vibe") || "edgy");
      const format = String(formData.get("format") || "paragraph");
      const keywords = String(formData.get("keywords") || "");
      const includeSocials = String(formData.get("includeSocials") || "false") === "true";

      // Delegate generation to the DeepSeekService
      const result = await deepseek.generateDescription({
        product: productData,
        vibe,
        format,
        keywords,
        includeSocials,
        shop, // used for rate limits & usage tracking
      });

      // result expected shape: { description: "<p>..</p>", socials: { twitter: "...", instagram: "..." } | null }
      return json({ status: "success", data: result });

    } catch (err) {
      console.error("Generation error:", err);
      return json({ status: "error", message: err.message || "Generation failed" }, { status: 500 });
    }
  }

  // --- SAVE ---
  if (actionType === "save") {
    try {
      const descriptionHtml = String(formData.get("descriptionHtml") || "");
      const response = await admin.graphql(
        `#graphql
        mutation updateProduct($input: ProductInput!) {
          productUpdate(input: $input) {
            product { id }
            userErrors { field message }
          }
        }`,
        {
          variables: {
            input: { id: productId, descriptionHtml },
          },
        }
      );

      const responseJson = await response.json();
      const userErrors = responseJson.data?.productUpdate?.userErrors ?? [];

      if (userErrors.length > 0) {
        return json({ status: "error", message: userErrors[0].message });
      }
      return json({ status: "saved" });
    } catch (err) {
      console.error("Save error:", err);
      return json({ status: "error", message: "Failed to save product" }, { status: 500 });
    }
  }

  return json({ status: "error", message: "Invalid action" }, { status: 400 });
};
