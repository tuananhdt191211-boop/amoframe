/**
 * Video trong album Studio, hai cách:
 *  - dán link: trang chỉ nhúng trình phát của nhà cung cấp (YouTube, Vimeo, Drive, file .mp4 ở nơi khác);
 *  - tải file lên (provider "upload"): trình duyệt đẩy thẳng lên R2/S3 bằng link ký sẵn (ổ đĩa: từng khúc qua máy chủ),
 *    ảnh bìa chụp từ khung hình trên trình duyệt; khách xem qua /api/studio/videos/{id} sau khi kiểm tra quyền album.
 * Dùng chung cho client (xem trước khi thêm) và server (kiểm tra trước khi lưu).
 */

export type VideoProvider = "youtube" | "vimeo" | "drive" | "file" | "upload";
export type ParsedVideo = { provider: VideoProvider; ref: string; startSec: number };

export const MAX_ALBUM_VIDEOS = 20;

export const PROVIDER_LABEL: Record<VideoProvider, string> = {
  youtube: "YouTube",
  vimeo: "Vimeo",
  drive: "Google Drive",
  file: "File video",
  upload: "Tải lên",
};

/** Đuôi video nhận khi tải lên (m4v lưu thành mp4) */
export const UPLOAD_VIDEO_ACCEPT = "video/mp4,video/webm,video/quicktime,.mp4,.m4v,.mov,.webm";
export function uploadVideoExt(name: string, type: string): "mp4" | "webm" | "mov" | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (ext === "mp4" || ext === "m4v" || type === "video/mp4" || type === "video/x-m4v") return "mp4";
  if (ext === "webm" || type === "video/webm") return "webm";
  if (ext === "mov" || type === "video/quicktime") return "mov";
  return null;
}

/** Khúc gửi mỗi lần khi kho là ổ đĩa (dưới giới hạn 10MB body của proxy) */
export const VIDEO_CHUNK_BYTES = 8 * 1024 * 1024;

/** Phát video tải lên / ảnh bìa: route có kiểm tra quyền xem album */
export const studioVideoUrl = (id: string) => `/api/studio/videos/${id}`;
export const studioVideoPosterUrl = (id: string) => `/api/studio/videos/${id}?poster=1`;

/** 75 -> "1:15", 3725 -> "1:02:05" */
export function formatDuration(sec: number | null | undefined) {
  if (!sec || sec < 0) return "";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

/** "1m30s", "90", "1:30" -> giây */
function parseStart(v: string | null) {
  if (!v) return 0;
  if (/^\d+$/.test(v)) return Number(v);
  const hms = v.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (hms && (hms[1] || hms[2] || hms[3])) return Number(hms[1] ?? 0) * 3600 + Number(hms[2] ?? 0) * 60 + Number(hms[3] ?? 0);
  return 0;
}

/** Đọc link video; null nếu không nhận ra. Chỉ nhận https. */
export function parseVideoUrl(input: string): ParsedVideo | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^(www|m)\./, "");
  const start = parseStart(u.searchParams.get("t") ?? u.searchParams.get("start"));

  if (host === "youtu.be") {
    const id = u.pathname.slice(1).split("/")[0];
    return /^[\w-]{11}$/.test(id) ? { provider: "youtube", ref: id, startSec: start } : null;
  }
  if (host === "youtube.com" || host === "music.youtube.com" || host === "youtube-nocookie.com") {
    const id = u.pathname === "/watch" ? u.searchParams.get("v") : u.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/)?.[1];
    return id && /^[\w-]{11}$/.test(id) ? { provider: "youtube", ref: id, startSec: start } : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    // vimeo.com/123456789, vimeo.com/123456789/abcdef1234 (video không công khai có mã h), player.vimeo.com/video/123?h=…
    const m = u.pathname.match(/^\/(?:video\/)?(\d{5,12})(?:\/([0-9a-f]{6,20}))?/);
    if (!m) return null;
    const hash = m[2] ?? u.searchParams.get("h");
    return { provider: "vimeo", ref: hash && /^[0-9a-f]{6,20}$/.test(hash) ? `${m[1]}:${hash}` : m[1], startSec: start };
  }
  if (host === "drive.google.com") {
    const id = u.pathname.match(/^\/file\/d\/([\w-]{20,})/)?.[1] ?? (u.pathname === "/open" ? u.searchParams.get("id") : null);
    return id && /^[\w-]{20,}$/.test(id) ? { provider: "drive", ref: id, startSec: 0 } : null;
  }
  if (/\.(mp4|m4v|webm|mov)$/i.test(u.pathname)) {
    return { provider: "file", ref: u.toString(), startSec: 0 };
  }
  return null;
}

/** URL trình phát nhúng (iframe); "file" phát bằng <video> */
export function embedUrl(v: { provider: string; ref: string; startSec: number }, autoplay = false) {
  switch (v.provider) {
    case "youtube":
      // youtube-nocookie: YouTube không đặt cookie theo dõi cho tới khi khách bấm phát
      return `https://www.youtube-nocookie.com/embed/${v.ref}?rel=0&playsinline=1${v.startSec ? `&start=${v.startSec}` : ""}${autoplay ? "&autoplay=1" : ""}`;
    case "vimeo": {
      const [id, h] = v.ref.split(":");
      return `https://player.vimeo.com/video/${id}?dnt=1${h ? `&h=${h}` : ""}${autoplay ? "&autoplay=1" : ""}${v.startSec ? `#t=${v.startSec}s` : ""}`;
    }
    case "drive":
      return `https://drive.google.com/file/d/${v.ref}/preview`;
    default:
      return v.ref;
  }
}

/** Ảnh bìa có sẵn không cần API (YouTube, video tải lên có ảnh bìa); nhà cung cấp khác hiện trình phát luôn */
export const videoThumb = (v: { id?: string; provider: string; ref: string; poster?: boolean }) =>
  v.provider === "youtube" ? `https://i.ytimg.com/vi/${v.ref}/hqdefault.jpg` : v.provider === "upload" && v.id && v.poster ? studioVideoPosterUrl(v.id) : null;
