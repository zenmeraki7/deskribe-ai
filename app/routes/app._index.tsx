// app/routes/_index.tsx
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Sparkles,
  Save,
  ShoppingBag,
  Check,
  Copy,
  Terminal,
  Sliders,
  AlignLeft,
  List,
  Share2,
  Zap,
  Hash,
  X
} from "lucide-react";

import type { LoaderFunctionArgs } from "@remix-run/node";
import { json } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import { useLoaderData } from "@remix-run/react";
import "../styles/app.css";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);

  const response = await admin.graphql(
    `#graphql
    query GetProducts {
      products(first: 20) {
        nodes {
          id
          title
          description
          metafields(first:10){
            edges {
              node {
                key
                namespace
              }
            }
          }
        }
      }
    }`
  );

  const data = await response.json();
  return json({ products: data.data?.products?.nodes ?? [] });
};

// Small spinner (kept identical visually)
const LoadingSpinner = () => (
  <svg className="spinner" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-hidden>
    <circle className="spinner-bg" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
    <path className="spinner-fg" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
  </svg>
);

export default function Dashboard() {
  const PRODUCTS = useLoaderData<typeof loader>().products as Array<any>;

  const [selectedProduct, setSelectedProduct] = useState<any>(null);

  // search + debounce state
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(searchTerm), 250);
    return () => clearTimeout(id);
  }, [searchTerm]);

  const [vibe, setVibe] = useState("edgy");
  const [format, setFormat] = useState("paragraph");
  const [keywords, setKeywords] = useState("");
  const [includeSocials, setIncludeSocials] = useState(false);

  const [generatedContent, setGeneratedContent] = useState<any>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // memoized filtered products to avoid recompute on every state change
  const filteredProducts = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    if (q === "") return PRODUCTS.slice(0, 5);
    return PRODUCTS.filter((p) => p.title?.toLowerCase().includes(q));
  }, [PRODUCTS, debouncedSearch]);

  const handleProductSelect = useCallback((product: any) => {
    setSelectedProduct(product);
    setGeneratedContent(null);
  }, []);

  const handleGenerate = useCallback(async () => {
    if (!selectedProduct) return;
    setIsGenerating(true);
    setGeneratedContent(null);

    try {
      // In production: call the server action route to generate (use fetch/fetcher)
      // Here we simulate by calling the server; replace with real POST to /generate
      const body = new FormData();
      body.set("actionType", "generate");
      body.set("productId", selectedProduct.id);
      body.set("vibe", vibe);
      body.set("format", format);
      body.set("keywords", keywords);
      body.set("includeSocials", String(includeSocials));

      const res = await fetch("/generate", { method: "POST", body });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        setGeneratedContent(json.data);
      } else {
        setToast(json.message || "Failed to generate content");
        setTimeout(() => setToast(null), 2500);
      }
    } catch (err) {
      console.error(err);
      setToast("Generation failed");
      setTimeout(() => setToast(null), 2500);
    } finally {
      setIsGenerating(false);
    }
  }, [selectedProduct, vibe, format, keywords, includeSocials]);

  const handleSave = useCallback(async () => {
    if (!generatedContent || !selectedProduct) return;
    setIsSaving(true);

    try {
      const body = new FormData();
      body.set("actionType", "save");
      body.set("productId", selectedProduct.id);
      body.set("descriptionHtml", generatedContent.description);

      const res = await fetch("/generate", { method: "POST", body });
      const json = await res.json();
      if (res.ok && json.status === "saved") {
        setToast("Product updated successfully");
      } else {
        setToast(json.message || "Failed to save");
      }
    } catch (err) {
      console.error(err);
      setToast("Save failed");
    } finally {
      setIsSaving(false);
      setTimeout(() => setToast(null), 2500);
    }
  }, [generatedContent, selectedProduct]);

  const copyHtml = useCallback(async (html: string) => {
    try {
      await navigator.clipboard.writeText(html);
      setToast("HTML copied");
      setTimeout(() => setToast(null), 1800);
    } catch {
      setToast("Unable to copy");
      setTimeout(() => setToast(null), 1800);
    }
  }, []);

  return (
    <div className="dashboard-container">
      <div className="dashboard-wrapper">
        <div className="dashboard-header">
          <div className="header-title">
            <Terminal className="header-icon" size={28} />
            <h1>Based Descriptions</h1>
          </div>
        </div>

        <div className="dashboard-grid">
          <div className="dashboard-main">
            <div className="product-table-card">
              <h2>Select a Product</h2>

              <input
                type="text"
                className="product-search-input"
                placeholder="Search products..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Search products"
              />

              <table className="product-table" role="table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Metafields</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={2} className="no-results">No products found</td>
                    </tr>
                  ) : (
                    filteredProducts.map((p) => {
                      const mfCount = p.metafields?.edges?.length ?? (Array.isArray(p.metafields) ? p.metafields.length : 0);
                      return (
                        <tr
                          key={p.id}
                          className={`product-row ${selectedProduct?.id === p.id ? "selected-product-row" : ""}`}
                          onClick={() => handleProductSelect(p)}
                        >
                          <td>{p.title}</td>
                          <td>{mfCount}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>

              {selectedProduct && (
                <div className="selected-product-info">
                  <h4>Selected Product:</h4>
                  <p>{selectedProduct.title}</p>
                </div>
              )}
            </div>

            <div className="config-card">
              <h2>Configuration</h2>
              <div className="config-options">
                <div className="config-vibe">
                  <label>
                    <Sliders size={14} /> Vibe Check
                  </label>
                  <div className="vibe-options">
                    {["edgy", "minimalist", "roast"].map((v) => (
                      <button
                        key={v}
                        className={`vibe-btn ${vibe === v ? "vibe-selected" : ""}`}
                        onClick={() => setVibe(v)}
                        type="button"
                      >
                        {v === "roast" ? "Real Talk" : v}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="config-format-keywords">
                  <div className="config-format">
                    <label>
                      <AlignLeft size={14} /> Format
                    </label>

                    <div className="format-select-wrapper">
                      <select
                        value={format}
                        onChange={(e) => setFormat(e.target.value)}
                        className="format-select"
                        aria-label="Select format"
                      >
                        <option value="paragraph">Paragraph</option>
                        <option value="bullets">Bullet Points</option>
                      </select>
                      <List size={14} className="format-icon" />
                    </div>
                  </div>

                  <div className="config-keywords">
                    <label>
                      <Hash size={14} /> SEO Keywords
                    </label>
                    <input
                      type="text"
                      value={keywords}
                      onChange={(e) => setKeywords(e.target.value)}
                      placeholder="e.g. organic, waterproof"
                      className="keywords-input"
                    />
                  </div>
                </div>

                <div className="config-footer">
                  <label className="socials-checkbox">
                    <div
                      className={`checkbox ${includeSocials ? "checked" : ""}`}
                      onClick={() => setIncludeSocials(!includeSocials)}
                      role="checkbox"
                      aria-checked={includeSocials}
                      tabIndex={0}
                    >
                      {includeSocials && <Check size={12} />}
                    </div>
                    Generate Social Media Posts
                  </label>

                  <button
                    onClick={handleGenerate}
                    disabled={!selectedProduct || isGenerating}
                    className={`generate-btn ${!selectedProduct ? "disabled" : ""}`}
                    type="button"
                  >
                    {isGenerating ? <LoadingSpinner /> : <Sparkles size={16} />}
                    <span>{isGenerating ? "Writing Copy..." : "Generate Content"}</span>
                  </button>
                </div>
              </div>
            </div>

            {generatedContent && (
              <div className="results-card" aria-live="polite">
                <div className="results-header">
                  <div className="results-title">
                    <h2>Results</h2>
                    <span className="ai-label">AI Generated</span>
                  </div>

                  <button
                    className="copy-btn"
                    onClick={() => copyHtml(generatedContent.description)}
                    aria-label="Copy HTML"
                    type="button"
                  >
                    <Copy size={14} /> Copy HTML
                  </button>
                </div>

                <div
                  className="results-description"
                  dangerouslySetInnerHTML={{ __html: generatedContent.description }}
                />

                {generatedContent.socials && (
                  <div className="socials-section">
                    <h3><Share2 size={14} /> Social Sidecar</h3>
                    <div className="socials-grid">
                      <div className="social-card">
                        <div className="social-label">TWITTER / X</div>
                        <p>{generatedContent.socials.twitter}</p>
                      </div>
                      <div className="social-card">
                        <div className="social-label">INSTAGRAM</div>
                        <p>{generatedContent.socials.instagram}</p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="results-footer">
                  <button
                    onClick={handleSave}
                    disabled={isSaving}
                    className="save-btn"
                    type="button"
                  >
                    {isSaving ? <LoadingSpinner /> : <Save size={16} />}
                    <span>{isSaving ? "Publishing..." : "Save to Product"}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="dashboard-sidebar">
            <div className="info-card">
              <h3>How it works</h3>
              <p>This app analyzes your product's <strong>Metafields</strong> and <strong>Title</strong> to generate high-impact copy.</p>
              <ul>
                <li>Select a product</li>
                <li>Choose your Vibe</li>
                <li>Generate & Publish</li>
              </ul>
            </div>
            <div className="version-label">v1.3.0-simulation</div>
          </div>

        </div>
      </div>

      {toast && (
        <div className="toast" role="status">
          <Check size={16} className="toast-icon" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
