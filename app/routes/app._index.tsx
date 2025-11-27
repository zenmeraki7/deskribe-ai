import React, { useState, useEffect } from "react";
import { 
  Sparkles, 
  Save, 
  ShoppingBag, 
  Check, 
  Copy, 
  X,
  Search,
  List,
  AlignLeft,
  Share2,
  Zap,
  Terminal,
  Sliders,
  Hash
} from "lucide-react";
import type { LoaderFunctionArgs } from "@remix-run/node";
import { json } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import { useLoaderData } from "@remix-run/react";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);

  const response = await admin.graphql(
    `#graphql
    query GetProducts {
      products(first: 10) {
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
  console.log("Fetched Products:", data);
  return json({
    products: data.data?.products?.nodes ?? [],
  });
};


// --- SIMULATION DATA ---
// const MOCK_PRODUCTS = [
//   { 
//     id: 'gid://shopify/Product/1', 
//     title: 'Nomad Leather Camera Strap', 
//     description: 'A brown leather strap.',
//     metafields: ['Material: Leather', 'Length: 120cm'] 
//   },
//   { 
//     id: 'gid://shopify/Product/2', 
//     title: 'Matte Black Ceramic Pour-Over', 
//     description: 'Ceramic coffee maker.',
//     metafields: ['Material: Ceramic', 'Safe: Dishwasher'] 
//   },
//   { 
//     id: 'gid://shopify/Product/3', 
//     title: 'Mechanical Keycap Set (Cyber)', 
//     description: 'Plastic keycaps.',
//     metafields: ['Profile: Cherry', 'Material: PBT'] 
//   },
// ];

// --- UI COMPONENTS (Mimicking Polaris) ---
const LoadingSpinner = () => (
  <svg className="animate-spin h-4 w-4 text-current" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
  </svg>
);

export default function Dashboard() {
  // --- STATE ---
  const MOCK_PRODUCTS = useLoaderData<typeof loader>().products;
  console.log("Loaded Products in Component:", MOCK_PRODUCTS);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [vibe, setVibe] = useState("edgy");
  const [format, setFormat] = useState("paragraph");
  const [keywords, setKeywords] = useState("");
  const [includeSocials, setIncludeSocials] = useState(false);
  
  const [generatedContent, setGeneratedContent] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState(null);

  // --- HANDLERS ---
  const handleProductSelect = (product) => {
    setSelectedProduct(product);
    setPickerOpen(false);
    setGeneratedContent(null);
  };

  const handleGenerate = () => {
    if (!selectedProduct) return;
    setIsGenerating(true);
    setGeneratedContent(null);
    
    // Simulate Backend API Call (DeepSeek)
    setTimeout(() => {
      const mockDesc = format === 'bullets' 
        ? `<ul><li><strong>Bold:</strong> This ${selectedProduct.title} features ${keywords || 'premium specs'}.</li><li><strong>Design:</strong> Built for performance.</li></ul>`
        : `<p>Stop settling. The ${selectedProduct.title} is exactly what your setup needs. featuring ${keywords || 'top-tier materials'}, it puts the competition to shame.</p>`;
      
      const mockSocials = includeSocials ? {
        twitter: `Just got the ${selectedProduct.title}. Game changer. 🚀 #upgrade`,
        instagram: `Level up.\n.\n#${vibe} #dailycarry`
      } : null;

      setGeneratedContent({ description: mockDesc, socials: mockSocials });
      setIsGenerating(false);
    }, 1500);
  };

  const handleSave = () => {
    if (!generatedContent) return;
    setIsSaving(true);
    setTimeout(() => {
      setIsSaving(false);
      setToast("Product updated successfully");
      setTimeout(() => setToast(null), 3000);
    }, 1000);
  };

  return (
    <div className="min-h-screen bg-[#F1F2F4] p-4 sm:p-8 font-sans text-[#202223]">
      <div className="max-w-[1100px] mx-auto space-y-4">
        
        {/* Header */}
        <div className="mb-6 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-[#202223] flex items-center gap-2">
              <Terminal className="bg-black text-white p-1 rounded" size={28} />
              Based Descriptions
            </h1>
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-500 bg-white px-3 py-1 rounded-full border border-gray-200">
             <Zap size={12} className="text-yellow-500 fill-current" />
             <span>DeepSeek V3 Active</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          
          {/* --- LEFT COLUMN (Main Actions) --- */}
          <div className="lg:col-span-2 space-y-4">
            
            {/* 1. PRODUCT CARD */}
            <div className="bg-white rounded-lg shadow-sm border border-[#E1E3E5] p-5">
              <div className="flex justify-between items-center mb-4">
                <h2 className="font-semibold text-base">Target Product</h2>
                {selectedProduct && (
                  <button 
                    onClick={() => { setSelectedProduct(null); setGeneratedContent(null); }}
                    className="text-sm text-red-600 hover:text-red-700 font-medium"
                  >
                    Clear
                  </button>
                )}
              </div>

              {!selectedProduct ? (
                <div className="border-2 border-dashed border-[#E1E3E5] rounded-lg p-8 text-center space-y-3 bg-[#FAFAFA]">
                  <div className="mx-auto w-10 h-10 bg-[#E4E5E7] rounded-full flex items-center justify-center text-[#5C5F62]">
                    <ShoppingBag size={20} />
                  </div>
                  <p className="text-[#6D7175] text-sm">Select a product to analyze its specs and rewrite its copy.</p>
                  <button 
                    onClick={() => setPickerOpen(true)}
                    className="bg-white border border-[#C9CCD0] shadow-sm rounded px-3 py-1.5 text-sm font-medium hover:bg-[#F6F6F7] transition-colors"
                  >
                    Select Product
                  </button>
                </div>
              ) : (
                <div className="flex items-center p-3 bg-[#F0F5FF] border border-[#B3BCF5] rounded-lg">
                  <div className="p-2 bg-white rounded border border-[#E1E3E5] mr-3 text-[#5C5F62]">
                    <ShoppingBag size={20} />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-sm font-semibold">{selectedProduct.title}</h3>
                    <p className="text-xs text-[#6D7175]">ID: {selectedProduct.id.split('/').pop()}</p>
                  </div>
                  <span className="bg-[#E4E8FA] text-[#001C38] text-xs px-2 py-0.5 rounded-full font-medium border border-[#B3BCF5]">
                    Ready to Analyze
                  </span>
                </div>
              )}
            </div>

            {/* 2. CONFIGURATION CARD */}
            <div className="bg-white rounded-lg shadow-sm border border-[#E1E3E5] p-5">
              <h2 className="font-semibold text-base mb-4">Configuration</h2>
              
              <div className="space-y-4">
                {/* Vibe Check */}
                <div>
                  <label className="block text-sm font-medium mb-2 flex items-center gap-2">
                    <Sliders size={14} /> Vibe Check
                  </label>
                  <div className="flex bg-[#F1F2F4] p-0.5 rounded-lg border border-[#E1E3E5]">
                    {['edgy', 'minimalist', 'roast'].map((v) => (
                      <button
                        key={v}
                        onClick={() => setVibe(v)}
                        className={`flex-1 py-1.5 text-sm font-medium rounded-md capitalize transition-all ${
                          vibe === v ? 'bg-white text-black shadow-sm' : 'text-[#6D7175] hover:text-[#202223]'
                        }`}
                      >
                        {v === 'roast' ? 'Real Talk' : v}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Format & Keywords */}
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="flex-1">
                    <label className="block text-sm font-medium mb-1 flex items-center gap-2">
                       <AlignLeft size={14} /> Format
                    </label>
                    <div className="relative">
                      <select 
                        className="w-full border border-[#C9CCD0] rounded p-2 text-sm bg-white appearance-none pr-8 focus:ring-2 focus:ring-black focus:border-black outline-none"
                        value={format}
                        onChange={(e) => setFormat(e.target.value)}
                      >
                        <option value="paragraph">Paragraph</option>
                        <option value="bullets">Bullet Points</option>
                      </select>
                      <div className="absolute right-3 top-2.5 pointer-events-none text-[#5C5F62]">
                        <List size={14} />
                      </div>
                    </div>
                  </div>
                  <div className="flex-1">
                    <label className="block text-sm font-medium mb-1 flex items-center gap-2">
                       <Hash size={14} /> SEO Keywords
                    </label>
                    <input 
                      type="text"
                      className="w-full border border-[#C9CCD0] rounded p-2 text-sm focus:ring-2 focus:ring-black focus:border-black outline-none"
                      placeholder="e.g. organic, waterproof"
                      value={keywords}
                      onChange={(e) => setKeywords(e.target.value)}
                    />
                  </div>
                </div>

                <hr className="border-t border-[#E1E3E5] my-4" />

                <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
                   <label className="flex items-center space-x-2 cursor-pointer select-none">
                     <div 
                        className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${includeSocials ? 'bg-[#008060] border-[#008060]' : 'border-[#C9CCD0] bg-white'}`}
                        onClick={() => setIncludeSocials(!includeSocials)}
                     >
                        {includeSocials && <Check size={12} className="text-white" strokeWidth={3} />}
                     </div>
                     <span className="text-sm">Generate Social Media Posts</span>
                   </label>

                   <button
                      onClick={handleGenerate}
                      disabled={!selectedProduct || isGenerating}
                      className={`w-full sm:w-auto flex items-center justify-center space-x-2 px-6 py-2 rounded text-sm font-medium text-white transition-all shadow-sm
                        ${!selectedProduct || isGenerating 
                          ? 'bg-[#E1E3E5] text-[#8C9196] cursor-not-allowed' 
                          : 'bg-[#008060] hover:bg-[#006E52] active:bg-[#006048]'}`}
                   >
                      {isGenerating ? <LoadingSpinner /> : <Sparkles size={16} />}
                      <span>{isGenerating ? 'Writing Copy...' : 'Generate Content'}</span>
                   </button>
                </div>
              </div>
            </div>

            {/* 3. RESULTS CARD */}
            {generatedContent && (
              <div className="bg-white rounded-lg shadow-sm border border-[#E1E3E5] p-5 animate-fade-in-up">
                 <div className="flex justify-between items-center mb-4">
                    <div className="flex items-center space-x-2">
                       <h2 className="font-semibold text-base">Results</h2>
                       <span className="bg-[#E3F1DF] text-[#00692D] text-xs px-2 py-0.5 rounded font-medium">AI Generated</span>
                    </div>
                    <button 
                       onClick={() => navigator.clipboard.writeText(generatedContent.description)}
                       className="flex items-center space-x-1 text-sm text-[#5C5F62] hover:text-[#202223] px-2 py-1 rounded hover:bg-[#F6F6F7]"
                    >
                       <Copy size={14} />
                       <span>Copy HTML</span>
                    </button>
                 </div>

                 <div className="bg-[#F6F6F7] border border-[#E1E3E5] rounded p-4 font-mono text-sm text-[#202223] max-h-64 overflow-y-auto whitespace-pre-wrap">
                    <div dangerouslySetInnerHTML={{ __html: generatedContent.description }} />
                 </div>

                 {generatedContent.socials && (
                    <div className="mt-4">
                       <h3 className="font-semibold text-sm mb-2 flex items-center gap-2">
                          <Share2 size={14} /> Social Sidecar
                       </h3>
                       <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="p-3 bg-white border border-[#E1E3E5] rounded shadow-sm">
                             <div className="text-[10px] font-bold text-[#6D7175] mb-1">TWITTER / X</div>
                             <p className="text-sm text-[#202223]">{generatedContent.socials.twitter}</p>
                          </div>
                          <div className="p-3 bg-white border border-[#E1E3E5] rounded shadow-sm">
                             <div className="text-[10px] font-bold text-[#6D7175] mb-1">INSTAGRAM</div>
                             <p className="text-sm text-[#202223] whitespace-pre-wrap">{generatedContent.socials.instagram}</p>
                          </div>
                       </div>
                    </div>
                 )}

                 <hr className="border-t border-[#E1E3E5] my-4" />

                 <div className="flex justify-end">
                    <button
                       onClick={handleSave}
                       disabled={isSaving}
                       className="flex items-center space-x-2 px-4 py-2 rounded text-sm font-medium text-white bg-[#008060] hover:bg-[#006E52] transition-colors shadow-sm"
                    >
                       {isSaving ? <LoadingSpinner /> : <Save size={16} />}
                       <span>{isSaving ? 'Publishing...' : 'Save to Product'}</span>
                    </button>
                 </div>
              </div>
            )}
          </div>

          {/* --- RIGHT COLUMN (Info) --- */}
          <div className="space-y-4">
             <div className="bg-white rounded-lg shadow-sm border border-[#E1E3E5] p-5">
                <h3 className="font-semibold text-sm mb-2">How it works</h3>
                <p className="text-sm text-[#6D7175] mb-3">
                   This app analyzes your product's <strong>Metafields</strong> and <strong>Title</strong> to generate professional, high-impact copy.
                </p>
                <ul className="list-disc pl-5 text-sm text-[#6D7175] space-y-1">
                   <li>Select a product</li>
                   <li>Choose your Vibe</li>
                   <li>Generate & Publish</li>
                </ul>
             </div>
             
             <div className="text-center">
                <span className="text-xs text-[#6D7175] font-mono">v1.3.0-simulation</span>
             </div>
          </div>

        </div>
      </div>

      {/* --- MOCK PICKER MODAL --- */}
      {pickerOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
           <div className="bg-white rounded-lg shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[80vh]">
              <div className="p-4 border-b border-[#E1E3E5] flex justify-between items-center bg-[#F6F6F7]">
                 <h3 className="font-semibold text-sm">Select Product</h3>
                 <button onClick={() => setPickerOpen(false)} className="text-[#5C5F62] hover:text-[#202223]"><X size={20}/></button>
              </div>
              <div className="overflow-y-auto p-2">
                 {MOCK_PRODUCTS.map(p => (
                    <div 
                      key={p.id} 
                      onClick={() => handleProductSelect(p)}
                      className="flex items-center p-3 hover:bg-[#F1F2F4] rounded cursor-pointer group transition-colors border-b border-[#F1F2F4] last:border-0"
                    >
                       <div className="w-10 h-10 bg-[#E3E4E5] rounded flex items-center justify-center text-[#5C5F62] mr-3 group-hover:bg-white">
                          <ShoppingBag size={18} />
                       </div>
                       <div>
                          <div className="text-sm font-medium text-[#202223]">{p.title}</div>
                          <div className="text-xs text-[#6D7175]">{p.metafields.edges.length} Metafields available</div>
                       </div>
                    </div>
                 ))}
              </div>
           </div>
        </div>
      )}

      {/* --- TOAST NOTIFICATION --- */}
      {toast && (
        <div className="fixed bottom-10 left-1/2 transform -translate-x-1/2 bg-[#202223] text-white px-4 py-2 rounded shadow-lg flex items-center space-x-2 animate-bounce-short z-50">
           <div className="text-[#008060]"><Check size={16} /></div>
           <span className="text-sm font-medium">{toast}</span>
        </div>
      )}

      <style>{`
        .animate-fade-in-up { animation: fadeInUp 0.5s ease-out forwards; }
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes bounce-short {
          0%, 100% { transform: translate(-50%, 0); }
          50% { transform: translate(-50%, -5px); }
        }
        .animate-bounce-short {
          animation: bounce-short 0.4s ease-out forwards;
        }
      `}</style>
    </div>
  );
}