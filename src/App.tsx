import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
import { Upload, Play, Pause, Download, Scissors, UserRound, RefreshCw, AlertCircle, CheckCircle2, LoaderCircle, Film, X, Smartphone } from 'lucide-react';

type Mode = 'chroma' | 'ai' | 'hybrid';
const MAX_PREVIEW_EDGE = 840;
const MOBILE_PREVIEW_EDGE = 600;
const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const s = Math.floor(seconds);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement>(null);
  const segmenter = useRef<ImageSegmenter | null>(null);
  const raf = useRef<number>(0);
  const exportRaf = useRef<number>(0);
  const exportStream = useRef<MediaStream | null>(null);
  const exportCancelled = useRef(false);
  const exportLock = useRef(false);
  const urlRef = useRef('');
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const lastFrame = useRef(-1);
  const lastRenderAt = useRef(0);
  const lastAiTimestamp = useRef(0);
  const cachedMask = useRef<{ time: number; data: Float32Array; width: number; height: number } | null>(null);
  const autoKeyColor = useRef<{ r: number; g: number; b: number; kind: 'red' | 'green' | 'blue' } | null>(null);
  const seekRaf = useRef<number>(0);
  const pendingSeek = useRef(0);
  const lastSeekAt = useRef(0);

  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [mode, setMode] = useState<Mode>('chroma');
  const [bg, setBg] = useState('transparent');
  const [keyColor, setKeyColor] = useState('#00ff00');
  const [autoKey, setAutoKey] = useState(true);
  const [outlineEnabled, setOutlineEnabled] = useState(false);
  const [outlineColor, setOutlineColor] = useState('#00e5ff');
  const [outlineWidth, setOutlineWidth] = useState(2);
  const [busy, setBusy] = useState(false);
  const [aiReady, setAiReady] = useState(false);
  const [status, setStatus] = useState('Chọn video để bắt đầu');
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [videoReady, setVideoReady] = useState(false);

  const stopLoop = useCallback(() => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = 0;
  }, []);

  const renderFrame = useCallback((targetCanvas?: HTMLCanvasElement, fullResolution = false, maxEdge?: number) => {
    const video = videoRef.current;
    const canvas = targetCanvas || canvasRef.current;
    if (!video || !canvas || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    const frameTime = Math.round(video.currentTime * 1000);
    // Do not share a frame-deduplication gate between preview and export canvases.
    // Otherwise the preview can consume a timestamp and leave the export canvas blank.
    lastFrame.current = frameTime;
    const sourceW = video.videoWidth;
    const sourceH = video.videoHeight;
    if (!sourceW || !sourceH) return;

    // Keep mobile Safari responsive: process a capped preview resolution, not 4K source frames.
    const previewLimit = maxEdge || (typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches ? MOBILE_PREVIEW_EDGE : MAX_PREVIEW_EDGE);
    const scale = fullResolution ? 1 : Math.min(1, previewLimit / Math.max(sourceW, sourceH));
    const width = Math.max(1, Math.round(sourceW * scale));
    const height = Math.max(1, Math.round(sourceH * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);

    let frame: ImageData;
    try { frame = ctx.getImageData(0, 0, width, height); }
    catch { setError('Safari không thể xử lý khung hình này. Hãy thử video MP4 (H.264).'); return; }
    const pixels = frame.data;
    let mask: Float32Array | undefined;
    let maskW = 0;
    let maskH = 0;

    if ((mode === 'ai' || mode === 'hybrid') && segmenter.current) {
      const sourceTime = Math.round(video.currentTime * 1000);
      if (cachedMask.current?.time === sourceTime) {
        mask = cachedMask.current.data;
        maskW = cachedMask.current.width;
        maskH = cachedMask.current.height;
      } else {
        try {
          // MediaPipe VIDEO timestamps must move forward even after the user seeks backwards.
          const aiTimestamp = Math.max(performance.now(), lastAiTimestamp.current + 1);
          lastAiTimestamp.current = aiTimestamp;
          const result = segmenter.current.segmentForVideo(video, aiTimestamp);
          const confidenceMask = result.confidenceMasks?.[1] || result.confidenceMasks?.[0];
          if (confidenceMask) {
            mask = confidenceMask.getAsFloat32Array().slice();
            maskW = confidenceMask.width;
            maskH = confidenceMask.height;
            cachedMask.current = { time: sourceTime, data: mask, width: maskW, height: maskH };
          }
          result.close();
        } catch {
          // Keep chroma key as a safe fallback for this frame.
        }
      }
    }

    // Re-sample the four corners on every processed frame so lighting changes
    // and slight screen gradients are followed instead of locking to frame one.
    let gr = 0, gg = 0, gb = 0, gn = 0;
    let br = 0, bgc = 0, bb = 0, bn = 0;
    const patch = Math.max(4, Math.min(18, Math.floor(Math.min(width, height) * 0.035)));
    const corners = [[0, 0], [width - patch, 0], [0, height - patch], [width - patch, height - patch]];
    for (const [ox, oy] of corners) {
      for (let sy = 0; sy < patch; sy += 2) for (let sx = 0; sx < patch; sx += 2) {
        const p = ((oy + sy) * width + ox + sx) * 4;
        const r = pixels[p], g = pixels[p + 1], b = pixels[p + 2];
        if (g > 65 && g > r * 1.16 && g > b * 1.12) { gr += r; gg += g; gb += b; gn++; }
        if (b > 65 && b > r * 1.12 && b > g * 1.12) { br += r; bgc += g; bb += b; bn++; }
      }
    }
    const detected = gn >= 8 || bn >= 8
      ? (gn >= bn
        ? { r: gr / gn, g: gg / gn, b: gb / gn, kind: 'green' as const }
        : { r: br / bn, g: bgc / bn, b: bb / bn, kind: 'blue' as const })
      : null;
    if (detected) {
      const previous = autoKeyColor.current;
      autoKeyColor.current = previous?.kind === detected.kind
        ? { r: previous.r * 0.78 + detected.r * 0.22, g: previous.g * 0.78 + detected.g * 0.22, b: previous.b * 0.78 + detected.b * 0.22, kind: detected.kind }
        : detected;
    } else if (!autoKeyColor.current) {
      autoKeyColor.current = { r: 0, g: 255, b: 0, kind: 'green' };
    }
    const autoKeyValue = autoKeyColor.current;
    const manualRgb = keyColor.match(/[0-9a-f]{2}/gi)?.map(v => parseInt(v, 16)) || [0, 255, 0];
    const key = autoKey
      ? (autoKeyValue || { r: 0, g: 255, b: 0, kind: 'green' as const })
      : { r: manualRgb[0] ?? 0, g: manualRgb[1] ?? 255, b: manualRgb[2] ?? 0,
          kind: (manualRgb[0] >= manualRgb[1] && manualRgb[0] >= manualRgb[2] ? 'red' : manualRgb[1] >= manualRgb[2] ? 'green' : 'blue') as 'red' | 'green' | 'blue' };
    const kr = key.r, kg = key.g, kb = key.b;
    // Slightly softer transition reduces jagged edges without expanding the
    // fully-transparent key region too aggressively.
    const threshold = 72;
    const feather = 52;
    const aiLow = 0.34;
    const aiHigh = 0.72;
    const thresholdSq = threshold * threshold;
    const outerSq = (threshold + feather) * (threshold + feather);
    const alphaMap = new Uint8Array(width * height);
    for (let y = 0, i = 0; y < height; y++) {
      const my = mask && maskH ? Math.min(maskH - 1, Math.floor(y * maskH / height)) : 0;
      for (let x = 0; x < width; x++, i++) {
        const p = i * 4;
        const r = pixels[p], g = pixels[p + 1], b = pixels[p + 2];
        const dr = r - kr, dg = g - kg, db = b - kb;
        const distance = dr * dr + dg * dg + db * db;
        const t = Math.max(0, Math.min(1, (distance - thresholdSq) / (outerSq - thresholdSq)));
        let alpha = t * t * (3 - 2 * t);

        if (mask && (mode === 'ai' || mode === 'hybrid')) {
          const mx = Math.min(maskW - 1, Math.floor(x * maskW / width));
          const confidence = Math.max(0, Math.min(1, mask[my * maskW + mx]));
          const normalized = Math.max(0, Math.min(1, (confidence - aiLow) / (aiHigh - aiLow)));
          const person = normalized * normalized * (3 - 2 * normalized);
          alpha = mode === 'ai' ? person : alpha * person;
        }

        // Decontaminate only semi-transparent edge pixels. The old pass also
        // altered opaque foreground pixels, shifting legitimate green clothing.
        if (alpha > 0.06 && alpha < 0.985) {
          const invAlpha = 1 / Math.max(alpha, 0.28);
          const mix = Math.min(0.9, (0.985 - alpha) * 1.18);
          const rr = Math.max(0, Math.min(255, (r - kr * (1 - alpha)) * invAlpha));
          const rg = Math.max(0, Math.min(255, (g - kg * (1 - alpha)) * invAlpha));
          const rb = Math.max(0, Math.min(255, (b - kb * (1 - alpha)) * invAlpha));
          pixels[p] = Math.round(r * (1 - mix) + rr * mix);
          pixels[p + 1] = Math.round(g * (1 - mix) + rg * mix);
          pixels[p + 2] = Math.round(b * (1 - mix) + rb * mix);

          // Edge-only spill suppression: never desaturate solid foreground.
          const spillStrength = Math.max(0, Math.min(1, (0.985 - alpha) * 1.35));
          if (key.kind === 'green') {
            const excess = Math.max(0, pixels[p + 1] - Math.max(pixels[p], pixels[p + 2]));
            pixels[p + 1] = Math.max(0, pixels[p + 1] - excess * spillStrength);
          } else if (key.kind === 'blue') {
            const excess = Math.max(0, pixels[p + 2] - Math.max(pixels[p], pixels[p + 1]));
            pixels[p + 2] = Math.max(0, pixels[p + 2] - excess * spillStrength);
          } else {
            const excess = Math.max(0, pixels[p] - Math.max(pixels[p + 1], pixels[p + 2]));
            pixels[p] = Math.max(0, pixels[p] - excess * spillStrength);
          }
        }
        pixels[p + 3] = Math.round(pixels[p + 3] * alpha);
        alphaMap[i] = pixels[p + 3];
      }
    }

    // Optional decorative outline is a separate pass and never participates in
    // keying or spill removal. Draw only outside the detected subject edge.
    if (outlineEnabled) {
      const rgb = outlineColor.match(/[0-9a-f]{2}/gi)?.map(v => parseInt(v, 16)) || [0, 229, 255];
      const radius = Math.max(1, Math.min(4, outlineWidth));
      const edgePixels: number[] = [];
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (alphaMap[i] > 24) continue;
        let nearSubject = false;
        for (let oy = -radius; oy <= radius && !nearSubject; oy++) {
          for (let ox = -radius; ox <= radius; ox++) {
            if (ox * ox + oy * oy > radius * radius) continue;
            const nx = x + ox, ny = y + oy;
            if (nx >= 0 && nx < width && ny >= 0 && ny < height && alphaMap[ny * width + nx] > 150) {
              nearSubject = true; break;
            }
          }
        }
        if (nearSubject) edgePixels.push(i * 4);
      }
      for (const p of edgePixels) {
        pixels[p] = rgb[0]; pixels[p + 1] = rgb[1]; pixels[p + 2] = rgb[2]; pixels[p + 3] = 235;
      }
    }
    ctx.putImageData(frame, 0, 0);
    if (bg !== 'transparent') {
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'source-over';
    }
  }, [mode, bg, keyColor, autoKey, outlineEnabled, outlineColor, outlineWidth]);

  const drawOnce = useCallback(() => {
    // Redraw settings without interrupting the playback loop.
    lastFrame.current = -1;
    renderFrame(canvasRef.current || undefined, false);
  }, [renderFrame]);

  const startLoop = useCallback((targetCanvas?: HTMLCanvasElement, fullResolution = false, maxEdge?: number) => {
    stopLoop();
    const tick = (now: number) => {
      const mobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches;
      const isExportCanvas = targetCanvas === exportCanvasRef.current;
      const targetFps = isExportCanvas && mobile ? 15 : mobile && !fullResolution ? 20 : 24;
      if (now - lastRenderAt.current >= 1000 / targetFps) {
        lastRenderAt.current = now;
        renderFrame(targetCanvas || canvasRef.current || undefined, fullResolution, maxEdge);
      }
      const video = videoRef.current;
      if (video && !video.paused && !video.ended) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [renderFrame, stopLoop]);

  useEffect(() => {
    if (videoReady) drawOnce();
  }, [videoReady, drawOnce]);

  useEffect(() => {
    drawOnce();
  }, [mode, bg, drawOnce]);

  useEffect(() => () => {
    stopLoop();
    if (seekRaf.current) cancelAnimationFrame(seekRaf.current);
    segmenter.current?.close();
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, [stopLoop]);

  // Explicitly initialise each selected file. Safari can leave a newly assigned
  // object URL in HAVE_NOTHING unless load() is called after the element mounts.
  useEffect(() => {
    if (!url) return;
    const video = videoRef.current;
    if (!video) return;
    let timeoutId: number | undefined;
    let settled = false;

    const markReady = () => {
      if (settled || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) return;
      settled = true;
      if (timeoutId) window.clearTimeout(timeoutId);
      setVideoReady(true);
      setDuration(Number.isFinite(video.duration) ? video.duration : 0);
      setStatus('Video đã sẵn sàng');
      setError('');
      lastFrame.current = -1;
    };
    const markFailed = () => {
      if (timeoutId) window.clearTimeout(timeoutId);
      // Let the existing onError handler provide the browser-specific message.
      if (video.error) onVideoError();
    };

    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.addEventListener('loadeddata', markReady);
    video.addEventListener('canplay', markReady);
    video.addEventListener('error', markFailed);
    timeoutId = window.setTimeout(() => {
      if (!settled && video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        const code = video.error?.code;
        setVideoReady(false);
        setStatus('Video chưa giải mã được');
        setError(code
          ? 'Safari không giải mã được video này. Hãy thử xuất lại thành MP4 H.264 (video + âm thanh AAC).'
          : 'Safari chưa đọc được dữ liệu video. Hãy thử chọn lại tệp hoặc dùng MP4 H.264.');
      }
    }, 20000);

    // Calling load() after src is present makes Safari restart resource selection.
    video.load();
    markReady();

    return () => {
      if (timeoutId) window.clearTimeout(timeoutId);
      video.removeEventListener('loadeddata', markReady);
      video.removeEventListener('canplay', markReady);
      video.removeEventListener('error', markFailed);
    };
  }, [url]);

  async function loadAI() {
    if (segmenter.current || busy) return;
    setBusy(true); setStatus('Đang tải mô hình AI…'); setError('');
    try {
      const vision = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
      const options = {
        baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite' },
        runningMode: 'VIDEO' as const,
        outputCategoryMask: false,
        outputConfidenceMasks: true
      };
      try {
        segmenter.current = await ImageSegmenter.createFromOptions(vision, { ...options, baseOptions: { ...options.baseOptions, delegate: 'GPU' } });
      } catch {
        segmenter.current = await ImageSegmenter.createFromOptions(vision, options);
      }
      cachedMask.current = null;
      lastAiTimestamp.current = 0;
      setAiReady(true); setStatus('AI đã sẵn sàng · mặt nạ độ tin cậy');
      drawOnce();
    } catch {
      setMode('chroma');
      setError('Không tải được mô hình AI. Đã chuyển về Chroma Key để bạn vẫn tiếp tục chỉnh phông. Kiểm tra kết nối mạng rồi thử lại AI.');
      setStatus('AI chưa khả dụng');
    } finally { setBusy(false); }
  }

  function choose(f?: File) {
    if (!f) return;
    if (recorder.current?.state === 'recording' || exporting) cancelExport();
    videoRef.current?.pause();
    stopLoop();
    if (seekRaf.current) cancelAnimationFrame(seekRaf.current);
    seekRaf.current = 0;
    const extension = f.name.split('.').pop()?.toLowerCase() || '';
    const knownVideoExtension = ['mp4', 'mov', 'm4v', 'webm'].includes(extension);
    if (f.type && !f.type.startsWith('video/') && !knownVideoExtension) {
      setError('Tệp này không phải định dạng video được hỗ trợ. Hãy chọn MP4, MOV hoặc WebM.'); return;
    }
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    stopLoop();
    const nextUrl = URL.createObjectURL(f);
    urlRef.current = nextUrl;
    setFile(f); setUrl(nextUrl); setVideoReady(false); setPlaying(false);
    setDuration(0); setCurrentTime(0); setProgress(0); setError('');
    setStatus('Đang nạp video…');
    lastFrame.current = -1;
    cachedMask.current = null;
    autoKeyColor.current = null;
  }

  async function playVideo() {
    const video = videoRef.current;
    if (!video || !videoReady) { setError('Video chưa tải xong. Chờ một chút rồi thử lại.'); return; }
    try { await video.play(); setError(''); }
    catch {
      setError('Safari chưa phát được video. Hãy chạm nút phát lần nữa hoặc thử video MP4 H.264.');
    }
  }

  function pauseVideo() {
    videoRef.current?.pause();
    stopLoop();
  }

  function seek(value: number) {
    const video = videoRef.current;
    if (!video || !videoReady) return;
    pendingSeek.current = value;
    setCurrentTime(value);
    if (seekRaf.current) return;
    const applySeek = (now: number) => {
      if (now - lastSeekAt.current < 90) {
        seekRaf.current = requestAnimationFrame(applySeek);
        return;
      }
      const latest = videoRef.current;
      if (latest && videoReady) latest.currentTime = pendingSeek.current;
      lastSeekAt.current = now;
      seekRaf.current = 0;
    };
    seekRaf.current = requestAnimationFrame(applySeek);
  }

  async function exportVideo() {
    const video = videoRef.current;
    const canvas = exportCanvasRef.current;
    if (!video || !canvas || !file || !videoReady || exporting || exportLock.current) return;
    exportLock.current = true;
    if (video.videoWidth * video.videoHeight > 16000000) {
      setError('Video có độ phân giải quá lớn để xử lý trên trình duyệt. Hãy giảm độ phân giải nguồn rồi thử lại.');
      exportLock.current = false;
      return;
    }

    if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      setError('Safari trên thiết bị này chưa hỗ trợ xuất video bằng trình duyệt. Bạn vẫn có thể xem trước và chỉnh phông.');
      exportLock.current = false;
      return;
    }

    let mimeType = '';
    try {
      const candidates = [
        'video/mp4;codecs=avc1.42E01E',
        'video/mp4',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm'
      ];
      mimeType = candidates.find(type => MediaRecorder.isTypeSupported(type)) || '';
    } catch {
      mimeType = '';
    }
    if (!mimeType) {
      setError('Trình duyệt không có định dạng ghi video được hỗ trợ. Hãy thử Safari mới hơn hoặc dùng máy tính.');
      exportLock.current = false;
      return;
    }

    exportCancelled.current = false;
    setExporting(true);
    setProgress(0);
    setError('');
    setStatus('Đang chuẩn bị xuất video…');
    chunks.current = [];
    video.pause();
    stopLoop();
    if (exportRaf.current) cancelAnimationFrame(exportRaf.current);
    lastFrame.current = -1;

    let stream: MediaStream | null = null;
    let mediaRecorder: MediaRecorder | null = null;
    let finished = false;

    const stopTracks = () => {
      stream?.getTracks().forEach(track => track.stop());
      exportStream.current = null;
    };

    try {
      // Seek listener is installed before changing currentTime to avoid missing
      // Safari's fast seeked event.
      if (video.currentTime > 0.05) {
        await new Promise<void>((resolve, reject) => {
          const cleanup = () => {
            video.removeEventListener('seeked', onSeeked);
            video.removeEventListener('error', onError);
            window.clearTimeout(timer);
          };
          const onSeeked = () => { cleanup(); resolve(); };
          const onError = () => { cleanup(); reject(new Error('Video seek failed')); };
          const timer = window.setTimeout(() => { cleanup(); reject(new Error('Seek timeout')); }, 12000);
          video.addEventListener('seeked', onSeeked, { once: true });
          video.addEventListener('error', onError, { once: true });
          video.currentTime = 0;
        });
      } else {
        video.currentTime = 0;
      }

      await new Promise<void>((resolve, reject) => {
        if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) { resolve(); return; }
        const timer = window.setTimeout(() => { cleanup(); reject(new Error('Frame timeout')); }, 10000);
        const onReady = () => { cleanup(); resolve(); };
        const onError = () => { cleanup(); reject(new Error('Decode error')); };
        const cleanup = () => {
          window.clearTimeout(timer);
          video.removeEventListener('loadeddata', onReady);
          video.removeEventListener('seeked', onReady);
          video.removeEventListener('error', onError);
        };
        video.addEventListener('loadeddata', onReady, { once: true });
        video.addEventListener('seeked', onReady, { once: true });
        video.addEventListener('error', onError, { once: true });
      });

      if (exportCancelled.current) throw new Error('Export cancelled');
      lastFrame.current = -1;
      const isMobileExport = window.matchMedia('(max-width: 700px)').matches;
      const exportMaxEdge = isMobileExport ? 1440 : 1920;
      renderFrame(canvas, false, exportMaxEdge);
      stream = canvas.captureStream(24);
      exportStream.current = stream;

      // Include source audio only on browsers that expose a capturable media stream.
      // Safari often does not; in that case export remains video-only rather than failing.
      const captureVideo = video as HTMLVideoElement & {
        captureStream?: () => MediaStream;
        mozCaptureStream?: () => MediaStream;
      };
      let audioIncluded = false;
      try {
        const sourceStream = captureVideo.captureStream?.() || captureVideo.mozCaptureStream?.();
        const audioTracks = sourceStream?.getAudioTracks() || [];
        audioTracks.forEach(track => stream?.addTrack(track));
        audioIncluded = audioTracks.length > 0;
      } catch {
        audioIncluded = false;
      }

      if (exportCancelled.current) throw new Error('Export cancelled');
      mediaRecorder = new MediaRecorder(stream, { mimeType });
      recorder.current = mediaRecorder;
      mediaRecorder.ondataavailable = event => {
        if (event.data && event.data.size > 0) chunks.current.push(event.data);
      };
      mediaRecorder.onerror = () => {
        exportCancelled.current = true;
        setError('Bộ mã hóa gặp lỗi trong khi xuất. Hãy thử video ngắn hơn hoặc giảm độ phân giải nguồn.');
        try { if (mediaRecorder?.state === 'recording') mediaRecorder.stop(); } catch {}
      };
      mediaRecorder.onstop = () => {
        if (finished) return;
        finished = true;
        if (exportRaf.current) cancelAnimationFrame(exportRaf.current);
        stopLoop();
        stopTracks();

        const blob = new Blob(chunks.current, { type: mimeType });
        chunks.current = [];
        if (!exportCancelled.current && blob.size > 0) {
          const outputUrl = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          const extension = mimeType.includes('mp4') ? 'mp4' : 'webm';
          anchor.href = outputUrl;
          anchor.download = `${file.name.replace(/\.[^.]+$/, '') || 'chroma-export'}.${extension}`;
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          window.setTimeout(() => URL.revokeObjectURL(outputUrl), 60000);
          setProgress(100);
          setStatus(audioIncluded ? 'Đã xuất video và âm thanh' : 'Đã xuất video (không có âm thanh)');
          if (!audioIncluded) setError('Video đã xuất nhưng trình duyệt không cho phép lấy âm thanh gốc. Đây là giới hạn của Safari, không phải lỗi tệp.');
        } else if (!exportCancelled.current) {
          setError('Tệp xuất rỗng. Hãy thử lại với video ngắn hơn hoặc định dạng MP4 H.264.');
          setStatus('Xuất video thất bại');
        } else {
          setStatus('Đã hủy xuất video');
        }
        setExporting(false);
        exportLock.current = false;
        recorder.current = null;
      };

      mediaRecorder.start(500);
      await video.play();
      if (exportCancelled.current) {
        try { if (mediaRecorder.state === 'recording') mediaRecorder.stop(); } catch {}
        return;
      }
      setStatus('Đang xử lý và ghi video…');

      const updateProgress = () => {
        if (exportCancelled.current || mediaRecorder?.state !== 'recording') return;
        const total = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : duration;
        setProgress(total > 0 ? Math.min(99, Math.round((video.currentTime / total) * 100)) : 0);
        if (video.ended || (total > 0 && video.currentTime >= total - 0.04)) {
          try { mediaRecorder?.stop(); } catch {}
          return;
        }
        exportRaf.current = requestAnimationFrame(updateProgress);
      };
      startLoop(canvas, false, exportMaxEdge);
      exportRaf.current = requestAnimationFrame(updateProgress);
    } catch {
      const wasCancelled = exportCancelled.current;
      exportCancelled.current = true;
      if (mediaRecorder?.state === 'recording') {
        try { mediaRecorder.stop(); } catch { stopTracks(); setExporting(false); }
      } else {
        stopTracks();
        setExporting(false);
        exportLock.current = false;
      }
      stopLoop();
      if (wasCancelled) {
        setStatus('Đã hủy xuất video');
      } else {
        setStatus('Không thể bắt đầu xuất video');
        setError('Không thể giải mã hoặc tua video để xuất. Hãy thử chọn lại tệp MP4 H.264 và đợi video tải xong.');
      }
    }
  }

  function cancelExport() {
    exportCancelled.current = true;
    if (exportRaf.current) cancelAnimationFrame(exportRaf.current);
    stopLoop();
    if (recorder.current?.state === 'recording') {
      try { recorder.current.stop(); } catch { setExporting(false); }
    } else {
      exportStream.current?.getTracks().forEach(track => track.stop());
      exportStream.current = null;
      setExporting(false);
      exportLock.current = false;
      setStatus('Đã hủy xuất video');
    }
  }

  const onVideoError = () => {
    const code = videoRef.current?.error?.code;
    const reason = code === 4
      ? 'Định dạng hoặc codec video không được Safari hỗ trợ. Hãy chuyển video sang MP4 H.264.'
      : 'Safari không đọc được tệp video này. Hãy chọn lại hoặc thử MP4 H.264.';
    setVideoReady(false); setPlaying(false); stopLoop(); setError(reason); setStatus('Không thể giải mã video');
  };

  return <main className="app">
    <header className="top">
      <div className="brand"><div className="brandmark"><Scissors size={21}/></div><div><b>CHROMA <span>AI STUDIO</span></b><small>VIDEO BACKGROUND LAB</small></div></div>
      <div className="topright"><span className="local"><i/> XỬ LÝ TRÊN THIẾT BỊ</span><a href="https://github.com/khoik2944-spec/AI-GPT" target="_blank" rel="noreferrer">GitHub ↗</a></div>
    </header>

    <section className="intro"><div><div className="eyebrow">CREATIVE TOOLS / 01</div><h1>Remove the background.<br/><em>Keep the magic.</em></h1><p>Tách nền video bằng Chroma Key hoặc AI segmentation ngay trong trình duyệt. Video được xử lý trực tiếp trên thiết bị của bạn.</p></div><div className="intro-icon"><Film size={68} strokeWidth={1}/></div></section>

    <section className="workspace">
      <div className="preview-col">
        <div className="section-head"><div><span className="num">01</span><b>CANVAS PREVIEW</b></div><span className="live"><i/> {videoReady ? 'READY' : 'WAITING'}</span></div>
        <div className="preview checker">
          <canvas ref={canvasRef} aria-label="Video preview with background removal"/><canvas ref={exportCanvasRef} className="export-canvas" aria-hidden="true"/>
          {!file && <div className="empty"><div className="upload-icon"><Upload size={28}/></div><b>Chọn video để bắt đầu</b><span>MP4 (H.264), MOV hoặc WebM · Tối ưu cho Safari</span><label className="primary-btn">CHỌN VIDEO<input type="file" accept="video/*,.mp4,.mov,.m4v,.webm" onChange={e => { choose(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }}/></label></div>}
          {file && !videoReady && <div className="loading-preview"><LoaderCircle className="spin" size={25}/><b>Đang tải video…</b><small>Nếu video không tương thích, thông báo sẽ hiện bên dưới.</small></div>}
          <video key={url} ref={videoRef} src={url || undefined} className="source-video" playsInline muted preload="auto"
            onLoadedMetadata={e => { const v = e.currentTarget; setDuration(Number.isFinite(v.duration) ? v.duration : 0); }}
            onLoadedData={() => { setVideoReady(true); setStatus('Video đã sẵn sàng'); setError(''); drawOnce(); }}
            onCanPlay={() => { setVideoReady(true); setStatus('Video đã sẵn sàng'); drawOnce(); }}
            onTimeUpdate={e => setCurrentTime(e.currentTarget.currentTime)}
            onPlay={() => { setPlaying(true); startLoop(); }}
            onPause={() => { setPlaying(false); stopLoop(); drawOnce(); }}
            onSeeked={() => { setCurrentTime(videoRef.current?.currentTime || 0); drawOnce(); }}
            onEnded={() => { setPlaying(false); stopLoop(); drawOnce(); }}
            onError={onVideoError}/>
        </div>
        <div className="transport">
          <button className="play" onClick={() => playing ? pauseVideo() : playVideo()} disabled={!videoReady}>{playing ? <Pause size={17}/> : <Play size={17} fill="currentColor"/>}</button>
          <span className="time">{formatTime(currentTime)} / {formatTime(duration)}</span>
          <input aria-label="Tua video" type="range" min="0" max={duration || 0} step="0.1" value={Math.min(currentTime, duration || 0)} disabled={!videoReady || !duration} onPointerDown={() => { if (playing) pauseVideo(); }} onChange={e => seek(Number(e.target.value))}/>
          <label className="icon-btn replace-btn" title="Chọn video khác"><RefreshCw size={16}/><input type="file" accept="video/*,.mp4,.mov,.m4v,.webm" onChange={e => choose(e.target.files?.[0])}/></label>
        </div>
        <div className="fileline"><span><Film size={15}/>{file ? file.name : 'Chưa có video'}</span><span>{file ? (file.size / 1024 / 1024).toFixed(1) + ' MB' : '—'}</span></div>
        <div className="mobile-tip"><Smartphone size={14}/> iPhone: nên dùng video MP4 H.264, dung lượng vừa phải để xem trước mượt hơn.</div>
      </div>

      <aside className="controls">
        <div className="section-head"><div><span className="num">02</span><b>BACKGROUND ENGINE</b></div><span className="auto-label">AUTO</span></div>
        <div className="mode-tabs"><button className={mode === 'chroma' ? 'active' : ''} onClick={() => setMode('chroma')}>CHROMA KEY</button><button className={mode === 'ai' ? 'active' : ''} onClick={() => { setMode('ai'); if (!aiReady) loadAI(); }}>AI CUTOUT</button><button className={mode === 'hybrid' ? 'active' : ''} onClick={() => { setMode('hybrid'); if (!aiReady) loadAI(); }}>HYBRID</button></div>
        <div className="ai-status"><span className="ai-icon"><UserRound size={17}/></span><div><b>AI PERSON SEGMENTATION</b><small>{aiReady ? 'Model ready · chỉ nhận diện người' : 'Tách người bằng AI · cần Internet, không phải nhận diện mọi vật thể'}</small></div><button onClick={loadAI} disabled={busy || aiReady}>{busy ? <LoaderCircle className="spin" size={16}/> : aiReady ? <CheckCircle2 size={17}/> : <Download size={16}/>}</button></div>
        <div className="auto-engine">
          <span className="auto-pulse"></span>
          <div><b>EDGE DECONTAMINATION</b><small>Khử ám màu chỉ ở vùng viền bán trong suốt; giữ nguyên màu gốc ở phần vật thể đặc.</small></div>
          <strong>EDGE</strong>
        </div>
        <div className="control-group">
          <div className="group-title">KEY COLOR / MÀU CẦN XÓA <span>03</span></div>
          <div className="color-row">
            <input aria-label="Chọn màu phông cần xóa" type="color" value={keyColor} onChange={e => { setKeyColor(e.target.value); setAutoKey(false); }}/>
            <div><b>{autoKey ? 'Tự nhận diện màu phông' : 'Màu xóa tùy chỉnh'}</b><small>Chọn xanh lá, xanh dương hoặc màu phông bất kỳ.</small></div>
            <button className="preset" onClick={() => setAutoKey(v => !v)}>{autoKey ? 'AUTO' : 'MANUAL'}</button>
          </div>
        </div>
        <div className="control-group">
          <div className="group-title">OUTLINE / VIỀN TRANG TRÍ <span>04</span></div>
          <div className="color-row">
            <input aria-label="Màu viền vật thể" type="color" value={outlineColor} onChange={e => setOutlineColor(e.target.value)} />
            <div><b>Tô viền vật thể</b><small>Hiệu ứng độc lập, không dùng để che viền xanh.</small></div>
            <button className="preset" onClick={() => setOutlineEnabled(v => !v)}>{outlineEnabled ? 'ON' : 'OFF'}</button>
          </div>
          {outlineEnabled && <div className="slider"><div><b>Độ dày viền</b><strong>{outlineWidth}px</strong></div><input type="range" min="1" max="4" step="1" value={outlineWidth} onChange={e => setOutlineWidth(Number(e.target.value))}/></div>}
        </div>
        <div className="control-group"><div className="group-title">OUTPUT BACKGROUND <span>03</span></div><div className="bg-options"><button className={bg === 'transparent' ? 'selected' : ''} onClick={() => setBg('transparent')}><span className="checker-mini"/>Transparent</button><button className={bg === '#111827' ? 'selected' : ''} onClick={() => setBg('#111827')}><span style={{background:'#111827'}}/>Dark</button><button className={bg === '#ffffff' ? 'selected' : ''} onClick={() => setBg('#ffffff')}><span style={{background:'#fff'}}/>White</button></div></div>
        {error && <div className="error"><AlertCircle size={16}/>{error}<button onClick={() => setError('')} aria-label="Đóng thông báo"><X size={13}/></button></div>}
        <div className="status">{busy ? <LoaderCircle className="spin" size={15}/> : <CheckCircle2 size={15}/>} {status}</div>
        <button className="export-btn" disabled={!videoReady || exporting} onClick={exportVideo}>{exporting ? <><LoaderCircle className="spin"/> ĐANG XUẤT {progress}%</> : <><Download size={18}/> EXPORT VIDEO <span>AUTO</span></>}</button>
        {exporting && <button className="cancel" onClick={cancelExport}>Hủy xuất</button>}
        <div className="disclaimer">Lưu ý: hỗ trợ xuất phụ thuộc phiên bản Safari. Xuất dùng độ phân giải gốc của video; xử lý video dài hoặc 4K có thể mất nhiều thời gian và phụ thuộc bộ nhớ iPhone. Bản Safari có thể không giữ âm thanh gốc.</div>
      </aside>
    </section>
    <footer><span>CHROMA AI STUDIO <b>·</b> BROWSER-BASED VIDEO TOOLKIT</span><span>BUILT FOR CREATORS <b>2026</b></span></footer>
  </main>;
}

