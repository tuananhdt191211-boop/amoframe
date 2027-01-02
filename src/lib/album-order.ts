/**
 * Thứ tự ảnh và các phần của album Studio (thuần, có test ở tests/album-order.test.ts).
 * - photoOrder: NEW (mới tải lên trước, kiểu cũ) | SHOT (giờ chụp) | NAME (tên file) | MANUAL (thợ tự xếp).
 * - sections: các phần của buổi ("Lễ gia tiên", "Tiệc tối"…), khách nhảy tới từng phần; `from` = giờ bắt đầu để ảnh tải
 *   thêm sau này tự vào đúng phần.
 * - cameraShifts: máy nào chạy lệch giờ thì cộng thêm số giây, ảnh nhiều máy mới xen đúng thứ tự.
 * Giờ ở đây là "giờ trên máy ảnh" (EXIF không có múi giờ), đổi thành ms như thể UTC để so sánh và in ra.
 */

export const PHOTO_ORDERS = ["SHOT", "NAME", "NEW", "MANUAL"] as const;
export type PhotoOrder = (typeof PHOTO_ORDERS)[number];
export const readOrder = (v: unknown): PhotoOrder => PHOTO_ORDERS.find((o) => o === v) ?? "NEW";

/** sortOrder của ảnh vừa tải lên, chưa được xếp */
export const UNSORTED = 1_000_000_000;
export const MAX_SECTIONS = 20;
/** Lệch giờ máy tối đa (giây): đủ cho máy để sai cả múi giờ lẫn ngày */
export const MAX_SHIFT = 400 * 86_400;

export type Section = { id: string; title: string; from: number | null };

const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function readSections(v: unknown): Section[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  return v
    .flatMap((raw) => {
      const s = obj(raw);
      const id = typeof s.id === "string" && /^[a-z0-9]{1,24}$/.test(s.id) ? s.id : null;
      const title = typeof s.title === "string" ? s.title.trim().replace(/\s+/g, " ").slice(0, 60) : "";
      if (!id || !title || seen.has(id)) return [];
      seen.add(id);
      return [{ id, title, from: typeof s.from === "number" && Number.isFinite(s.from) ? s.from : null }];
    })
    .slice(0, MAX_SECTIONS);
}

export const readShifts = (v: unknown): Record<string, number> =>
  Object.fromEntries(Object.entries(obj(v)).filter((e): e is [string, number] => typeof e[1] === "number" && Number.isInteger(e[1]) && e[1] !== 0 && Math.abs(e[1]) <= MAX_SHIFT));

export const isArranged = (a: { photoOrder: string; sections: unknown }) => readOrder(a.photoOrder) !== "NEW" || readSections(a.sections).length > 0;

/** Giờ trên máy ảnh: exifr trả Date theo múi giờ của nơi đọc, nên lấy lại bằng đúng các hàm giờ địa phương */
export const wallClock = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());

/** Giờ chụp (chưa chỉnh lệch máy) trong StudioMedia.metadata; chỉ gọi ở máy chủ, nơi đã đọc EXIF */
export function shotAt(metadata: unknown): number | null {
  const v = obj(metadata).takenAt;
  const d = typeof v === "string" ? new Date(v) : null;
  return d && !Number.isNaN(+d) ? wallClock(d) : null;
}

export function cameraOf(metadata: unknown): string | null {
  const m = obj(metadata);
  if (typeof m.camera !== "string" || !m.camera) return null;
  return typeof m.body === "string" && m.body ? `${m.camera} #${m.body}` : m.camera;
}

export type Shot = { id: string; fileName: string | null; at: number | null; camera: string | null; sortOrder: number; createdAt: number; sectionId: string | null };

export const shiftedAt = (s: Pick<Shot, "at" | "camera">, shifts: Record<string, number>) => (s.at === null ? null : s.at + (s.camera ? (shifts[s.camera] ?? 0) : 0) * 1000);

const byName = (a: Shot, b: Shot) =>
  (a.fileName && b.fileName ? a.fileName.localeCompare(b.fileName, "en", { numeric: true }) : a.fileName ? -1 : b.fileName ? 1 : 0) || a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1);

/** Giờ chụp; ảnh không có giờ đứng ngay sau ảnh liền trước theo tên file (thường là cùng loạt), không có ai liền trước thì đứng cuối */
function byTime(list: Shot[], shifts: Record<string, number>) {
  const named = [...list].sort(byName);
  const key = new Map<string, { t: number; i: number }>();
  let last: number | null = null;
  named.forEach((s, i) => {
    const t = shiftedAt(s, shifts);
    if (t !== null) last = t;
    key.set(s.id, { t: t ?? last ?? Infinity, i });
  });
  return named.sort((a, b) => {
    const x = key.get(a.id)!;
    const y = key.get(b.id)!;
    return x.t === y.t ? x.i - y.i : x.t - y.t;
  });
}

function sortShots(list: Shot[], order: PhotoOrder, shifts: Record<string, number>) {
  if (order === "SHOT") return byTime(list, shifts);
  if (order === "NAME") return [...list].sort(byName);
  if (order === "MANUAL") {
    const placed = list.filter((s) => s.sortOrder < UNSORTED).sort((a, b) => a.sortOrder - b.sortOrder || b.createdAt - a.createdAt);
    return [...placed, ...byTime(list.filter((s) => s.sortOrder >= UNSORTED), shifts)];
  }
  return [...list].sort((a, b) => b.createdAt - a.createdAt);
}

