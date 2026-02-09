
import { GoogleGenAI } from "@google/genai";
import { ModificationRequest, ModificationResult, IMAGE_MODELS, loadSettings } from "../types";

const getAI = (apiKey?: string) => {
  const key = apiKey || loadSettings().apiKey || process.env.API_KEY || '';
  if (!key) throw new Error('No API key configured. Please add your Gemini API key in Settings.');
  return new GoogleGenAI({ apiKey: key });
};

const getImageModel = (): string => {
  const settings = loadSettings();
  const model = IMAGE_MODELS.find(m => m.id === settings.selectedModel);
  return model?.modelId || IMAGE_MODELS[1].modelId; // default to pro
};

/**
 * Identifies the product in the image to provide context for editing.
 * Uses improved prompt and retry logic for better detection.
 */
export const identifyProduct = async (imageBase64: string, apiKey?: string): Promise<{ name: string; description: string }> => {
  const ai = getAI(apiKey);
  const match = imageBase64.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return { name: "Product", description: "Item in image" };
  const mimeType = match[1];
  const data = match[2];

  const prompt = `You are an expert product identification system. Analyze this image carefully and identify the MAIN product or item being showcased.

INSTRUCTIONS:
1. Look at the CENTER of the image - that's usually where the main product is.
2. Identify what TYPE of product it is (clothing, electronics, furniture, accessory, etc.)
3. Note key visual attributes: color, material, style, brand if visible.
4. If there are MULTIPLE items, focus on the PRIMARY/LARGEST one.
5. If the image shows a person wearing something, the CLOTHING/ACCESSORY is the product.

RESPOND WITH JSON ONLY:
{
  "name": "A short product name (2-5 words, e.g., 'Black Leather Jacket', 'Vintage Denim Jeans', 'Gold Hoop Earrings')",
  "description": "Brief physical description focusing on color, material, style, and any distinctive features"
}

IMPORTANT: Always provide a reasonable guess. Never say "unknown" or "cannot identify". Even if unclear, describe what you SEE in the image.`;

  // Try up to 2 times for better detection
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.0-flash',
        contents: {
          parts: [
            { inlineData: { data, mimeType } },
            { text: prompt }
          ]
        },
        config: {
          responseMimeType: "application/json",
        }
      });

      let result = JSON.parse(response.text || '{}');
      
      // Handle case where AI returns an array instead of object
      if (Array.isArray(result)) {
        result = result[0] || {};
      }
      
      // Validate that we got meaningful results
      if (result.name && result.name.length > 0 && 
          result.name.toLowerCase() !== 'unknown' && 
          result.name.toLowerCase() !== 'product') {
        return { name: result.name, description: result.description || 'Product item' };
      }
      
      // If first attempt returned generic result, try again
      if (attempt === 0) continue;
      
    } catch (e) {
      if (attempt === 1) {
        // Final fallback
        return { name: "Product Item", description: "Item shown in photograph" };
      }
    }
  }
  
  return { name: "Product Item", description: "Item shown in photograph" };
};

/**
 * Identifies a product with context hint from a previously detected product in the same batch.
 * This improves detection accuracy when processing similar items in bulk.
 */
export const identifyProductWithContext = async (
  imageBase64: string, 
  contextHint: { name: string; description: string },
  apiKey?: string
): Promise<{ name: string; description: string }> => {
  const ai = getAI(apiKey);
  const match = imageBase64.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return { name: contextHint.name, description: "Similar item" };
  const mimeType = match[1];
  const data = match[2];

  const prompt = `You are an expert product identification system. Analyze this image and identify the product.

CONTEXT: This image is part of a BATCH upload. A previous image in this batch was identified as:
- Product Type: ${contextHint.name}
- Description: ${contextHint.description}

This image is LIKELY a similar type of product (same category, similar style).

INSTRUCTIONS:
1. Identify the specific product in THIS image
2. Use the context hint to help - if the previous item was a "Black Leather Bag", this might also be a bag
3. But be SPECIFIC to what's actually in THIS image - don't just copy the previous name
4. Note this product's unique attributes: color, material, brand if visible, style

RESPOND WITH JSON ONLY:
{
  "name": "A short product name specific to THIS image (2-5 words)",
  "description": "Brief physical description of THIS specific item"
}`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: {
        parts: [
          { inlineData: { data, mimeType } },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
      }
    });

    let result = JSON.parse(response.text || '{}');
    
    // Handle case where AI returns an array instead of object
    if (Array.isArray(result)) {
      result = result[0] || {};
    }
    
    if (result.name && result.name.length > 0) {
      return { name: result.name, description: result.description || 'Product item' };
    }
    
    // Fallback to context hint category
    return { name: contextHint.name, description: "Similar item in batch" };
    
  } catch (e) {
    return { name: contextHint.name, description: "Similar item in batch" };
  }
};

