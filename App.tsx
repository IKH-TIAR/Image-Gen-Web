
import React, { useState, useRef } from 'react';
import { ModificationCategory, SubOption, ModificationRequest, AppSettings, loadSettings, saveSettings, IMAGE_MODELS } from './types';
import { modifyImage, identifyProduct } from './services/geminiService';
import ComparisonSlider from './components/ComparisonSlider';
import Settings from './components/Settings';
import BulkUpload from './components/BulkUpload';

const STUDIO_CONFIG: Record<ModificationCategory, { label: string; options: SubOption[] }> = {
  background: {
    label: 'Background & Surface',
    options: [
      { id: 'bg_off_white', label: 'Shift to Off-White', instruction: 'Change the background to a noticeably soft off-white or cream tone. The difference should be visible.' },
      { id: 'bg_beige', label: 'Shift to Beige', instruction: 'Change the background color to a warm beige or light tan. Make it clearly visible.' },
      { id: 'bg_fabric', label: 'Fabric Texture', instruction: 'Add a visible fabric-like linen or canvas texture to the background surface.' },
      { id: 'bg_wood', label: 'Wood Grain Texture', instruction: 'Replace the background/surface with a light wood grain texture. Should be noticeable.' },
      { id: 'bg_blur', label: 'Focus Shift', instruction: 'Add noticeable background blur (bokeh effect) to create depth separation from the product.' },
      { id: 'bg_surface', label: 'Surface Variance', instruction: 'Change the floor/table surface appearance - different material or color shade.' },
      { id: 'bg_smart_match', label: '✨ Smart Background Match', instruction: '__SMART_BACKGROUND__' }
    ]
  },
  lighting: {
    label: 'Lighting & Tone',
    options: [
      { id: 'light_warm', label: 'Warm Lighting Tone', instruction: 'Apply warm golden/orange lighting tones. The warmth should be clearly visible in the image.' },
      { id: 'light_cool', label: 'Cool Lighting Tone', instruction: 'Apply cool blue/daylight tones. The cooler temperature should be clearly visible.' },
      { id: 'light_shadow', label: 'Shadow Intensity', instruction: 'Make shadows noticeably darker and more defined. Increase shadow contrast.' },
      { id: 'light_exposure', label: 'Exposure Tuning', instruction: 'Brighten the overall image exposure by 10-15%. Make it visibly brighter.' },
      { id: 'light_contrast', label: 'Contrast Shift', instruction: 'Increase image contrast noticeably. Darks should be darker, lights should be lighter.' }
    ]
  },
  camera: {
    label: 'Camera Setup',
    options: [
      { id: 'cam_angle', label: '1-2 Degree Tilt', instruction: 'Apply a very subtle rotation of 1-2 degrees clockwise or counter-clockwise. The tilt should be barely noticeable but enough to change pixel data. Do NOT alter the product shape, proportions, or appearance.' },
      { id: 'cam_zoom', label: 'Zoom In (2-4%)', instruction: 'Zoom into the product by only 2-4%, a very subtle crop. The product must remain identical in appearance. Only slightly tighter framing.' },
      { id: 'cam_perspective', label: 'Micro Perspective Shift', instruction: 'Apply a very subtle perspective adjustment - as if the camera moved 1-2 inches to the side. The product must look virtually identical. Do NOT distort or reshape the product.' },
      { id: 'cam_crop', label: 'Slight Reframe', instruction: 'Shift the product position very slightly in the frame - move it a tiny amount off from original position. The product itself must remain completely unchanged.' }
    ]
  }
};

export { STUDIO_CONFIG };

