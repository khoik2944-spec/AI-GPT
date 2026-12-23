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
- Browser recording through MediaRecorder with progress, cancellation, and best-effort source-audio capture where the browser exposes audio tracks.
- Separate low-resolution preview and full-resolution export canvases.
- Safari-aware video loading, seek timeouts, codec errors, and safe export cleanup.
- Responsive layout; source video is processed locally in the browser.

## GitHub Pages
The included workflow builds and deploys the app to GitHub Pages. Vite base path is configured for this repository name.

## Important limitations
- This is a browser application, not a native NLE. Performance depends on device, browser, video resolution and available memory.
- AI segmentation currently targets a single person/selfie-style foreground; it is not a general-purpose object segmentation model.
- AI model/WASM assets require an internet connection on first load.
- Export uses the browser's MediaRecorder and selects a supported MP4 or WebM MIME type; the actual format depends on the browser. It does not guarantee alpha-channel preservation, and it does not export ProRes.
- Export is real-time playback capture. Long/high-resolution videos can be slow and are limited by device memory, CPU, and browser codec support. Very large sources may be rejected to avoid exhausting memory.
- Source audio is included only when the browser exposes capturable audio tracks. iOS Safari may produce a silent export; the app reports this rather than promising audio preservation.
- AI segmentation uses a selfie/person model. It is not general-purpose object selection and may not isolate arbitrary objects reliably.
- No video file is uploaded by this app. Third-party model assets are fetched from the configured CDNs when AI is enabled.
- Mobile browser support for MediaRecorder, canvas capture, audio capture, and downloads varies; desktop browsers generally provide a more reliable export path.

## Privacy
Video files are selected locally and are not uploaded by this application. AI assets are downloaded from jsDelivr and Google Cloud Storage when requested.
