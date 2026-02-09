
import React, { useState, useEffect } from 'react';
import { AppSettings, ImageModel, IMAGE_MODELS } from '../types';

interface SettingsProps {
  settings: AppSettings;
  onSave: (settings: AppSettings) => void;
  onBack: () => void;
}

const Settings: React.FC<SettingsProps> = ({ settings, onSave, onBack }) => {
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [selectedModel, setSelectedModel] = useState<string>(settings.selectedModel);
  const [showKey, setShowKey] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    onSave({ apiKey, selectedModel });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const maskedKey = apiKey ? apiKey.slice(0, 6) + '•'.repeat(Math.max(0, apiKey.length - 10)) + apiKey.slice(-4) : '';

  return (
    <div className="min-h-screen bg-[#111111]">
      {/* HEADER */}
      <div className="border-b border-[#333333] bg-[#1a1a1a]">
        <div className="max-w-2xl mx-auto px-8 py-6 flex items-center gap-4">
          <button
            onClick={onBack}
            className="w-10 h-10 rounded-xl border border-[#333333] bg-[#111111] flex items-center justify-center hover:border-[#554fce]/50 transition-all"
          >
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
          </button>
          <div>
            <h1 className="font-heading text-2xl font-bold text-white">Settings</h1>
            <p className="text-sm text-[#9ca3af] font-medium">Configure your API key and model preferences</p>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-8 py-10 space-y-10 animate-reveal">
        {/* API KEY SECTION */}
        <div className="bg-[#1a1a1a] rounded-2xl border border-[#333333] p-8 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-[#554fce]/20 rounded-xl flex items-center justify-center">
              <svg className="w-5 h-5 text-[#554fce]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-bold text-white font-heading">API Key</h2>
              <p className="text-xs text-[#9ca3af]">Your Google Gemini API key for image generation</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Enter your Gemini API key..."
                className="w-full px-5 py-4 bg-[#111111] border border-[#333333] rounded-xl text-sm font-medium text-white placeholder-[#9ca3af] focus:ring-2 focus:ring-[#554fce]/30 focus:border-[#554fce] outline-none transition-all pr-24"
              />
              <button
                onClick={() => setShowKey(!showKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 px-4 py-1.5 rounded-lg text-[10px] font-bold text-[#9ca3af] hover:text-white bg-[#1a1a1a] border border-[#333333] transition-all"
              >
                {showKey ? 'HIDE' : 'SHOW'}
              </button>
            </div>

            {apiKey && (
              <div className="flex items-center gap-2 text-xs">
                <div className="w-2 h-2 rounded-full bg-green-500"></div>
                <span className="text-[#9ca3af] font-medium">Key loaded: {maskedKey}</span>
              </div>
            )}

            <div className="bg-[#111111] rounded-xl p-4 border border-[#333333]">
              <p className="text-[11px] text-[#9ca3af] leading-relaxed">
                <span className="font-bold text-white">How to get an API key:</span> Visit{' '}
                <span className="text-[#554fce] font-bold">aistudio.google.com</span>, sign in with your Google account, 
                and create an API key. Your key is stored locally and never sent to any server except Google's API.
              </p>
            </div>
          </div>
        </div>

        {/* MODEL SELECTION */}
        <div className="bg-[#1a1a1a] rounded-2xl border border-[#333333] p-8 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-[#554fce]/20 rounded-xl flex items-center justify-center">
              <svg className="w-5 h-5 text-[#554fce]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-bold text-white font-heading">Image Generation Model</h2>
              <p className="text-xs text-[#9ca3af]">Select which AI model to use for generating variants</p>
            </div>
          </div>

          <div className="space-y-3">
            {IMAGE_MODELS.map((model) => (
              <button
                key={model.id}
                onClick={() => setSelectedModel(model.id)}
                className={`w-full text-left p-5 rounded-xl border-2 transition-all ${
                  selectedModel === model.id
                    ? 'border-[#554fce] bg-[#554fce]/10 shadow-md shadow-[#554fce]/10'
                    : 'border-[#333333] bg-[#111111] hover:border-[#9ca3af]/30 hover:bg-[#1a1a1a]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-white">{model.name}</span>
                      {model.badge && (
                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider ${
                          model.badge === 'PRO' 
                            ? 'bg-gradient-to-r from-[#195cc9] to-[#873cbd] text-white' 
                            : 'bg-white text-[#111111]'
                        }`}>
                          {model.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#9ca3af] mt-1">{model.description}</p>
                  </div>
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                    selectedModel === model.id
                      ? 'border-[#554fce]'
                      : 'border-[#333333]'
                  }`}>
                    {selectedModel === model.id && (
                      <div className="w-2.5 h-2.5 rounded-full bg-[#554fce]"></div>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* SAVE BUTTON */}
        <div className="flex justify-end gap-4">
          <button
            onClick={onBack}
            className="px-8 py-3.5 rounded-xl border border-[#333333] text-[#9ca3af] font-bold text-sm hover:text-white transition-all"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className={`px-10 py-3.5 rounded-xl font-bold text-sm transition-all shadow-lg flex items-center gap-2 ${
              saved
                ? 'bg-green-600 text-white shadow-green-600/20'
                : 'bg-gradient-to-r from-[#195cc9] to-[#873cbd] text-white hover:from-[#554fce] hover:to-[#873cbd] shadow-[#554fce]/20'
            }`}
          >
            {saved ? (
              <>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Saved
              </>
            ) : (
              'Save Settings'
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default Settings;
