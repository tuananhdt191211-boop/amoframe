import "server-only";
import { jamendoClientId } from "./settings";

/*
 * Kho nhạc trực tuyến Jamendo (nhạc Creative Commons của nghệ sĩ độc lập), chỉ gọi từ máy chủ.
 * Bài thêm vào thiệp/kho chung được lưu thành Track có externalUrl: phát thẳng từ máy chủ Jamendo,
 * không tải về, không chiếm dung lượng. Khóa: JAMENDO_CLIENT_ID ở /admin/settings (trống = tắt).
 */

export type JamendoTrack = {
  jamendoId: string;
  title: string;
  artist: string;
  /** giây */
  duration: number;
  audioUrl: string;
  coverUrl: string | null;
  licenseUrl: string | null;
};

/** Chip lọc nhanh (tag tiếng Anh của Jamendo) */
export const JAMENDO_TAGS = ["wedding", "piano", "romantic", "acoustic", "guitar", "violin"] as const;

export class JamendoError extends Error {}

const TTL = 15 * 60_000;
type Entry = { at: number; tracks: JamendoTrack[] };
// Chỉ nhớ kết quả thành công (lỗi mạng không bị nhớ lại), dùng chung trong một tiến trình
const g = globalThis as unknown as { __jamendoCache?: Map<string, Entry> };
const memo = (g.__jamendoCache ??= new Map());

const norm = (s: string | undefined, max: number) =>
  (s ?? "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim().slice(0, max);

/** Chỉ nhận link https của Jamendo, để không ai nhét link lạ vào thiệp qua API thêm bài */
export function isJamendoUrl(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (u.hostname === "jamendo.com" || u.hostname.endsWith(".jamendo.com"));
  } catch {
    return false;
  }
}

type Raw = {
  id: string;
  name: string;
  artist_name: string;
  duration: number;
  audio: string;
  album_image?: string;
  image?: string;
  license_ccurl?: string;
};

function toTrack(r: Raw): JamendoTrack {
  return {
    jamendoId: String(r.id),
    title: (r.name || "Bài nhạc").slice(0, 120),
    artist: (r.artist_name || "").slice(0, 120),
    duration: Math.round(Number(r.duration) || 0),
    audioUrl: r.audio,
    coverUrl: [r.album_image, r.image].find((u) => u && isJamendoUrl(u)) ?? null,
    licenseUrl: r.license_ccurl?.startsWith("http") ? r.license_ccurl : null,
  };
}

export async function searchJamendoTracks({ query, tag, limit = 15 }: { query?: string; tag?: string; limit?: number }) {
  const clientId = await jamendoClientId();
  if (!clientId) throw new JamendoError("Kho nhạc Jamendo chưa được bật");
  const q = norm(query, 80);
  const t = norm(tag, 30).replace(/[^a-z0-9+ -]/g, "");
  const n = Math.min(Math.max(Math.trunc(limit) || 15, 1), 30);
  const key = `${clientId}|${q}|${t}|${n}`;
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.tracks;

  const params = new URLSearchParams({
    client_id: clientId,
    format: "json",
    audioformat: "mp32",
    limit: String(n),
    // Không có từ khóa thì lấy bài được nghe nhiều nhất của tag đó
    order: q ? "relevance" : "popularity_total",
    imagesize: "200",
  });
  if (q) params.set("search", q);
  if (t) params.set("tags", t.replace(/ /g, "+"));

  let res: Response;
  try {
    res = await fetch(`https://api.jamendo.com/v3.0/tracks/?${params}`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
  } catch {
    throw new JamendoError("Không kết nối được Jamendo, thử lại sau ít phút");
  }
  const data = (await res.json().catch(() => null)) as { headers?: { status?: string; error_message?: string }; results?: Raw[] } | null;
  if (!res.ok || !data || data.headers?.status !== "success") {
    console.error("Jamendo", res.status, data?.headers?.error_message);
    throw new JamendoError(res.status === 401 || /client/i.test(data?.headers?.error_message ?? "") ? "Client ID Jamendo không hợp lệ" : "Jamendo đang lỗi, thử lại sau");
  }
  const tracks: JamendoTrack[] = (data.results ?? [])
    .filter((r) => r.audio && isJamendoUrl(r.audio))
    .map(toTrack);
  memo.set(key, { at: Date.now(), tracks });
  if (memo.size > 500) for (const [k, v] of memo) if (Date.now() - v.at >= TTL) memo.delete(k);
  return tracks;
}

/**
 * Lấy lại thông tin một bài từ Jamendo theo id (khi thêm bài): không tin dữ liệu trình duyệt gửi lên,
 * nên link phát, tên, nghệ sĩ, giấy phép đều lấy từ Jamendo.
 */
export async function getJamendoTrack(jamendoId: string): Promise<JamendoTrack | null> {
  if (!/^\d{1,12}$/.test(jamendoId)) return null;
  const clientId = await jamendoClientId();
  if (!clientId) throw new JamendoError("Kho nhạc Jamendo chưa được bật");
  const params = new URLSearchParams({ client_id: clientId, format: "json", audioformat: "mp32", id: jamendoId, imagesize: "200" });
  let res: Response;
  try {
    res = await fetch(`https://api.jamendo.com/v3.0/tracks/?${params}`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
  } catch {
    throw new JamendoError("Không kết nối được Jamendo, thử lại sau ít phút");
  }
  const data = (await res.json().catch(() => null)) as { headers?: { status?: string }; results?: Raw[] } | null;
  if (!res.ok || data?.headers?.status !== "success") throw new JamendoError("Jamendo đang lỗi, thử lại sau");
  const r = data.results?.[0];
  if (!r?.audio || !isJamendoUrl(r.audio)) return null;
  return toTrack(r);
}
