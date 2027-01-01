import type { IconName } from "@/components/MenuIcon";

/**
 * Duyệt phim (/film/{token}): thợ đăng từng bản dựng, khách ghi chú ở một mốc hoặc một đoạn, thợ sửa rồi đăng bản mới.
 * Luật thuần, dùng chung cho server, trình phát và test.
 */

export const FILM_TOKEN_RE = /^[A-Za-z0-9_-]{20,40}$/;
export const filmPath = (token: string) => `/film/${token}`;
export const filmVideoUrl = (versionId: string, token: string) => `/api/studio/films/${versionId}?k=${token}`;
export const filmPosterUrl = (versionId: string, token: string) => `/api/studio/films/${versionId}?k=${token}&poster=1`;

export const FILM_LIMITS = {
  films: 200,
  versions: 20,
  notes: 300,
  title: 120,
  message: 500,
  name: 60,
  body: 1000,
  reply: 500,
  /** Đoạn ngắn hơn mức này coi như một mốc */
  minRange: 0.5,
} as const;

export const FILM_TAGS = [
  { key: "cut", icon: "scissors", vi: "Cắt bỏ", en: "Cut out" },
  { key: "swap", icon: "swap", vi: "Đổi cảnh", en: "Change shot" },
  { key: "music", icon: "music", vi: "Nhạc, tiếng", en: "Music, sound" },
  { key: "color", icon: "palette", vi: "Màu, sáng", en: "Color, light" },
  { key: "text", icon: "pen", vi: "Chữ, tên", en: "Text, names" },
  { key: "love", icon: "heart", vi: "Thích, giữ nguyên", en: "Love it, keep" },
] as const satisfies readonly { key: string; icon: IconName; vi: string; en: string }[];
export const filmTag = (key: string | null | undefined) => FILM_TAGS.find((t) => t.key === key) ?? null;

/** 75.4 -> "1:15", 0 -> "0:00" */
export function filmTime(sec: number) {
  const s = Math.max(0, Math.floor(sec + 1e-6));
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(mm).padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
}
export const filmSpan = (n: { startSec: number; endSec: number | null }) => (n.endSec === null ? filmTime(n.startSec) : `${filmTime(n.startSec)} – ${filmTime(n.endSec)}`);

/**
 * Mốc giờ trình duyệt gửi lên -> mốc sạch (giây, 1 số lẻ), null nếu không dùng được.
 * Vượt thời lượng thì kéo về cuối phim; đoạn quá ngắn hoặc ngược thì thành một mốc.
 */
export function cleanSpan(start: unknown, end: unknown, duration: number | null): { startSec: number; endSec: number | null } | null {
  const num = (v: unknown) => (v === null || v === undefined || v === "" ? NaN : Number(v));
  const max = duration ? duration + 1 : 24 * 3600;
  const round = (v: number) => Math.round(Math.min(v, max) * 10) / 10;
  const s = num(start);
  if (!Number.isFinite(s) || s < 0) return null;
  const startSec = round(s);
  const e = num(end);
  const endSec = Number.isFinite(e) ? round(e) : null;
  return { startSec, endSec: endSec !== null && endSec - startSec >= FILM_LIMITS.minRange ? endSec : null };
}

export type FilmStatus = "EMPTY" | "WAITING" | "NOTING" | "CHANGES" | "FIXED" | "APPROVED";
export const FILM_STATUS: Record<FilmStatus, { vi: string; en: string; chip: string }> = {
  EMPTY: { vi: "Chưa có video", en: "No video yet", chip: "bg-stone-100 text-stone-600" },
  WAITING: { vi: "Chờ khách xem", en: "Waiting for client", chip: "bg-sky-50 text-sky-800" },
  NOTING: { vi: "Khách đang ghi chú", en: "Client is adding notes", chip: "bg-sky-50 text-sky-800" },
  CHANGES: { vi: "Khách đã gửi góp ý", en: "Client sent notes", chip: "bg-amber-100 text-amber-900" },
  FIXED: { vi: "Đã sửa hết, chờ đăng bản mới", en: "All fixed, upload the new cut", chip: "bg-violet-50 text-violet-800" },
  APPROVED: { vi: "Khách đã duyệt", en: "Approved", chip: "bg-emerald-50 text-emerald-800" },
};

/** Trạng thái phim, tính từ bản mới nhất đã tải xong */
export function filmStatus(film: { approvedAt: Date | null }, latest: { sentAt: Date | null; notes: { doneAt: Date | null }[] } | null | undefined): FilmStatus {
  if (!latest) return "EMPTY";
  if (film.approvedAt) return "APPROVED";
  if (!latest.notes.length) return "WAITING";
  if (!latest.sentAt) return "NOTING";
  return latest.notes.every((n) => n.doneAt) ? "FIXED" : "CHANGES";
}

/** Số góp ý viết hoặc sửa sau lần gửi gần nhất */
export const unsentNotes = (sentAt: Date | null, notes: { updatedAt: Date; doneAt: Date | null }[]) => notes.filter((n) => !n.doneAt && (!sentAt || n.updatedAt > sentAt)).length;

export type ExportNote = { startSec: number; endSec: number | null; name: string; body: string; tag: string | null };
const line = (n: ExportNote, lang: "vi" | "en") => {
  const t = filmTag(n.tag);
  return `${t ? `[${t[lang]}] ` : ""}${n.body.replace(/\s+/g, " ").trim()}`;
};

/** Danh sách chép cho người dựng: mỗi góp ý một dòng */
export const notesText = (notes: ExportNote[], lang: "vi" | "en" = "vi") =>
  [...notes].sort((a, b) => a.startSec - b.startSec).map((n) => `${filmSpan(n)}  ${line(n, lang)} (${n.name})`).join("\n");

const srtTime = (sec: number) => {
  const ms = Math.round(sec * 1000);
  const p = (v: number, n = 2) => String(v).padStart(n, "0");
  return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

/**
 * File phụ đề .srt: nhập vào Premiere, CapCut, DaVinci, Final Cut thì góp ý nằm đúng chỗ trên timeline.
 * Các đoạn chồng nhau được chia khúc (mỗi khúc gộp chữ của mọi góp ý đang mở) vì một rãnh phụ đề không chứa hai dòng cùng lúc.
 */
export function notesSrt(notes: ExportNote[], lang: "vi" | "en" = "vi") {
  const POINT = 3;
  const spans = notes.map((n) => ({ from: n.startSec, to: n.endSec ?? n.startSec + POINT, text: line(n, lang) })).sort((a, b) => a.from - b.from);
  const edges = [...new Set(spans.flatMap((s) => [s.from, s.to]))].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    const on = spans.filter((s) => s.from <= edges[i] && s.to >= edges[i + 1]);
    if (on.length) out.push(`${out.length + 1}\n${srtTime(edges[i])} --> ${srtTime(edges[i + 1])}\n${on.map((s) => s.text).join("\n")}\n`);
  }
  return out.join("\n");
}