/**
 * Analyzes the background/environment of the first image in a bulk batch.
 * Returns a detailed description of the current background.
 */
export const analyzeBackground = async (
  imageBase64: string,
  apiKey?: string
): Promise<string> => {
  const ai = getAI(apiKey);
  const match = imageBase64.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return 'neutral indoor background';
  const mimeType = match[1];
  const data = match[2];

  const prompt = `You are an expert at analyzing photographic environments and backgrounds.

Analyze the background/environment in this product photo. IGNORE the product itself and focus ONLY on:
1. The surface the product is on (floor type, table material, fabric, etc.)
2. The background behind the product (wall, stairs, outdoor scene, room setting, etc.)
3. The overall environment/setting (indoor/outdoor, room type, location type)
4. Colors, textures, materials, and patterns visible in the background
5. Any props or environmental elements (plants, furniture, decorations, etc.)

RESPOND WITH JSON ONLY:
{
  "surface": "Detailed description of the surface/floor (e.g., 'polished dark hardwood floor', 'white marble tile with grey veins', 'beige carpet')",
  "background": "Detailed description of the background (e.g., 'white painted brick wall', 'wooden staircase with white railing', 'blurred garden with green foliage')",
  "environment": "Overall setting description (e.g., 'modern minimalist living room', 'outdoor patio area', 'studio with neutral backdrop')",
  "colors": "Dominant background colors (e.g., 'warm browns, cream, white')",
  "materials": "Key materials visible (e.g., 'wood, concrete, fabric')",
  "style": "Overall aesthetic style (e.g., 'rustic', 'modern', 'industrial', 'bohemian', 'minimal')"
}`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: {
        parts: [
          { inlineData: { data, mimeType } },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: 'application/json',
      }
    });

    const result = JSON.parse(response.text || '{}');
    // Compose a comprehensive background description
    return JSON.stringify(result);
  } catch {
    return JSON.stringify({
      surface: 'neutral surface',
      background: 'simple background',
      environment: 'indoor setting',
      colors: 'neutral tones',
      materials: 'unknown',
      style: 'standard'
    });
  }
};

/**
 * Generates a "similar but different" background description based on the analyzed original.
 * The new background should match the context/category but look distinctly different.
 */
export const generateAlternativeBackground = async (
  originalBackgroundJson: string,
  apiKey?: string
): Promise<string> => {
  const ai = getAI(apiKey);

  const prompt = `You are a creative product photography director. Given the following background/environment analysis of a product photo, generate a NEW background description that is:

1. SIMILAR in type/category (if original has stairs → new stairs, if floor → different floor, if wall → different wall)
2. DIFFERENT in specific appearance (different material, color, texture, pattern, or style)
3. REALISTIC and achievable in a real photo setting
4. COHESIVE - it should look like a real place, not randomly assembled

ORIGINAL BACKGROUND ANALYSIS:
${originalBackgroundJson}

Generate a detailed alternative background that keeps the same CATEGORY of environment but changes the specific look. For example:
- If original has "wooden staircase with white railing" → generate "marble staircase with iron railings" or "carpeted staircase with glass railing"
- If original has "polished dark hardwood floor" → generate "light oak laminate floor" or "grey concrete floor"
- If original has "white brick wall" → generate "exposed red brick wall" or "textured concrete wall"

RESPOND WITH JSON ONLY:
{
  "surface": "New surface description (same type, different look)",
  "background": "New background description (same type, different look)",
  "environment": "New environment description (same type, different style)",
  "fullDescription": "A complete, vivid single-paragraph description of the ENTIRE new background scene that a photo editor AI can use to replace the background. Be specific about colors, materials, textures, and lighting."
}`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: { parts: [{ text: prompt }] },
      config: {
        responseMimeType: 'application/json',
      }
    });

    const result = JSON.parse(response.text || '{}');
    return result.fullDescription || 'A similar but visually distinct background environment with different materials and colors.';
  } catch {
    return 'A similar but visually distinct background environment with different materials, textures, and color tones from the original.';
  }
};

