# Uniqy

**Professional AI-Powered Product Photo Variant Generator**

Uniqy is a desktop application that uses Google's Gemini AI to generate unique variants of your product photos. Perfect for e-commerce sellers who need multiple versions of their product images.

## Features

- 🎨 **AI-Powered Editing** - Automatically modify backgrounds, lighting, angles, and more
- 📦 **Bulk Processing** - Upload and process multiple images at once
- 🔄 **Comparison View** - Side-by-side comparison slider to see before/after changes
- 🎯 **Smart Detection** - Automatic product identification for optimized results
- 💾 **Batch Download** - Save all generated variants to a folder
- ⚡ **Regenerate** - Don't like a result? Regenerate individual images

## Installation

### Prerequisites
- Node.js (v18 or higher)
- A Google Gemini API key

### Setup

1. Clone the repository:
   ```bash
   git clone https://github.com/IKH-TIAR/Image-Gen.git
   cd Image-Gen
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Run the app in development mode:
   ```bash
   npm run electron:dev
   ```

### Getting Your API Key

1. Go to [Google AI Studio](https://aistudio.google.com/)
2. Create or sign in to your Google account
3. Generate an API key
4. Add the API key in the app's Settings page

## Usage

1. **Add your API key** - Go to Settings and enter your Gemini API key
2. **Upload images** - Drag & drop or click to upload product photos
3. **Select options** - Choose background, lighting, and camera adjustments
4. **Generate** - Click generate to create unique variants
5. **Compare & Download** - Review results and download your favorites

## Build

Build the desktop application:

```bash
# For Linux
npm run electron:build:linux

# For Windows
npm run electron:build:win
```

## Tech Stack

- **Frontend**: React, TypeScript, Tailwind CSS
- **Desktop**: Electron
- **AI**: Google Gemini API
- **Build**: Vite, Electron Builder

## License

© 2026 Solithar. All rights reserved.
