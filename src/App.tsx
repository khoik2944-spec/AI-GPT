import { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, Check, Clipboard, ExternalLink, Film, Link2, LoaderCircle, Share2, Smartphone, Youtube, Video, AlertCircle } from 'lucide-react';

const API_BASE = ((import.meta as any).env?.VITE_API_BASE_URL || '').replace(/\/$/, '');
const MEDIA_EXTENSIONS = /\.(mp4|mov|m4v|webm|m4a)(?:$|\?)/i;

function platformName(raw: string) {
  try {
    const host = new URL(raw).hostname.replace(/^www\./, '').toLowerCase();
    if (host.includes('youtube.com') || host === 'youtu.be') return 'YouTube';
    if (host.includes('tiktok.com')) return 'TikTok';
    if (host.includes('instagram.com')) return 'Instagram';
    if (host.includes('facebook.com') || host === 'fb.watch') return 'Facebook';
    if (host.includes('x.com') || host.includes('twitter.com')) return 'X';
    return 'Liên kết web';
  } catch { return 'Chưa xác định'; }
}

function isDirectMedia(raw: string) {
  try { return MEDIA_EXTENSIONS.test(new URL(raw).pathname); }
  catch { return false; }
}

export default function App() {
  const [link, setLink] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [fileName, setFileName] = useState('video');
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [platform, setPlatform] = useState('');
  const [quality, setQuality] = useState('original');
  const [copied, setCopied] = useState(false);

  const direct = useMemo(() => isDirectMedia(videoUrl), [videoUrl]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const incoming = params.get('url') || params.get('share') || '';
    if (incoming) {
      setLink(incoming);
      // A Shortcut can pass the shared URL as ?url=... .
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  async function resolveLink(value = link) {
    setError(''); setMessage(''); setVideoUrl('');
    const trimmed = value.trim();
    if (!trimmed) { setError('Hãy dán liên kết video trước.'); return; }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('scheme');
    } catch {
      setError('Liên kết không hợp lệ. Hãy sao chép URL đầy đủ bắt đầu bằng https://');
      return;
    }
    setPlatform(platformName(trimmed));
    setQuality('original');

    if (isDirectMedia(trimmed)) {
      setVideoUrl(trimmed);
      setFileName(decodeURIComponent(parsed.pathname.split('/').pop() || 'video').replace(/\.[^.]+$/, '') || 'video');
      setMessage('Đã nhận liên kết tệp video trực tiếp. Chất lượng gốc được giữ nguyên.');
      return;
    }

    if (!API_BASE) {
      setError('Liên kết này là trang xem, không phải tệp video trực tiếp. Máy chủ phân tích liên kết chưa được kết nối. Các link YouTube/TikTok cần backend riêng và chỉ xử lý nguồn được phép tải; GitHub Pages không thể tự lấy video từ mọi nền tảng.');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(API_BASE + '/api/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed })
      });
      if (!response.ok) throw new Error('Không phân tích được liên kết này.');
      const data = await response.json();
      if (!data.previewUrl) throw new Error(data.message || 'Nguồn này chưa có video xem trước hoặc không được hỗ trợ.');
      setVideoUrl(data.previewUrl);
      setFileName(data.title || 'video');
      setMessage(data.message || 'Đã tìm thấy nguồn video.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể phân tích liên kết.');
    } finally { setBusy(false); }
  }

  async function saveToPhotos() {
    if (!videoUrl) return;
    setSharing(true); setError(''); setMessage('');
    try {
      const response = await fetch(videoUrl);
      if (!response.ok) throw new Error('Không thể tải dữ liệu video từ nguồn này.');
      const blob = await response.blob();
      if (!blob.type.startsWith('video/')) throw new Error('Nguồn trả về không phải tệp video.');
      const ext = blob.type.includes('mp4') ? 'mp4' : blob.type.includes('quicktime') ? 'mov' : 'webm';
      const file = new File([blob], (fileName || 'video') + '.' + ext, { type: blob.type });
      if (!navigator.share || !navigator.canShare?.({ files: [file] })) {
        throw new Error('Safari chưa hỗ trợ chia sẻ tệp video này. Hãy mở link trực tiếp hoặc thử nguồn MP4.');
      }
      await navigator.share({ files: [file], title: fileName || 'Video' });
      setMessage('Đã mở bảng chia sẻ. Chọn “Lưu video” để lưu vào Ảnh.');
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        setMessage('Bạn đã đóng bảng chia sẻ.');
      } else {
        setError(e instanceof Error ? e.message : 'Không thể chia sẻ video. Nguồn có thể chặn truy cập từ trình duyệt (CORS).');
      }
    } finally { setSharing(false); }
  }

  async function copyShortcutUrl() {
    const target = window.location.origin + window.location.pathname + '?url=' + encodeURIComponent(link.trim());
    try { await navigator.clipboard.writeText(target); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch { setError('Không thể sao chép tự động.'); }
  }

  return <main className="save-app">
    <header className="save-header">
      <a className="save-brand" href="./"><span className="brand-icon"><Film size={21}/></span><span>KHOI <b>VIDEO SAVE</b><small>VIDEO LINK TOOLKIT</small></span></a>
      <span className="safe-pill"><span/> IOS READY</span>
    </header>

    <section className="save-hero">
      <div className="hero-kicker">SAVE VIDEO · SIMPLE · MOBILE FIRST</div>
      <h1>Video của bạn.<br/><em>Lưu thật dễ.</em></h1>
      <p>Dán liên kết video hoặc mở công cụ từ bảng Chia sẻ trên iPhone. Nếu nguồn cho phép truy cập, bạn có thể xem video và lưu qua bảng chia sẻ iOS.</p>
    </section>

    <section className="link-panel">
      <label htmlFor="video-link">LIÊN KẾT VIDEO</label>
      <div className="link-input-wrap"><Link2 size={19}/><input id="video-link" value={link} onChange={e => setLink(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') resolveLink(); }} placeholder="Dán link YouTube, TikTok hoặc link video..." inputMode="url" autoCapitalize="none" autoCorrect="off"/>{link && <button className="clear-link" onClick={() => {setLink('');setError('');}}>×</button>}</div>
      <button className="resolve-btn" onClick={() => resolveLink()} disabled={busy || !link.trim()}>{busy ? <><LoaderCircle className="spin"/> ĐANG KIỂM TRA...</> : <><ArrowDownToLine size={18}/> KIỂM TRA VIDEO</>}</button>
      {error && <div className="notice error-notice"><AlertCircle size={17}/><span>{error}</span></div>}
      {message && <div className="notice success-notice"><Check size={17}/><span>{message}</span></div>}
    </section>

    {videoUrl && <section className="result-panel">
      <div className="result-top"><div><span className="result-label">VIDEO SẴN SÀNG</span><h2>{fileName}</h2><small>{platform || 'Video trực tiếp'} · {direct ? 'Tệp gốc' : 'Nguồn được hỗ trợ'}</small></div><span className="quality-badge">ORIGINAL</span></div>
      <video className="result-video" src={videoUrl} controls playsInline preload="metadata"/>
      <div className="quality-row"><label htmlFor="quality">CHẤT LƯỢNG</label><select id="quality" value={quality} onChange={e => setQuality(e.target.value)}><option value="original">Chất lượng gốc</option></select></div>
      <button className="save-photo-btn" onClick={saveToPhotos} disabled={sharing}>{sharing ? <><LoaderCircle className="spin"/> ĐANG CHUẨN BỊ...</> : <><Share2 size={19}/> LƯU VÀO ẢNH</>}</button>
      <p className="ios-hint"><Smartphone size={15}/> Khi bảng chia sẻ iPhone hiện ra, chọn <b>Lưu video</b>. Nếu không thấy lựa chọn này, định dạng hoặc nguồn video có thể chưa tương thích với Ảnh.</p>
    </section>}

    <section className="how-panel">
      <div className="panel-heading"><span>01</span><h3>DÙNG VỚI PHÍM TẮT IPHONE</h3></div>
      <ol><li>Mở video → Chia sẻ → Sao chép liên kết.</li><li>Chạy phím tắt KHOI VIDEO SAVE và truyền liên kết vào website.</li><li>Chọn video/định dạng được hỗ trợ rồi lưu vào Ảnh.</li></ol>
      <button className="copy-shortcut-btn" onClick={copyShortcutUrl} disabled={!link.trim()}><Clipboard size={16}/>{copied ? 'ĐÃ SAO CHÉP LINK MỞ WEB' : 'SAO CHÉP LINK MỞ WEB VỚI URL NÀY'}</button>
    </section>

    <section className="support-panel">
      <div className="panel-heading"><span>02</span><h3>NHỮNG GÌ CẦN BIẾT</h3></div>
      <div className="support-grid">
        <div><Youtube size={19}/><b>YouTube / TikTok</b><p>Link trang xem cần máy chủ tương thích và quyền tải hợp lệ; không thể xử lý chỉ bằng GitHub Pages.</p></div>
        <div><Video size={19}/><b>Link MP4 trực tiếp</b><p>Có thể xem trực tiếp. Lưu vào Ảnh còn phụ thuộc CORS, codec và khả năng chia sẻ của Safari.</p></div>
        <div><Smartphone size={19}/><b>iPhone Photos</b><p>Website không ghi thẳng vào thư viện Ảnh. iOS yêu cầu người dùng xác nhận qua bảng chia sẻ.</p></div>
      </div>
    </section>

    <footer className="save-footer"><span>KHOI VIDEO SAVE · BETA</span><a href="https://github.com/khoik2944-spec/AI-GPT" target="_blank" rel="noreferrer">SOURCE CODE <ExternalLink size={12}/></a></footer>
  </main>;
}