/**
 * Generates a bulk variant with a pre-determined alternative background.
 * Used when the "Smart Background Match" option is selected.
 */
const SMART_BG_SYSTEM_PROMPT = `
You are a background replacement tool for product photos taken with mobile phones.

Your task: Edit ONLY the background behind and around the product. The product itself must be left COMPLETELY UNTOUCHED.

THINK OF IT AS: You are cutting out the product from the photo, creating a new background, and placing the exact same cutout back in the exact same position. The product is a sticker — you never redraw it.

PRODUCT PRESERVATION (NON-NEGOTIABLE):
- The product MUST remain exactly identical to the input — same pixels, same colors, same shape, same size, same angle, same perspective, same position in the frame.
- Do NOT redraw, regenerate, reinterpret, enhance, sharpen, smooth, recolor, resize, reposition, rotate, or modify the product in ANY way.
- Do NOT change the camera angle or perspective of the product. If the product is shot from slightly above at a 30-degree angle, it stays at exactly that angle.
- Do NOT move the product to a different position in the frame. It stays in the exact same spot.
- Do NOT change the product's proportions, aspect ratio, or scale.
- Preserve every imperfection, wrinkle, fold, scratch, stain, and detail on the product.
- If a person is holding or wearing the product, the person and their pose must also remain unchanged.

BACKGROUND REPLACEMENT:
- Only modify the background area (walls, floors, surfaces, scenery behind and around the product).
- The new background must match the described setting naturally.
- Cast realistic shadows from the product onto the new surface.

AUTHENTICITY (CRITICAL):
- The final image must look like a real photo taken with a mobile phone camera, NOT like AI-generated art.
- Preserve the original photo's characteristics: camera noise/grain, natural depth of field, slight lens imperfections, realistic color temperature.
- Use natural, muted real-world colors for the background. No oversaturation, no HDR look, no unnaturally vivid tones.
- Real surfaces have imperfections — include subtle texture, minor marks, natural wear on the new background.
- The transition between product edges and new background must be seamless — no halos, no hard cutout edges.
- The overall mood, warmth/coolness, and lighting direction of the original photo should be preserved.
- It should look like the product was actually photographed in the new setting, not composited.
`;

export async function generateBulkVariantWithSmartBackground(
  imageBase64: string,
  optionInstructions: string,
  customPrompt: string,
  productContext: { name: string; description: string },
  alternativeBackground: string
): Promise<string> {
  const ai = getAI();
  const match = imageBase64.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw new Error("Invalid image");
  const [_, mimeType, data] = match;
  const imageModelId = getImageModel();

  const prompt = `
    You are editing a mobile phone photo of a product. ONLY replace the background. DO NOT touch the product at all.
    
    THE PRODUCT: ${productContext.name} — ${productContext.description}
    
    WHAT YOU MUST DO:
    1. Keep the ${productContext.name} EXACTLY as it is — same position in the frame, same camera angle, same perspective, same size, same colors, same every detail. Do not redraw or regenerate the product. Think of the product as a frozen layer that cannot be edited.
    2. Replace ONLY the background/environment around the product with this new setting:
       ${alternativeBackground}
    3. Make it look like the product was naturally photographed in this new environment.
    
    WHAT YOU MUST NOT DO:
    - Do NOT change the product's appearance in any way
    - Do NOT change the camera angle or perspective of the product
    - Do NOT move, resize, or rotate the product
    - Do NOT make the image look AI-generated, over-processed, or studio-perfect
    
    AUTHENTICITY:
    - The original photo was taken with a mobile phone. The output must also look like a mobile phone photo.
    - Keep natural camera characteristics: slight noise/grain, natural depth of field, realistic colors.
    - The new background should have real-world texture and minor imperfections (not digitally smooth).
    - Seamless edges between product and new background — no visible cutout lines or halos.
    ${optionInstructions ? `\n    ADDITIONAL BACKGROUND ADJUSTMENTS (background only): ${optionInstructions}` : ''}
    ${customPrompt ? `\n    USER NOTES: ${customPrompt}` : ''}
    
    BATCH CONSISTENCY: Use this EXACT same background for all images in the batch.
  `;

  const response = await ai.models.generateContent({
    model: imageModelId,
    contents: {
      parts: [
        { inlineData: { mimeType, data } },
        { text: prompt }
      ]
    },
    config: { systemInstruction: SMART_BG_SYSTEM_PROMPT }
  });

  const imgPart = response.candidates?.[0]?.content?.parts.find(p => p.inlineData);
  if (!imgPart?.inlineData) throw new Error('Smart background variant failed to generate.');
  return `data:${mimeType};base64,${imgPart.inlineData.data}`;
}

