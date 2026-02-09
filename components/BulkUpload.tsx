
import React, { useState, useRef } from 'react';
import { BulkImageItem, SubOption } from '../types';
import { identifyProduct, identifyProductWithContext, generateBulkVariant, analyzeBackground, generateAlternativeBackground, generateBulkVariantWithSmartBackground } from '../services/geminiService';
import ComparisonSlider from './ComparisonSlider';

interface BulkUploadProps {
  studioConfig: Record<string, { label: string; options: SubOption[] }>;
  apiKey: string;
}

const BulkUpload: React.FC<BulkUploadProps> = ({ studioConfig, apiKey }) => {
  const [items, setItems] = useState<BulkImageItem[]>([]);
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [customPrompt, setCustomPrompt] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isAnalyzingBackground, setIsAnalyzingBackground] = useState(false);
  const [smartBackgroundDescription, setSmartBackgroundDescription] = useState<string | null>(null);
  const [compareIndex, setCompareIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setError(null);

    // Check for API key before processing
    if (!apiKey) {
      setError('No API key found. Please go to Settings and add your Gemini API key before uploading images.');
      // Reset file input
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    // Pre-allocate array with correct size to preserve file selection order
    const newItems: BulkImageItem[] = new Array(files.length);
    const readPromises: Promise<void>[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const id = `bulk_${Date.now()}_${i}`;
      const index = i; // capture index for closure
      readPromises.push(
        new Promise<void>((resolve) => {
          const reader = new FileReader();
          reader.onload = (readerEvent) => {
            const base64 = readerEvent.target?.result as string;
            newItems[index] = {
              id,
              originalImage: base64,
              productContext: null,
              generatedVariant: null,
              status: 'detecting',
            };
            resolve();
          };
          reader.readAsDataURL(file);
        })
      );
    }

    await Promise.all(readPromises);
    setItems(prev => [...prev, ...newItems]);

    // Auto-detect products for all new images
    // Use first detected product as context hint for subsequent images
    let firstDetectedContext: { name: string; description: string } | null = null;
    
    for (let i = 0; i < newItems.length; i++) {
      const item = newItems[i];
      try {
        let info: { name: string; description: string };
        
        if (i === 0 || !firstDetectedContext) {
          // First image: detect without context
          info = await identifyProduct(item.originalImage, apiKey);
          firstDetectedContext = info;
        } else {
          // Subsequent images: use first image's context as hint
          info = await identifyProductWithContext(item.originalImage, firstDetectedContext, apiKey);
        }
        
        setItems(prev =>
          prev.map(it =>
            it.id === item.id ? { ...it, productContext: info, status: 'ready' } : it
          )
        );
      } catch {
        setItems(prev =>
          prev.map(it =>
            it.id === item.id
              ? { ...it, productContext: firstDetectedContext || { name: 'Product', description: 'Standard Item' }, status: 'ready' }
              : it
          )
        );
      }
    }

    // Reset file input so the same files can be re-selected
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeItem = (id: string) => {
    setItems(prev => prev.filter(it => it.id !== id));
    if (compareIndex !== null) {
      const idx = items.findIndex(it => it.id === id);
      if (idx === compareIndex) setCompareIndex(null);
      else if (idx < compareIndex) setCompareIndex(compareIndex - 1);
    }
  };

  const handleToggleOption = (id: string) => {
    // Find which category this option belongs to
    const category = (Object.entries(studioConfig) as [string, { label: string; options: SubOption[] }][]).find(([_, cat]) =>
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

  const handleGenerateAll = async () => {
    if (!apiKey) {
      setError('No API key configured. Go to Settings to add your Gemini API key.');
      return;
    }
    // Only process items that are ready or had errors - NOT already done items
    const readyItems = items.filter(it => it.status === 'ready' || it.status === 'error');
    if (readyItems.length === 0) return;

    setIsProcessing(true);
    setError(null);

    // Check if smart background option is selected
    const isSmartBackground = selectedOptions.includes('bg_smart_match');

    // Build instructions from selected options, excluding the smart background sentinel
    const instructions = Object.values(studioConfig)
      .flatMap((cat: { label: string; options: SubOption[] }) => cat.options)
      .filter(opt => selectedOptions.includes(opt.id) && opt.instruction !== '__SMART_BACKGROUND__')
      .map(opt => opt.instruction)
      .join(' ');

    // If smart background is selected, analyze the first image's background and generate alternative
    let alternativeBackground: string | null = smartBackgroundDescription;
    if (isSmartBackground && !alternativeBackground) {
      setIsAnalyzingBackground(true);
      try {
        // Use the first ready image to analyze background
        const referenceImage = readyItems[0].originalImage;
        const bgAnalysis = await analyzeBackground(referenceImage, apiKey);
        alternativeBackground = await generateAlternativeBackground(bgAnalysis, apiKey);
        setSmartBackgroundDescription(alternativeBackground);
      } catch (err: any) {
        setError('Failed to analyze background. Falling back to standard generation.');
        alternativeBackground = null;
      } finally {
        setIsAnalyzingBackground(false);
      }
    }

    // Process sequentially to avoid rate limits
    for (const item of readyItems) {
      setItems(prev =>
        prev.map(it => (it.id === item.id ? { ...it, status: 'processing', error: undefined } : it))
      );
      try {
        let variant: string;
        if (isSmartBackground && alternativeBackground) {
          variant = await generateBulkVariantWithSmartBackground(
            item.originalImage,
            instructions,
            customPrompt,
            item.productContext || { name: 'Product', description: 'Standard Item' },
            alternativeBackground
          );
        } else {
          variant = await generateBulkVariant(
            item.originalImage,
            instructions,
            customPrompt,
            item.productContext || { name: 'Product', description: 'Standard Item' }
          );
        }
        setItems(prev =>
          prev.map(it =>
            it.id === item.id ? { ...it, generatedVariant: variant, status: 'done' } : it
          )
        );
      } catch (err: any) {
        setItems(prev =>
          prev.map(it =>
            it.id === item.id ? { ...it, status: 'error', error: err.message || 'Generation failed' } : it
          )
        );
      }
    }

    setIsProcessing(false);
  };

  // Regenerate a single item
  const regenerateSingle = async (item: BulkImageItem) => {
    if (!apiKey) {
      setError('No API key configured. Go to Settings to add your Gemini API key.');
      return;
    }
    if (selectedOptions.length === 0) {
      setError('Please select at least one option before regenerating.');
      return;
    }

    setIsRegenerating(true);
    setError(null);

    const isSmartBackground = selectedOptions.includes('bg_smart_match');

    const instructions = Object.values(studioConfig)
      .flatMap((cat: { label: string; options: SubOption[] }) => cat.options)
      .filter(opt => selectedOptions.includes(opt.id) && opt.instruction !== '__SMART_BACKGROUND__')
      .map(opt => opt.instruction)
      .join(' ');

    // Clear generated variant and reset to original image for regeneration
    setItems(prev =>
      prev.map(it => (it.id === item.id ? { ...it, generatedVariant: null, status: 'processing', error: undefined } : it))
    );

    try {
      let variant: string;
      if (isSmartBackground && smartBackgroundDescription) {
        variant = await generateBulkVariantWithSmartBackground(
          item.originalImage,
          instructions,
          customPrompt,
          item.productContext || { name: 'Product', description: 'Standard Item' },
          smartBackgroundDescription
        );
      } else {
        variant = await generateBulkVariant(
          item.originalImage,
          instructions,
          customPrompt,
          item.productContext || { name: 'Product', description: 'Standard Item' }
        );
      }
      setItems(prev =>
        prev.map(it =>
          it.id === item.id ? { ...it, generatedVariant: variant, status: 'done' } : it
        )
      );
    } catch (err: any) {
      setItems(prev =>
        prev.map(it =>
          it.id === item.id ? { ...it, status: 'error', error: err.message || 'Regeneration failed' } : it
        )
      );
    } finally {
      setIsRegenerating(false);
    }
  };

  // Download single variant using browser download
  const downloadSingleVariant = (item: BulkImageItem) => {
    if (!item.generatedVariant) return;
    
    const fileName = `uniqy_${item.productContext?.name.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '') || 'variant'}.png`;
    const link = document.createElement('a');
    link.href = item.generatedVariant;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const downloadAll = async () => {
    if (isDownloading) return;
    
    setIsDownloading(true);
    try {
      const doneItems = items.filter(it => it.status === 'done' && it.generatedVariant);
      
      for (let i = 0; i < doneItems.length; i++) {
        const item = doneItems[i];
        if (!item.generatedVariant) continue;
        
        const fileName = `uniqy_${(i + 1).toString().padStart(2, '0')}_${item.productContext?.name.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '') || 'variant'}.png`;
        const link = document.createElement('a');
        link.href = item.generatedVariant;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        // Small delay between downloads to avoid browser blocking
        await new Promise(resolve => setTimeout(resolve, 300));
      }
      
      setError(null);
    } catch (err) {
      setError('Failed to download images');
    } finally {
      setIsDownloading(false);
    }
  };

  const doneCount = items.filter(it => it.status === 'done').length;
  const totalCount = items.length;
  const processingItem = items.find(it => it.status === 'processing');
  const allDetected = items.length > 0 && items.every(it => it.status !== 'detecting');

  return (
    <div className="flex min-h-screen">
      {/* SIDEBAR */}
      <aside className="w-[380px] bg-[#1a1a1a] border-r border-[#333333] flex flex-col fixed top-14 h-[calc(100vh-3.5rem)] z-50">
        <div className="p-8 flex-1 overflow-y-auto custom-scrollbar min-h-0">

          {/* QUEUE STATUS */}
          <div className="bg-[#111111] p-5 rounded-xl border border-[#333333] shadow-sm mb-8">
            <label className="text-[10px] font-bold text-studio-gray uppercase tracking-widest block mb-3">Bulk Queue</label>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-studio-accent/20 rounded-xl flex items-center justify-center">
                  <span className="text-lg font-bold text-studio-accent">{totalCount}</span>
                </div>
                <div>
                  <span className="text-sm font-bold text-studio-charcoal block">Images Queued</span>
                  <span className="text-[10px] text-studio-gray">{doneCount} / {totalCount} generated</span>
                </div>
              </div>
              {totalCount > 0 && (
                <button
                  onClick={() => { setItems([]); setCompareIndex(null); setSmartBackgroundDescription(null); }}
                  className="text-[10px] font-bold text-red-400 hover:text-red-600 transition-all"
                >
                  Clear All
                </button>
              )}
            </div>
            {isProcessing && isAnalyzingBackground && (
              <div className="mt-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-2 h-2 bg-purple-400 rounded-full animate-pulse"></div>
                  <span className="text-[10px] font-bold text-studio-gray uppercase tracking-widest">Analyzing Background</span>
                </div>
                <span className="text-[11px] font-medium text-purple-300">Detecting background context from first image...</span>
              </div>
            )}
            {isProcessing && !isAnalyzingBackground && processingItem && (
              <div className="mt-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-2 h-2 bg-studio-accent rounded-full animate-pulse"></div>
                  <span className="text-[10px] font-bold text-studio-gray uppercase tracking-widest">Processing</span>
                </div>
                <span className="text-[11px] font-medium text-studio-charcoal">{processingItem.productContext?.name || 'Image'}</span>
                <div className="mt-2 w-full bg-[#333333] rounded-full h-1.5">
                  <div
                    className="bg-gradient-to-r from-studio-blue to-studio-purple h-1.5 rounded-full transition-all duration-500"
                    style={{ width: `${totalCount > 0 ? (doneCount / totalCount) * 100 : 0}%` }}
                  ></div>
                </div>
              </div>
            )}
          </div>

          {/* CENTRALIZED OPTIONS */}
          <div className="space-y-10 animate-reveal">
            {(Object.entries(studioConfig) as [string, { label: string; options: SubOption[] }][]).map(([key, cat]) => (
              <div key={key} className="space-y-4">
                <label className="text-[10px] font-bold text-studio-gray uppercase tracking-widest block mb-1">{cat.label}</label>
                <div className="grid grid-cols-1 gap-2">
                  {cat.options.map(opt => (
                    <button
                      key={opt.id}
                      onClick={() => handleToggleOption(opt.id)}
                      disabled={isProcessing}
                      className={`w-full text-left px-4 py-3 rounded-xl border text-[11px] font-bold transition-all ${
                        selectedOptions.includes(opt.id)
                          ? 'bg-gradient-to-r from-studio-blue to-studio-purple text-white border-studio-accent shadow-md'
                          : 'bg-[#111111] border-[#333333] text-studio-gray hover:border-studio-accent/50'
                      } ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}`}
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

            {/* Smart Background Status Indicator */}
            {selectedOptions.includes('bg_smart_match') && smartBackgroundDescription && (
              <div className="bg-purple-900/20 border border-purple-800/30 rounded-xl p-4 -mt-6">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-2 h-2 bg-purple-400 rounded-full"></div>
                  <span className="text-[10px] font-bold text-purple-300 uppercase tracking-widest">Smart Background Ready</span>
                </div>
                <p className="text-[10px] text-purple-200/70 leading-relaxed line-clamp-3">{smartBackgroundDescription}</p>
                <button
                  onClick={() => setSmartBackgroundDescription(null)}
                  className="mt-2 text-[9px] font-bold text-purple-400 hover:text-purple-300 transition-all uppercase tracking-widest"
                >
                  Re-analyze on next run →
                </button>
              </div>
            )}

            {/* DIRECTIVES */}
            <div className="space-y-3">
              <label className="text-[10px] font-bold text-studio-gray uppercase tracking-widest block">Manual Overrides</label>
              <textarea
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="Additional specific notes for all images..."
                disabled={isProcessing}
                className="w-full h-20 p-4 bg-[#111111]/50 border border-[#333333] rounded-xl text-xs text-white placeholder-studio-gray focus:ring-1 focus:ring-studio-accent focus:bg-[#111111] outline-none transition-all resize-none font-medium disabled:opacity-50"
              />
            </div>
          </div>
        </div>

        {/* BOTTOM ACTION */}
        <div className="p-8 border-t border-[#333333] bg-[#1a1a1a]/90 backdrop-blur space-y-3">
          <button
            disabled={items.length === 0 || isProcessing || selectedOptions.length === 0 || !allDetected}
            onClick={handleGenerateAll}
            className={`w-full h-14 font-bold rounded-xl transition-all flex items-center justify-center gap-3 shadow-xl ${
              items.length === 0 || isProcessing || selectedOptions.length === 0 || !allDetected
                ? 'bg-[#333333] text-studio-gray cursor-not-allowed shadow-none'
                : 'bg-gradient-to-r from-studio-blue to-studio-purple text-white hover:from-studio-accent hover:to-studio-purple shadow-studio-accent/20'
            }`}
          >
            {isProcessing ? (
              <div className="flex items-center gap-3">
                <div className="flex gap-1.5">
                  <div className="w-1.5 h-1.5 bg-white rounded-full animate-bounce"></div>
                  <div className="w-1.5 h-1.5 bg-white rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                  <div className="w-1.5 h-1.5 bg-white rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                </div>
                <span className="text-sm">{doneCount}/{totalCount}</span>
              </div>
            ) : (
              `Generate ${totalCount} Variant${totalCount !== 1 ? 's' : ''}`
            )}
          </button>
          {doneCount > 0 && !isProcessing && (
            <button
              onClick={downloadAll}
              disabled={isDownloading}
              className={`w-full h-11 font-bold rounded-xl border text-sm transition-all flex items-center justify-center gap-2 ${
                isDownloading 
                  ? 'border-studio-gray text-studio-gray cursor-not-allowed'
                  : 'border-studio-charcoal text-studio-charcoal hover:bg-gradient-to-r hover:from-studio-blue hover:to-studio-purple hover:text-white hover:border-transparent'
              }`}
            >
              {isDownloading ? (
                <>
                  <div className="w-4 h-4 border-2 border-studio-gray border-t-transparent rounded-full animate-spin"></div>
                  Saving Images...
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9a2 2 0 00-2 2v5a2 2 0 01-2 2z" /></svg>
                  Save All ({doneCount})
                </>
              )}
            </button>
          )}
        </div>
      </aside>

      {/* MAIN VIEW */}
      <main className="flex-1 ml-[380px] p-12 max-w-[1440px] mx-auto overflow-y-auto custom-scrollbar">
        {error && (
          <div className="mb-8 bg-red-900/30 border border-red-800/50 p-6 rounded-xl text-red-300 text-sm font-medium flex gap-4 items-center animate-reveal shadow-sm">
            <svg className="w-6 h-6 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            <div>
              <p className="font-bold">Studio Engine Alert</p>
              <p className="opacity-80">{error}</p>
            </div>
          </div>
        )}

        {/* COMPARISON MODAL */}
        {compareIndex !== null && items[compareIndex] && items[compareIndex].generatedVariant && (
          <div className="mb-12 bg-[#1a1a1a] p-8 rounded-3xl border border-[#333333] shadow-2xl animate-reveal">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="font-heading text-lg font-bold text-studio-charcoal">{items[compareIndex].productContext?.name || 'Product'}</h3>
                <p className="text-xs text-studio-gray">{items[compareIndex].productContext?.description}</p>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setCompareIndex(null)}
                  className="px-5 py-2 rounded-xl border border-[#333333] text-[11px] font-bold text-studio-gray hover:text-studio-charcoal transition-all flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                  Close
                </button>
                <button
                  onClick={() => regenerateSingle(items[compareIndex])}
                  disabled={isRegenerating || isProcessing}
                  className={`px-5 py-2 rounded-xl border text-[11px] font-bold transition-all flex items-center gap-2 ${
                    isRegenerating || isProcessing
                      ? 'border-[#333333] text-studio-gray cursor-not-allowed'
                      : 'border-orange-500/50 text-orange-400 hover:bg-orange-500/10 hover:border-orange-500'
                  }`}
                >
                  {isRegenerating ? (
                    <>
                      <div className="w-4 h-4 border-2 border-orange-400 border-t-transparent rounded-full animate-spin"></div>
                      Regenerating...
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
                      Regenerate
                    </>
                  )}
                </button>
                <button
                  onClick={() => downloadSingleVariant(items[compareIndex])}
                  className="px-6 py-2 bg-gradient-to-r from-studio-blue to-studio-purple text-white rounded-xl text-[11px] font-bold shadow-lg hover:from-studio-accent hover:to-studio-purple transition-all flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                  Download
                </button>
              </div>
            </div>
            <ComparisonSlider
              before={items[compareIndex].originalImage}
              after={items[compareIndex].generatedVariant!}
            />
          </div>
        )}

        {/* UPLOAD ZONE + GRID */}
        {items.length === 0 ? (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="aspect-[16/7] bg-[#1a1a1a] border-2 border-dashed border-[#333333] rounded-3xl flex flex-col items-center justify-center cursor-pointer group hover:bg-[#222222] hover:border-studio-accent transition-all duration-700"
          >
            <div className="w-20 h-20 bg-[#111111] rounded-full flex items-center justify-center mb-6 shadow-sm border border-[#333333] group-hover:scale-110 transition-transform">
              <svg className="w-8 h-8 text-studio-gray group-hover:text-studio-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4-4V7a4 4 0 014-4h6m4 0h6m-6 0v6m0-6l6 6" />
              </svg>
            </div>
            <h3 className="font-heading text-2xl font-bold text-studio-charcoal">Bulk Import</h3>
            <p className="text-studio-gray mt-2 font-medium">Select multiple product photos at once</p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* TOP BAR */}
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-heading text-2xl font-bold text-studio-charcoal">Bulk Queue</h2>
                <p className="text-sm text-studio-gray font-medium">{totalCount} images • {doneCount} generated</p>
              </div>
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isProcessing}
                className="bg-gradient-to-r from-studio-blue to-studio-purple text-white px-6 py-3 rounded-lg font-bold text-sm hover:from-studio-accent hover:to-studio-purple transition-all shadow-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                Add More
              </button>
            </div>

            {/* IMAGE GRID */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-6">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="bg-[#1a1a1a] rounded-2xl border border-[#333333] overflow-hidden shadow-sm hover:shadow-md transition-all animate-reveal"
                >
                  {/* Image Section */}
                  <div className="relative aspect-square">
                    <img
                      src={item.generatedVariant || item.originalImage}
                      alt={item.productContext?.name || `Image ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />

                    {/* Status Badge */}
                    <div className="absolute top-3 left-3">
                      {item.status === 'detecting' && (
                        <span className="bg-yellow-100 text-yellow-700 px-3 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                          <div className="w-1.5 h-1.5 bg-yellow-500 rounded-full animate-pulse"></div>
                          Detecting
                        </span>
                      )}
                      {item.status === 'ready' && (
                        <span className="bg-blue-50 text-blue-600 px-3 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wider">
                          Ready
                        </span>
                      )}
                      {item.status === 'processing' && (
                        <span className="bg-studio-accent/10 text-studio-accent px-3 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                          <div className="w-1.5 h-1.5 bg-studio-accent rounded-full animate-pulse"></div>
                          Generating
                        </span>
                      )}
                      {item.status === 'done' && (
                        <span className="bg-green-50 text-green-600 px-3 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                          Done
                        </span>
                      )}
                      {item.status === 'error' && (
                        <span className="bg-red-50 text-red-600 px-3 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wider">
                          Error
                        </span>
                      )}
                    </div>

                    {/* Remove button */}
                    {!isProcessing && (
                      <button
                        onClick={(e) => { e.stopPropagation(); removeItem(item.id); }}
                        className="absolute top-3 right-3 w-7 h-7 bg-[#111111]/90 backdrop-blur-sm rounded-lg flex items-center justify-center hover:bg-red-900/50 transition-all border border-[#333333]"
                      >
                        <svg className="w-3.5 h-3.5 text-studio-gray hover:text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                      </button>
                    )}

                    {/* Processing overlay */}
                    {item.status === 'processing' && (
                      <div className="absolute inset-0 bg-[#111111]/60 backdrop-blur-sm flex items-center justify-center">
                        <div className="w-12 h-12 relative">
                          <div className="absolute inset-0 border-4 border-[#333333] rounded-full"></div>
                          <div className="absolute inset-0 border-4 border-studio-accent rounded-full border-t-transparent animate-spin"></div>
                        </div>
                      </div>
                    )}

                    {/* Compare overlay for done items */}
                    {item.status === 'done' && (
                      <div
                        onClick={() => setCompareIndex(idx)}
                        className="absolute inset-0 bg-studio-accent/20 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer backdrop-blur-[1px]"
                      >
                        <span className="bg-[#111111] px-5 py-2.5 rounded-full text-[10px] font-bold text-studio-charcoal shadow-xl">Compare</span>
                      </div>
                    )}
                  </div>

                  {/* Info Section */}
                  <div className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        {item.status === 'detecting' ? (
                          <div className="w-24 h-3.5 bg-[#333333] animate-pulse rounded"></div>
                        ) : (
                          <span className="text-xs font-bold text-studio-charcoal block truncate">{item.productContext?.name || 'Product'}</span>
                        )}
                        {item.error && (
                          <span className="text-[10px] text-red-500 mt-0.5 block truncate">{item.error}</span>
                        )}
                      </div>
                      {item.status === 'done' && (
                        <button
                          onClick={() => downloadSingleVariant(item)}
                          className="ml-2 w-8 h-8 rounded-lg bg-[#111111] flex items-center justify-center hover:bg-gradient-to-r hover:from-studio-blue hover:to-studio-purple hover:text-white text-studio-gray transition-all flex-shrink-0"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <input
          type="file"
          ref={fileInputRef}
          className="hidden"
          accept="image/*"
          multiple
          onChange={handleFilesChange}
        />
      </main>
    </div>
  );
};

export default BulkUpload;
