import React, { useState } from "react";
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

// Spinner
const LoadingSpinner = () => (
  <svg className="spinner" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
    <circle className="spinner-bg" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
    <path className="spinner-fg" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
  </svg>
);

export default function Dashboard() {
  const PRODUCTS = useLoaderData<typeof loader>().products;

  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState("");

  const [vibe, setVibe] = useState("edgy");
  const [format, setFormat] = useState("paragraph");
  const [keywords, setKeywords] = useState("");
  const [includeSocials, setIncludeSocials] = useState(false);

  const [generatedContent, setGeneratedContent] = useState<any>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const handleProductSelect = (product: any) => {
    setSelectedProduct(product);
    setGeneratedContent(null);
  };

  // Filtering logic
  const filteredProducts = PRODUCTS.filter((p, index) => {
    const match = p.title.toLowerCase().includes(searchTerm.toLowerCase());

    // default: show first 5 if no search
    if (searchTerm.trim() === "") return index < 5;

    return match;
  });

  // Generate Mock Content
  const handleGenerate = () => {
    if (!selectedProduct) return;
    setIsGenerating(true);
    setGeneratedContent(null);

    setTimeout(() => {
      const html =
        format === "bullets"
          ? `<ul>
              <li><strong>Bold:</strong> This ${selectedProduct.title} features ${keywords || "premium specs"}.</li>
              <li><strong>Design:</strong> Built for performance.</li>
            </ul>`
          : `<p>The ${selectedProduct.title} is designed with ${keywords || "high-quality materials"} for unbeatable value.</p>`;

      const socials = includeSocials
        ? {
            twitter: `Just tried ${selectedProduct.title}. Game changer. 🚀`,
            instagram: `Upgrade time.\n.\n#${vibe} #dailycarry`
          }
        : null;

      setGeneratedContent({ description: html, socials });
      setIsGenerating(false);
    }, 1500);
  };

  const handleSave = () => {
    if (!generatedContent) return;
    setIsSaving(true);

    setTimeout(() => {
      setIsSaving(false);
      setToast("Product updated successfully");
      setTimeout(() => setToast(null), 2500);
    }, 1000);
  };

  return (
    <div className="dashboard-container">
      <div className="dashboard-wrapper">

        {/* Header */}
        <div className="dashboard-header">
          <div className="header-title">
            <Terminal className="header-icon" size={28} />
            <h1>Based Descriptions</h1>
          </div>
        </div>

        <div className="dashboard-grid">

          {/* LEFT COLUMN */}
          <div className="dashboard-main">

            {/* 🟦 PRODUCT TABLE — replaces Target Product card */}
            <div className="product-table-card">
              <h2>Select a Product</h2>

              <input
                type="text"
                className="product-search-input"
                placeholder="Search products..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />

              <table className="product-table">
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
                    filteredProducts.map((p) => (
                      <tr
                        key={p.id}
                        className={`product-row ${selectedProduct?.id === p.id ? "selected-product-row" : ""}`}
                        onClick={() => handleProductSelect(p)}
                      >
                        <td>{p.title}</td>
                        <td>{p.metafields.edges.length}</td>
                      </tr>
                    ))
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

            {/* CONFIGURATION */}
            <div className="config-card">
              <h2>Configuration</h2>

              <div className="config-options">

                {/* Vibe */}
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
                      >
                        {v === "roast" ? "Real Talk" : v}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Format + Keywords */}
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

                {/* Socials + Generate */}
                <div className="config-footer">
                  <label className="socials-checkbox">
                    <div
                      className={`checkbox ${includeSocials ? "checked" : ""}`}
                      onClick={() => setIncludeSocials(!includeSocials)}
                    >
                      {includeSocials && <Check size={12} />}
                    </div>
                    Generate Social Media Posts
                  </label>

                  <button
                    onClick={handleGenerate}
                    disabled={!selectedProduct || isGenerating}
                    className={`generate-btn ${!selectedProduct ? "disabled" : ""}`}
                  >
                    {isGenerating ? <LoadingSpinner /> : <Sparkles size={16} />}
                    <span>{isGenerating ? "Writing Copy..." : "Generate Content"}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* RESULTS */}
            {generatedContent && (
              <div className="results-card">
                <div className="results-header">
                  <div className="results-title">
                    <h2>Results</h2>
                    <span className="ai-label">AI Generated</span>
                  </div>

                  <button
                    className="copy-btn"
                    onClick={() => navigator.clipboard.writeText(generatedContent.description)}
                  >
                    <Copy size={14} /> Copy HTML
                  </button>
                </div>

                {/* Description (HTML) */}
                <div
                  className="results-description"
                  dangerouslySetInnerHTML={{ __html: generatedContent.description }}
                />

                {/* Socials */}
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
                  >
                    {isSaving ? <LoadingSpinner /> : <Save size={16} />}
                    <span>{isSaving ? "Publishing..." : "Save to Product"}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN */}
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

      {/* Toast */}
      {toast && (
        <div className="toast">
          <Check size={16} className="toast-icon" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
