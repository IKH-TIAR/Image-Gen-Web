
export type ModificationCategory = 
  | 'background' 
  | 'lighting' 
  | 'camera';

export interface SubOption {
  id: string;
  label: string;
  instruction: string;
}

export interface ModificationRequest {
  originalImage: string; // base64
  selectedOptions: string[]; // IDs of selected sub-options
  customPrompt?: string;
  productType?: string;
}

export interface ModificationResult {
  variants: string[]; // 4 base64 images
  productInfo: string;
}

// Bulk upload types
export interface BulkImageItem {
  id: string;
  originalImage: string; // base64
  productContext: { name: string; description: string } | null;
  generatedVariant: string | null;
  status: 'detecting' | 'ready' | 'processing' | 'done' | 'error';
  error?: string;
}

// Settings & Model types
export interface AppSettings {
  apiKey: string;
  selectedModel: string;
}

export interface ImageModel {
  id: string;
  name: string;
  modelId: string;
  description: string;
  badge?: string;
}

export const IMAGE_MODELS: ImageModel[] = [
  {
    id: 'nano-banana',
    name: 'Nano Banana',
    modelId: 'gemini-2.5-flash-image',
    description: 'Fast and efficient image generation. Best for quick iterations and bulk variant creation.',
    badge: 'FAST',
  },
  {
    id: 'nano-banana-pro',
    name: 'Nano Banana Pro',
    modelId: 'gemini-3-pro-image-preview',
    description: 'Premium quality image generation. Superior detail preservation and more natural modifications.',
    badge: 'PRO',
  },
];

export const SETTINGS_STORAGE_KEY = 'uniqy_settings';

export const loadSettings = (): AppSettings => {
  try {
    const stored = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (stored) return JSON.parse(stored);
  } catch {}
  return { apiKey: '', selectedModel: 'nano-banana-pro' };
};

export const saveSettings = (settings: AppSettings): void => {
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
};