/** Phần chứa một giờ chụp: phần bắt đầu muộn nhất mà không sau giờ đó; sớm hơn mọi phần thì vào phần sớm nhất */
export function sectionAt(at: number | null, sections: Section[]): string | null {
  const timed = sections.filter((s) => s.from !== null).sort((a, b) => a.from! - b.from!);
  if (at === null || !timed.length) return null;
  return (timed.filter((s) => s.from! <= at).at(-1) ?? timed[0]).id;
}

/** Xếp cả album: trả ảnh theo thứ tự mới kèm phần của từng ảnh. Ảnh chưa có phần tự vào phần theo giờ chụp, không có giờ thì đứng cuối */
export function arrange(shots: Shot[], opts: { order: PhotoOrder; sections: Section[]; shifts: Record<string, number> }) {
  const { order, sections, shifts } = opts;
  const ids = new Set(sections.map((s) => s.id));
  const withSection = shots.map((s) => ({ ...s, sectionId: s.sectionId && ids.has(s.sectionId) ? s.sectionId : sectionAt(shiftedAt(s, shifts), sections) }));
  return [...sections.map((s) => s.id as string | null), null].flatMap((id) => sortShots(withSection.filter((s) => s.sectionId === id), order, shifts) as Shot[]);
}

/* ───────── Gợi ý chia phần ───────── */

const MIN_GAP = 20 * 60_000;
const MAX_SUGGEST = 8;

/** Tên gợi ý theo giờ của một đám cưới Việt; thợ sửa được trước khi lưu */
function guessTitle(at: number) {
  const d = new Date(at);
  const h = d.getUTCHours() + d.getUTCMinutes() / 60;
  if (h < 4) return "Cuối ngày";
  if (h < 7) return "Chuẩn bị";
  if (h < 9.5) return "Lễ gia tiên";
  if (h < 11) return "Rước dâu";
  if (h < 14) return "Tiệc trưa";
  if (h < 17) return "Ngoại cảnh";
  return "Tiệc tối";
}
export const SECTION_IDEAS = ["Chuẩn bị", "Lễ ăn hỏi", "Lễ gia tiên", "Rước dâu", "Lễ vu quy", "Lễ thành hôn", "Tiệc trưa", "Ngoại cảnh", "Tiệc tối", "Ảnh gia đình", "Ảnh cô dâu chú rể", "Khoảnh khắc"];

export type SectionDraft = Section & { count: number; to: number; sample: string[] };

/**
 * Tách buổi chụp ở những quãng nghỉ dài: ≥ 20 phút và dài hơn hẳn nhịp bấm máy thường ngày của album.
 * Phần quá ít ảnh gộp vào phần gần hơn. Cần ít nhất 6 ảnh có giờ chụp; không tách được thì trả [].
 */
export function suggestSections(shots: { id: string; at: number | null }[]): SectionDraft[] {
  const list = shots.filter((s): s is { id: string; at: number } => s.at !== null).sort((a, b) => a.at - b.at);
  if (list.length < 6) return [];
  const gaps = list.slice(1).map((s, i) => ({ i: i + 1, gap: s.at - list[i].at }));
  const sorted = gaps.map((g) => g.gap).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const floor = Math.max(MIN_GAP, Math.min(median * 4, 90 * 60_000));
  const cuts = gaps
    .filter((g) => g.gap >= floor)
    .sort((a, b) => b.gap - a.gap)
    .slice(0, MAX_SUGGEST - 1)
    .map((g) => g.i)
    .sort((a, b) => a - b);
  let groups = [0, ...cuts].map((start, k, all) => list.slice(start, all[k + 1] ?? list.length));
  const min = Math.min(3, Math.ceil(list.length / 20) + 1);
  for (let k = groups.findIndex((g) => g.length < min); k >= 0 && groups.length > 1; k = groups.findIndex((g) => g.length < min)) {
    const before = k > 0 ? groups[k][0].at - groups[k - 1].at(-1)!.at : Infinity;
    const after = k < groups.length - 1 ? groups[k + 1][0].at - groups[k].at(-1)!.at : Infinity;
    const j = before <= after ? k - 1 : k;
    groups = [...groups.slice(0, j), [...groups[j], ...groups[j + 1]], ...groups.slice(j + 2)];
  }
  if (groups.length < 2) return [];
  const day = (t: number) => Math.floor(t / 86_400_000);
  const days = [...new Set(groups.map((g) => day(g[0].at)))];
  const used = new Map<string, number>();
  return groups.map((g, k) => {
    const base = (days.length > 1 ? `Ngày ${days.indexOf(day(g[0].at)) + 1} · ` : "") + guessTitle(g[0].at);
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    const step = Math.max(1, Math.floor(g.length / 4));
    return { id: `p${k + 1}`, title: n > 1 ? `${base} ${n}` : base, from: g[0].at, to: g.at(-1)!.at, count: g.length, sample: g.filter((_, i) => i % step === 0).slice(0, 4).map((s) => s.id) };
  });
}
