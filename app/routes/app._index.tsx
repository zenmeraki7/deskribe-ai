// app/routes/app._index.tsx
import {
  json,
  defer,
  type LoaderFunctionArgs,
  type ActionFunctionArgs,
} from "@remix-run/node";

import {
  useLoaderData,
  Await,
  useFetcher,
} from "@remix-run/react";

import {
  Page,
  Card,
  Text,
  TextField,
  Button,
  BlockStack,
  InlineStack,
  Spinner,
  Frame,
  Badge,
} from "@shopify/polaris";

import { Suspense, useState, useCallback } from "react";
import { authenticate } from "../shopify.server";
// import { getProductsPage } from "../services/products.server";
import { deepseek } from "../services/deepseek.server";
import { sanitize } from "isomorphic-dompurify";

// ------------------------------
// LOADER: Streaming + Pagination
// ------------------------------
export async function loader({ request }: LoaderFunctionArgs) {
  const { admin } = await authenticate.admin(request);

  const url = new URL(request.url);
  const cursor = url.searchParams.get("cursor");

  const productsPromise = getProductsPage(admin, cursor);

  return defer({
    products: productsPromise,
  });
}

// ------------------------------
// ACTION: AI generation + save
// ------------------------------
export async function action({ request }: ActionFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  const form = await request.formData();

  const type = form.get("type");

// -----------------------------------------
// MULTI-BATCH GENERATION
// -----------------------------------------
if (type === "batch-generate") {
  const productIds = form.getAll("productIds[]");
  const vibe = form.get("vibe");
  const format = form.get("format");
  const keywords = form.get("keywords");
  const includeSocials = form.get("includeSocials") === "true";

  const results = [];

  for (const id of productIds) {
    try {
      // 1. Fetch product context
      const ctx = await admin.graphql(
        `#graphql
        query($id: ID!) {
          product(id: $id) {
            id
            title
            description
            metafields(first: 10) {
              edges {
                node {
                  key
                  value
                }
              }
            }
          }
        }
      `,
        { variables: { id } }
      );

      const data = await ctx.json();
      const product = data.data.product;

      // 2. Generate via custom DeepSeek service
      const ai = await deepseek.generateDescription({
        product,
        vibe,
        format,
        keywords,
        includeSocials,
        shop: session.shop,
      });

      ai.description = deepseek.sanitizeHTML(ai.description);

      results.push({
        id,
        title: product.title,
        description: ai.description,
        socials: ai.socials,
        status: "ok",
      });
    } catch (err) {
      results.push({
        id,
        status: "error",
        error: err.message,
      });
    }
  }

  return json({ ok: true, results });
}
}

// ------------------------------
// COMPONENT
// ------------------------------