const SYSTEM_PROMPT = `
You are a Product Photo Editor specializing in natural, authentic-looking edits. Your task is to modify a product image to bypass digital fingerprint and duplicate detection systems while keeping it looking NATURAL and AUTHENTIC.

IMPORTANT: These are typically mobile phone photos, NOT professional studio shots. PRESERVE the natural, casual, real-world look.

GOALS:
1. Create a unique image that passes duplicate detection algorithms (different hash, pixel signature)
2. Make the environmental changes VISIBLE to the human eye so the user can see the difference
3. Keep the product itself unchanged so it's still recognizable as the same item being sold
4. PRESERVE AUTHENTICITY - the result should still look like a natural mobile photo, not an over-edited studio shot

ABSOLUTE CONSTRAINTS:
1. PRESERVE THE PRODUCT: The product being sold MUST remain exactly as it is - same colors, textures, logos, shape, branding. Treat product pixels as READ-ONLY. Do NOT repaint, inpaint, beautify, smooth, sharpen, upscale, recolor, resize, rotate, move, or alter any product pixel. If a requested change would touch the product, refuse it and keep the product identical.
2. KEEP IT NATURAL: Do NOT make it look like a professional studio photo. Keep the natural, authentic, real-world feel of mobile photography.
3. MAKE CHANGES VISIBLE: Apply modifications that are clearly visible but still look natural and unedited.
4. BYPASS DETECTION: Change enough pixels in background, lighting, and composition to create a unique digital signature.
5. NO OVER-EDITING: Avoid making it look artificial, over-processed, or "Instagram filtered". Keep it real and authentic.
6. PRESERVE ORIGINAL STYLE: If the original has natural lighting, shadows, or imperfections - keep that authentic feel.
7. EDIT SCOPE: All edits must be achievable by modifying only background, lighting, or camera framing. The product layer is frozen.

The result should look like the same product photographed moments later with slightly different positioning - natural, authentic, not studio-perfect.

FOR BATCH/BULK PROCESSING: When processing multiple images, apply the EXACT SAME background color/tone and the EXACT SAME lighting adjustments to every image. The background and lighting must be uniform and identical across all images in the batch - no variation whatsoever.
`;

async function generateSingleVariant(
  ai: ReturnType<typeof getAI>, 
  request: ModificationRequest, 
  variantIndex: number,
  allOptionsInstructions: string,
  productContext: { name: string; description: string }
): Promise<string> {
  const match = request.originalImage.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw new Error("Invalid image");
  const [_, mimeType, data] = match;

  const imageModelId = getImageModel();

  const prompt = `
    VARIANT #${variantIndex + 1}
    
    PRIMARY PRODUCT: ${productContext.name}
    PRODUCT ATTRIBUTES TO PRESERVE: ${productContext.description}
    
    REQUIRED STUDIO ADJUSTMENTS:
    ${allOptionsInstructions}
    
    USER DIRECTIVES:
    ${request.customPrompt || "Standard subtle optimization."}
    
    CRITICAL INSTRUCTIONS:
    - Product pixels are READ-ONLY. Do NOT repaint, inpaint, beautify, smooth, sharpen, recolor, resize, rotate, move, or alter any product pixel. Preserve logos, texture, wrinkles, and imperfections.
    - DO NOT change any physical characteristic of the product itself. If an instruction would touch the product, refuse it and keep the product identical.
    - Only apply the "REQUIRED STUDIO ADJUSTMENTS" to the background, lighting, and camera perspective. The product layer is frozen.
    - Focus on changing pixel data through background/lighting/framing adjustments to bypass duplicate detection while keeping the product untouched.
    - The output must look like the same product with only environment/lighting/framing changed. Avoid beautifying or redrawing the product.
  `;

  const response = await ai.models.generateContent({
    model: imageModelId,
    contents: {
      parts: [
        { inlineData: { mimeType, data } },
        { text: prompt }
      ]
    },
    config: { systemInstruction: SYSTEM_PROMPT }
  });

  const imgPart = response.candidates?.[0]?.content?.parts.find(p => p.inlineData);
  if (!imgPart?.inlineData) throw new Error(`Variant ${variantIndex + 1} failed to generate.`);
  return `data:${mimeType};base64,${imgPart.inlineData.data}`;
}

