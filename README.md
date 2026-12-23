# CHROMA AI STUDIO

Browser-based video background removal with a real-time chroma key pipeline and optional MediaPipe selfie segmentation.

## Run locally

```bash
npm install
npm run dev
npm run build
npm run preview
```

## Features
- Local video preview using Canvas.
- Chroma key with selectable green/blue/custom key color, similarity, edge softness and spill reduction.
- Optional MediaPipe ImageSegmenter selfie model (downloads model/WASM from public CDNs on first use).
- Hybrid mode combines AI person mask and chroma key.
- WebM recording through MediaRecorder with progress and cancellation.
- Responsive layout; source video is processed locally in the browser.

## GitHub Pages
The included workflow builds and deploys the app to GitHub Pages. Vite base path is configured for this repository name.

## Important limitations
- This is a browser application, not a native NLE. Performance depends on device, browser, video resolution and available memory.
- AI segmentation currently targets a single person/selfie-style foreground; it is not a general-purpose object segmentation model.
- AI model/WASM assets require an internet connection on first load.
- The current export uses MediaRecorder and outputs WebM. It does not guarantee alpha-channel preservation, and it does not export MP4/MOV/ProRes.
- Export is real-time playback capture; long/high-resolution videos can be slow and may be limited by browser memory and codec support.
- No server upload is performed by this app. Third-party model assets are fetched from the configured CDNs when AI is enabled.
- Mobile browser support for MediaRecorder, canvas capture and audio capture varies.

## Privacy
Video files are selected locally and are not uploaded by this application. AI assets are downloaded from jsDelivr and Google Cloud Storage when requested.