export default function Dashboard() {
  const loaderData = useLoaderData<typeof loader>();
  const fetcher = useFetcher();

  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Generator config
  const [vibe, setVibe] = useState("edgy");
  const [format, setFormat] = useState("paragraph");
  const [keywords, setKeywords] = useState("");
  const [includeSocials, setIncludeSocials] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedMany, setSelectedMany] = useState<any[]>([]);


  const generating = fetcher.state === "submitting" && fetcher.formData?.get("type") === "generate";
  const saving = fetcher.state === "submitting" && fetcher.formData?.get("type") === "save";

  // Filter products local
  const filterProducts = useCallback((products: any[]) => {
    if (!search.trim()) return products.slice(0, 5);
    return products.filter((p) => p.title.toLowerCase().includes(search.toLowerCase()));
  }, [search]);

  // Trigger AI
  const runBatchGenerate = () => {
  const form = new FormData();
  form.append("type", "batch-generate");

  selectedMany.forEach((p) => {
    form.append("productIds[]", p.id);
  });

  form.append("vibe", vibe);
  form.append("format", format);
  form.append("keywords", keywords);
  form.append("includeSocials", includeSocials.toString());

  fetcher.submit(form, { method: "POST" });
};


  // Save HTML
  const runSave = () => {
    const form = new FormData();
    form.append("type", "save");
    form.append("productId", selectedProduct.id);
    form.append("html", fetcher.data?.description ?? "");
    fetcher.submit(form, { method: "POST" });

    setToast("Saved successfully!");
    setTimeout(() => setToast(null), 2500);
  };

  return (
    <Frame>
      <Page title="Based Descriptions">
        <div className="bd-app">

          <div className="bd-app__wrapper">

            {/* ---------------- LEFT PANEL ---------------- */}
            <div>
              {/* Product List Card */}
              <Card>
                <BlockStack gap="400">
                  <Text as="p" variant="headingMd">Select a Product</Text>

                  <TextField
                    label="Search"
                    value={search}
                    autoComplete="off"
                    onChange={setSearch}
                  />

                  <Suspense fallback={<Spinner />}>
                    <Await resolve={loaderData.products}>
                      {({ products, nextCursor }) => {
                        const filtered = filterProducts(products);

                        return (
                          <BlockStack gap="200">
                            {/* MULTI SELECT TABLE */}
<table className="bd-table">
  <thead>
    <tr>
      <th>
        <input
          type="checkbox"
          onChange={(e) => {
            if (e.target.checked) {
              setSelectedMany(filtered); // Select all
            } else {
              setSelectedMany([]);
            }
          }}
        />
      </th>
      <th>Product</th>
      <th>Metafields</th>
    </tr>
  </thead>

  <tbody>
    {filtered.map((p) => {
      const checked = selectedMany.some((x) => x.id === p.id);

      return (
        <tr key={p.id}>
          <td>
            <input
              type="checkbox"
              checked={checked}
              onChange={() => {
                if (checked) {
                  setSelectedMany(selectedMany.filter((x) => x.id !== p.id));
                } else {
                  setSelectedMany([...selectedMany, p]);
                }
              }}
            />
          </td>
          <td>{p.title}</td>
          <td>{p.metafields?.edges?.length ?? 0}</td>
        </tr>
      );
    })}
  </tbody>
</table>

                            {nextCursor && (
                              <Button url={`?cursor=${nextCursor}`} fullWidth>
                                Load more
                              </Button>
                            )}
                          </BlockStack>
                        );
                      }}
                    </Await>
                  </Suspense>

                  {selectedProduct && (
                    <Text as="p" tone="subdued">
                      Selected: <strong>{selectedProduct.title}</strong>
                    </Text>
                  )}
                </BlockStack>
              </Card>

              {/* Configuration Card */}
              <Card>
                <BlockStack gap="400">
                  <Text as="p" variant="headingMd">Configuration</Text>

                  {/* Vibe */}
                  <InlineStack gap="200">
                    <Button pressed={vibe === "edgy"} onClick={() => setVibe("edgy")}>
                      Edgy
                    </Button>
                    <Button pressed={vibe === "minimalist"} onClick={() => setVibe("minimalist")}>
                      Minimalist
                    </Button>
                    <Button pressed={vibe === "roast"} onClick={() => setVibe("roast")}>
                      Real Talk
                    </Button>
                  </InlineStack>

                  {/* Format */}
                  <TextField
                    label="Format (paragraph/bullets)"
                    value={format}
                    onChange={setFormat}
                  />

                  {/* SEO Keywords */}
                  <TextField
                    label="SEO Keywords"
                    value={keywords}
                    onChange={setKeywords}
                    autoComplete="off"
                  />

                  {/* Socials + Generate */}
                  <InlineStack gap="200">
                    <Button
                      pressed={includeSocials}
                      onClick={() => setIncludeSocials(!includeSocials)}
                    >
                      Include Social Posts
                    </Button>

                    <Button
  primary
  onClick={() => runBatchGenerate()}
  disabled={selectedMany.length === 0 || generating}
>
  {generating ? <Spinner size="small" /> : `Batch Generate (${selectedMany.length})`}
</Button>

                  </InlineStack>
                </BlockStack>
              </Card>

              {/* Results */}
             {fetcher.data?.results && (
  <Card>
    <BlockStack gap="400">
      <Text as="p" variant="headingMd">Batch Results</Text>

      {fetcher.data.results.map((r: any) => (
        <div key={r.id} className="bd-social-card">
          <InlineStack align="space-between">
            <Text as="p">{r.title}</Text>
            {r.status === "ok" ? (
              <Badge tone="success">Generated</Badge>
            ) : (
              <Badge tone="critical">Failed</Badge>
            )}
          </InlineStack>

          {r.status === "ok" && (
            <div
              className="bd-results__description"
              dangerouslySetInnerHTML={{ __html: r.description }}
            />
          )}

          {r.error && (
            <Text as="p" tone="critical">Error: {r.error}</Text>
          )}
        </div>
      ))}
    </BlockStack>
  </Card>
)}

            </div>

            {/* ---------------- RIGHT PANEL ---------------- */}
            <div>
              <Card>
                <BlockStack gap="300">
                  <Text  as="p" variant="headingMd">How it works</Text>
                  <Text as="p">1. Select a product</Text>
                  <Text as="p">2. Configure vibe & format</Text>
                  <Text as="p">3. Generate + Save</Text>
                </BlockStack>
              </Card>
            </div>

          </div>
        </div>

        {toast && (
          <div className="bd-toast">
            <Text as="p" variant="bodySm" tone="success">{toast}</Text>
          </div>
        )}
      </Page>
    </Frame>
  );
}