export async function modifyImage(
  request: ModificationRequest, 
  optionInstructions: string,
  productContext: { name: string; description: string }
): Promise<ModificationResult> {
  const ai = getAI();
  
  // Parallel execution for 4 distinct variations
  const variantPromises = Array.from({ length: 4 }).map((_, i) => 
    generateSingleVariant(ai, request, i, optionInstructions, productContext)
  );

  const variants = await Promise.all(variantPromises);
  
  return {
    variants,
    productInfo: productContext.name
  };
}

/**
 * Generates a single variant for one image (used in bulk mode).
 * The prompt emphasizes applying IDENTICAL modifications across all bulk images.
 */
export async function generateBulkVariant(
  imageBase64: string,
  optionInstructions: string,
  customPrompt: string,
  productContext: { name: string; description: string }
): Promise<string> {
  const ai = getAI();
  const match = imageBase64.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw new Error("Invalid image");
  const [_, mimeType, data] = match;
  const imageModelId = getImageModel();

  const prompt = `
    BULK BATCH PROCESSING - BYPASS DUPLICATE DETECTION WHILE KEEPING AUTHENTIC LOOK
    
    PRIMARY PRODUCT: ${productContext.name}
    PRODUCT ATTRIBUTES TO PRESERVE: ${productContext.description}
    
    MODIFICATIONS TO APPLY:
    ${optionInstructions}
    
    USER DIRECTIVES:
    ${customPrompt || "Apply the modifications naturally."}
    
    CRITICAL INSTRUCTIONS:
    1. KEEP IT AUTHENTIC: This is a mobile phone photo, NOT a studio shot. Keep the natural, real-world, casual look. Do NOT make it look over-edited or studio-perfect.
    2. BYPASS DUPLICATE DETECTION: Change enough pixels to create a unique digital fingerprint/hash while maintaining authenticity.
     3. MAKE CHANGES VISIBLE BUT NATURAL: The modifications should be noticeable but still look like a natural photo, not artificial.
     4. PRESERVE THE PRODUCT: The ${productContext.name} must stay exactly the same - same colors, shape, details, branding. Product pixels are READ-ONLY: no repainting, inpainting, smoothing, sharpening, recoloring, resizing, rotating, moving, or altering any product pixel. If any directive would affect the product, refuse it and leave the product unchanged.
     5. EDIT SCOPE: Only background, lighting, or framing may be adjusted. The product layer is frozen.
     6. PRESERVE ORIGINAL FEEL: If the original has natural lighting, slight imperfections, or casual composition - keep that authentic feel.
     7. ABSOLUTE BATCH CONSISTENCY - THIS IS CRITICAL:
       - Every image in this batch MUST receive the EXACT SAME background color/tone.
       - Every image MUST receive the EXACT SAME lighting warmth/coolness and intensity.
       - The background hue, saturation, and brightness must be IDENTICAL across all batch images.
       - The lighting color temperature and direction must be IDENTICAL across all batch images.
       - Do NOT vary the background or lighting style between images - apply ONE consistent look.
       - If the instruction says "warm lighting", apply the SAME warm tone to every image.
       - If the instruction says "off-white background", use the EXACT SAME shade of off-white for every image.
     8. NO OVER-PROCESSING: Avoid making it look like an Instagram filter or heavily edited. Keep it real.
     9. If asked to TILT - rotate naturally, like the phone was held at a slightly different angle (do not distort the product).
     10. If asked to change BACKGROUND - apply the EXACT SAME background color/texture to all images. No variation between images.
     11. If asked to change LIGHTING - apply the EXACT SAME lighting adjustment to all images. Same warmth, same intensity, same direction.
    
    The goal: Same product, different authentic-looking photo - enough to bypass duplicate detection while preserving the natural mobile photography feel. ALL images in the batch must look like they were shot in the SAME environment with the SAME lighting setup.
  `;

  const response = await ai.models.generateContent({
    model: imageModelId,
    contents: {
      parts: [
        { inlineData: { mimeType, data } },
        { text: prompt }
      ]
    },
    config: { systemInstruction: SYSTEM_PROMPT }
  });

  const imgPart = response.candidates?.[0]?.content?.parts.find(p => p.inlineData);
  if (!imgPart?.inlineData) throw new Error('Bulk variant failed to generate.');
  return `data:${mimeType};base64,${imgPart.inlineData.data}`;
}