const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<'studio' | 'settings'>('studio');
  const [studioMode, setStudioMode] = useState<'single' | 'bulk'>('single');
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [originalImage, setOriginalImage] = useState<string | null>(null);
  const [variants, setVariants] = useState<string[]>([]);
  const [selectedVariant, setSelectedVariant] = useState<number | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [customPrompt, setCustomPrompt] = useState('');
  const [productContext, setProductContext] = useState<{ name: string; description: string } | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentModel = IMAGE_MODELS.find(m => m.id === settings.selectedModel);

  const handleSaveSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);
    saveSettings(newSettings);
  };

  if (currentPage === 'settings') {
    return (
      <Settings
        settings={settings}
        onSave={handleSaveSettings}
        onBack={() => setCurrentPage('studio')}
      />
    );
  }

  if (studioMode === 'bulk') {
    return (
      <div className="min-h-screen">
        {/* MODE TOGGLE BAR */}
        <div className="fixed top-0 left-0 right-0 z-[60] bg-[#1a1a1a]/80 backdrop-blur-xl border-b border-[#333333]">
          <div className="flex items-center justify-between px-8 h-14">
            <div className="flex items-center gap-4">
              <span className="font-heading text-xl font-bold bg-gradient-to-r from-studio-blue via-studio-accent to-studio-purple bg-clip-text text-transparent">Uniqy</span>
              <div className="h-6 w-px bg-[#333333]"></div>
              <div className="flex bg-[#111111] rounded-lg p-1 border border-[#333333]">
                <button
                  onClick={() => setStudioMode('single')}
                  className="px-4 py-1.5 rounded-md text-[11px] font-bold transition-all text-studio-gray hover:text-studio-charcoal"
                >
                  Single
                </button>
                <button
                  className="px-4 py-1.5 rounded-md text-[11px] font-bold transition-all bg-gradient-to-r from-studio-blue to-studio-purple text-white shadow-sm"
                >
                  Bulk
                </button>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[10px] font-bold text-studio-gray uppercase tracking-widest">{currentModel?.name}</span>
              <button
                onClick={() => setCurrentPage('settings')}
                className="w-8 h-8 rounded-lg border border-[#333333] bg-[#1a1a1a] flex items-center justify-center hover:border-studio-accent/50 transition-all"
                title="Settings"
              >
                <svg className="w-3.5 h-3.5 text-studio-gray" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </button>
            </div>
          </div>
        </div>
        <div className="pt-14">
          <BulkUpload studioConfig={STUDIO_CONFIG} apiKey={settings.apiKey} />
        </div>
        {/* Copyright Footer */}
        <footer className="fixed bottom-0 left-0 right-0 bg-[#1a1a1a]/90 backdrop-blur-sm border-t border-[#333333] py-3 z-40">
          <p className="text-center text-[10px] text-studio-gray font-medium">
            © 2026 Solithar. All rights reserved.
          </p>
        </footer>
      </div>
    );
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check for API key before processing
    if (!settings.apiKey) {
      setError('No API key found. Please go to Settings and add your Gemini API key before uploading images.');
      // Reset file input
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = async (readerEvent) => {
      const base64 = readerEvent.target?.result as string;
      setOriginalImage(base64);
      setVariants([]);
      setSelectedVariant(null);
      setError(null);
      
      setIsDetecting(true);
      try {
        const info = await identifyProduct(base64, settings.apiKey);
        setProductContext(info);
      } catch (err: any) {
        console.error("Detection failed", err);
        setError(err.message || 'Product detection failed. Please check your API key.');
        setProductContext({ name: "Product", description: "Standard Item" });
      } finally {
        setIsDetecting(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleToggleOption = (id: string) => {
    // Find which category this option belongs to
    const category = Object.entries(STUDIO_CONFIG).find(([_, cat]) =>
      cat.options.some(opt => opt.id === id)
    );
    if (!category) return;

    const categoryOptionIds = category[1].options.map(opt => opt.id);

    setSelectedOptions(prev => {
      if (prev.includes(id)) {
        // Deselect if already selected
        return prev.filter(o => o !== id);
      }
      // Remove any other selection from the same category, then add this one
      return [...prev.filter(o => !categoryOptionIds.includes(o)), id];
    });
  };

  const handleGenerate = async () => {
    if (!originalImage || !productContext) return;
    if (!settings.apiKey) {
      setError('No API key configured. Go to Settings to add your Gemini API key.');
      return;
    }
    setIsProcessing(true);
    setError(null);

    const instructions = Object.values(STUDIO_CONFIG)
      .flatMap(cat => cat.options)
      .filter(opt => selectedOptions.includes(opt.id))
      .map(opt => opt.instruction)
      .join(' ');

    try {
      const result = await modifyImage({ 
        originalImage, 
        selectedOptions, 
        customPrompt,
        productType: productContext.name
      }, instructions, productContext);
      setVariants(result.variants);
    } catch (err: any) {
      setError(err.message || 'The studio engine encountered an error.');
    } finally {
      setIsProcessing(false);
    }
  };

  const downloadVariant = (idx: number) => {
    if (!variants[idx]) return;
    const link = document.createElement('a');
    link.href = variants[idx];
    link.download = `variant_${productContext?.name.replace(/\s+/g, '_')}_${idx + 1}.png`;
    link.click();
  };

  return (
    <div className="flex min-h-screen">
      {/* SIDEBAR: CONTROLS */}
      <aside className="w-[380px] bg-[#1a1a1a] border-r border-[#333333] flex flex-col fixed h-full z-50">
        <div className="p-8 flex-1 overflow-y-auto custom-scrollbar">
          <div className="flex items-center justify-between mb-10">
            <h1 className="font-heading text-3xl font-bold tracking-tight bg-gradient-to-r from-studio-blue via-studio-accent to-studio-purple bg-clip-text text-transparent">
              Uniqy
            </h1>
            <button
              onClick={() => setCurrentPage('settings')}
              className="w-9 h-9 rounded-lg border border-[#333333] bg-[#111111] flex items-center justify-center hover:border-studio-accent/50 hover:bg-[#1a1a1a] transition-all"
              title="Settings"
            >
              <svg className="w-4 h-4 text-studio-gray" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </button>
          </div>

          {/* Mode Toggle */}
          <div className="mb-4 flex bg-[#111111] rounded-xl p-1.5 border border-[#333333]">
            <button
              className="flex-1 px-4 py-2.5 rounded-lg text-[11px] font-bold transition-all bg-gradient-to-r from-studio-blue to-studio-purple text-white shadow-sm"
            >
              Single
            </button>
            <button
              onClick={() => setStudioMode('bulk')}
              className="flex-1 px-4 py-2.5 rounded-lg text-[11px] font-bold transition-all text-studio-gray hover:text-studio-charcoal"
            >
              Bulk
            </button>
          </div>

          {/* Active Model Indicator */}
          <div className="mb-6 px-4 py-3 rounded-xl bg-[#111111] border border-[#333333] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${settings.apiKey ? 'bg-green-500' : 'bg-red-400'}`}></div>
              <span className="text-[10px] font-bold text-studio-gray uppercase tracking-widest">Model</span>
            </div>
            <span className="text-[11px] font-bold text-studio-charcoal">{currentModel?.name || 'Not Set'}</span>
          </div>

          {!originalImage ? (
            <div className="text-center py-12 px-6">
              <div className="w-12 h-12 bg-[#111111] rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm border border-[#333333]">
                 <svg className="w-6 h-6 text-studio-gray" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
              </div>
              <p className="text-sm font-medium text-studio-gray">Upload a photo to begin studio adjustments.</p>
            </div>
          ) : (
            <div className="space-y-10 animate-reveal">
              {/* STATUS CARD */}
              <div className="bg-[#111111] p-5 rounded-xl border border-[#333333] shadow-sm">
                <label className="text-[10px] font-bold text-studio-gray uppercase tracking-widest block mb-2">AI Product Context</label>
                <div className="flex flex-col gap-1">
                  {isDetecting ? (
                    <div className="w-full h-4 bg-[#1a1a1a] animate-pulse rounded"></div>
                  ) : (
                    <>
                      <span className="text-sm font-bold text-studio-charcoal">{productContext?.name || "Detecting..."}</span>
                      <span className="text-[11px] text-studio-gray italic line-clamp-2">{productContext?.description}</span>
                    </>
                  )}
                </div>
              </div>

              {/* DYNAMIC CATEGORIES */}
              {Object.entries(STUDIO_CONFIG).map(([key, cat]) => (
                <div key={key} className="space-y-4">
                  <label className="text-[10px] font-bold text-studio-gray uppercase tracking-widest block mb-1">{cat.label}</label>
                  <div className="grid grid-cols-1 gap-2">
                    {cat.options.map(opt => (
                      <button
                        key={opt.id}
                        onClick={() => handleToggleOption(opt.id)}
                        className={`w-full text-left px-4 py-3 rounded-xl border text-[11px] font-bold transition-all ${
                          selectedOptions.includes(opt.id)
                            ? 'bg-gradient-to-r from-studio-blue to-studio-purple text-white border-studio-accent shadow-md'
                            : 'bg-[#111111] border-[#333333] text-studio-gray hover:border-studio-accent/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          {opt.label}
                          {selectedOptions.includes(opt.id) && (
                            <div className="w-1.5 h-1.5 rounded-full bg-studio-accent"></div>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              {/* DIRECTIVES */}
              <div className="space-y-3">
                <label className="text-[10px] font-bold text-studio-gray uppercase tracking-widest block">Manual Overrides</label>
                <textarea 
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="Additional specific notes..."
                  className="w-full h-20 p-4 bg-[#111111]/50 border border-[#333333] rounded-xl text-xs text-white placeholder-studio-gray focus:ring-1 focus:ring-studio-accent focus:bg-[#111111] outline-none transition-all resize-none font-medium"
                />
              </div>
            </div>
          )}
        </div>

        <div className="p-8 border-t border-[#333333] bg-[#1a1a1a]/90 backdrop-blur">
          <button
            disabled={!originalImage || isProcessing || selectedOptions.length === 0 || isDetecting}
            onClick={handleGenerate}
            className={`w-full h-14 font-bold rounded-xl transition-all flex items-center justify-center gap-3 shadow-xl ${
              !originalImage || isProcessing || selectedOptions.length === 0 || isDetecting
                ? 'bg-[#333333] text-studio-gray cursor-not-allowed shadow-none'
                : 'bg-gradient-to-r from-studio-blue to-studio-purple text-white hover:from-studio-accent hover:to-studio-purple shadow-studio-accent/20'
            }`}
          >
            {isProcessing ? (
              <div className="flex gap-1.5">
                <div className="w-1.5 h-1.5 bg-white rounded-full animate-bounce"></div>
                <div className="w-1.5 h-1.5 bg-white rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                <div className="w-1.5 h-1.5 bg-white rounded-full animate-bounce [animation-delay:-0.3s]"></div>
              </div>
            ) : (
              "Generate Quad Variant"
            )}
          </button>
        </div>
      </aside>

      {/* MAIN VIEW */}
      <main className="flex-1 ml-[380px] p-12 max-w-[1440px] mx-auto overflow-y-auto custom-scrollbar">
        <header className="flex justify-between items-end mb-16">
          <div className="animate-reveal">
            <h2 className="font-heading text-4xl font-bold text-studio-charcoal mb-2">Studio Monitor</h2>
            <p className="text-studio-gray font-medium">Bypass detection through subtle environmental adjustments.</p>
          </div>
          
          <div className="flex gap-4">
            {originalImage && (
              <button 
                onClick={() => { setOriginalImage(null); setVariants([]); setProductContext(null); setSelectedOptions([]); }}
                className="px-6 py-3 rounded-lg border border-[#333333] text-studio-gray hover:text-studio-charcoal font-bold text-sm transition-all"
              >
                Clear Scene
              </button>
            )}
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="bg-gradient-to-r from-studio-blue to-studio-purple text-white px-8 py-3 rounded-lg font-bold text-sm hover:from-studio-accent hover:to-studio-purple transition-all shadow-lg"
            >
              Upload Asset
            </button>
            <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileChange} />
          </div>
        </header>

        {error && (
          <div className="mb-12 bg-red-900/30 border border-red-800/50 p-6 rounded-xl text-red-300 text-sm font-medium flex gap-4 items-center animate-reveal shadow-sm">
            <svg className="w-6 h-6 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            <div>
              <p className="font-bold">Studio Engine Alert</p>
              <p className="opacity-80">{error}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-12">
          {!originalImage ? (
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="aspect-[16/7] bg-[#1a1a1a] border-2 border-dashed border-[#333333] rounded-3xl flex flex-col items-center justify-center cursor-pointer group hover:bg-[#222222] hover:border-studio-accent transition-all duration-700"
            >
              <div className="w-20 h-20 bg-[#111111] rounded-full flex items-center justify-center mb-6 shadow-sm border border-[#333333] group-hover:scale-110 transition-transform">
                <svg className="w-8 h-8 text-studio-gray group-hover:text-studio-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
              </div>
              <h3 className="font-heading text-2xl font-bold text-studio-charcoal">Import Photography</h3>
              <p className="text-studio-gray mt-2 font-medium">Bypass duplication filters effortlessly</p>
            </div>
          ) : (
            <>
              {variants.length === 0 ? (
                <div className="animate-reveal">
                  <div className="relative aspect-video bg-[#1a1a1a] rounded-3xl overflow-hidden border border-[#333333] flex items-center justify-center">
                    <img src={originalImage} alt="Analysis Preview" className="max-h-full object-contain" />
                    {isProcessing && (
                      <div className="absolute inset-0 bg-[#111111]/70 backdrop-blur flex flex-col items-center justify-center gap-6">
                        <div className="w-16 h-16 relative">
                          <div className="absolute inset-0 border-4 border-[#333333] rounded-full"></div>
                          <div className="absolute inset-0 border-4 border-studio-accent rounded-full border-t-transparent animate-spin"></div>
                        </div>
                        <div className="text-center">
                          <h4 className="font-bold text-studio-charcoal uppercase tracking-widest text-[11px] mb-2">Generating Quad-Variants</h4>
                          <p className="text-studio-gray text-xs font-medium">Applying parallel pixel signature shifts...</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-12 animate-reveal">
                  {/* COMPARISON VIEW */}
                  {selectedVariant !== null && (
                    <div className="bg-[#1a1a1a] p-8 rounded-3xl border border-[#333333] shadow-2xl animate-reveal">
                      <ComparisonSlider 
                        before={originalImage} 
                        after={variants[selectedVariant]} 
                      />
                      <div className="mt-8 flex justify-between items-center">
                        <button 
                          onClick={() => setSelectedVariant(null)}
                          className="px-6 py-2.5 rounded-xl border border-[#333333] text-[11px] font-bold text-studio-gray hover:text-studio-charcoal transition-all flex items-center gap-2"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
                          Return to Grid
                        </button>
                        <button 
                          onClick={() => downloadVariant(selectedVariant)}
                          className="px-8 py-3 bg-gradient-to-r from-studio-blue to-studio-purple text-white rounded-xl text-[11px] font-bold shadow-lg shadow-studio-accent/20 hover:from-studio-accent hover:to-studio-purple transition-all flex items-center gap-2"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                          Download Final Asset
                        </button>
                      </div>
                    </div>
                  )}

                  {/* SELECTION GRID */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
                    {variants.map((v, idx) => (
                      <div 
                        key={idx}
                        className={`relative group rounded-2xl overflow-hidden cursor-pointer transition-all border-4 ${
                          selectedVariant === idx ? 'border-studio-accent ring-4 ring-studio-accent/10 shadow-2xl' : 'border-transparent hover:border-studio-gray/10'
                        }`}
                        onClick={() => setSelectedVariant(idx)}
                      >
                        <img src={v} className="aspect-square w-full h-full object-cover" alt={`Variant ${idx + 1}`} />
                        <div className="absolute top-4 left-4">
                          <span className="bg-[#111111]/95 backdrop-blur-sm px-3 py-1.5 rounded-lg text-[10px] font-bold text-studio-charcoal shadow-sm border border-[#333333]">
                            Variant 0{idx + 1}
                          </span>
                        </div>
                        <div className="absolute inset-0 bg-studio-accent/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-[1px]">
                           <span className="bg-[#111111] px-5 py-2.5 rounded-full text-[10px] font-bold text-studio-charcoal shadow-xl">Compare Detail</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>
      {/* Copyright Footer */}
      <footer className="fixed bottom-0 left-0 right-0 bg-[#1a1a1a]/90 backdrop-blur-sm border-t border-[#333333] py-3 z-40">
        <p className="text-center text-[10px] text-studio-gray font-medium">
          © 2026 Solithar. All rights reserved.
        </p>
      </footer>
    </div>
  );
};

export default App;
