# KHOI VIDEO SAVE

Mobile-first video link helper built with React + Vite.

## Current frontend scope
- Accepts a shared URL from the page query string: `?url=<encoded-url>`.
- Recognizes common platform domains for clear status messaging.
- Plays direct MP4/MOV/M4V/WebM URLs where the browser can access them.
- Offers iOS Share Sheet file sharing when the source supports CORS and Safari supports sharing that video format.\n- Supports backend-provided quality variants and checks for oversized files before sharing (300 MB safety threshold).
- Designed for a future iPhone Shortcut that passes the shared URL to this website.

## Important limitations
- GitHub Pages is static hosting. It cannot resolve YouTube/TikTok page URLs into media streams by itself.
- A platform resolver requires a separately hosted backend and must only handle sources that the user is authorized to download. It must not bypass DRM, private access controls, or platform restrictions.
- The frontend expects an optional backend at `VITE_API_BASE_URL` with `POST /api/resolve`. It accepts `title`, `message`, and either `previewUrl` or `formats` (an array of `{ id, label, url, mimeType?, fileSize? }`). The quality picker only appears as a real choice when the backend returns multiple playable formats; the frontend never invents resolutions.
- Multiple quality choices require the resolver to return available formats and a download endpoint; the current frontend only exposes original quality until that API exists.
- Direct media playback may work while saving to Photos fails because the source does not permit cross-origin fetching (CORS).
- iOS does not allow a website to silently write into Photos. The user must choose “Save Video” in the iOS share sheet.
- The iPhone Shortcut is a separate user-installed automation. Pass the shared URL using the `?url=` query parameter; the page automatically checks that URL on arrival. Website changes deploy independently, while changes to the Shortcut itself require reinstalling/updating it. A user still needs to create/install the Shortcut in Apple's Shortcuts app.

## Run locally
```bash
npm install
npm run dev
npm run build
```

## GitHub Pages
The workflow deploys the static frontend. Configure a separately hosted API before expecting platform page links to resolve.
