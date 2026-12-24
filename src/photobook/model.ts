import { LAYOUTS, coverSlots, designOf, findDesign, isLayout, type LayoutKey } from "./designs";

/** Nội dung một cuốn photobook. Phần chữ nằm ở cột riêng, `cover` + `pages` + `note` nằm trong cột JSON Photobook.content. */

/** Một ảnh đặt vào ô: x, y là điểm giữ lại khi cắt (%), z là độ phóng 1–3 */
export type Shot = { id: string; x?: number; y?: number; z?: number };
export type Page = { k: LayoutKey; s: (Shot | null)[]; t: string };
export type BookContent = { cover: (Shot | null)[]; pages: Page[]; note: string };
export type BookText = { title: string; nameA: string; nameB: string; /** "2023-09-12" hoặc trống */ since: string; letter: string };
export type Book = { designId: string } & BookText & BookContent;
export type BookPhoto = { id: string; key: string; width: number; height: number };
export type PhotoMap = Record<string, BookPhoto>;

export const LIMITS = { title: 40, nameA: 24, nameB: 24, letter: 700, note: 120, caption: 120, words: 320 } as const;
export const MAX_PAGES = 40;
export const MAX_PHOTOS = 60;
export const captionLimit = (k: LayoutKey) => (k === "words" ? LIMITS.words : LIMITS.caption);

export const photoMap = (photos: BookPhoto[]): PhotoMap => Object.fromEntries(photos.map((p) => [p.id, p]));

/** Các mặt giấy của cuốn sách, theo thứ tự lật. Mặt 0 là bìa trước; mặt chẵn nằm bên phải, mặt lẻ bên trái. */
export type Face = { t: "cover" | "end" | "title" | "days" | "letter" | "back" } | { t: "page"; i: number };
export function facesOf(pages: number): Face[] {
  const inner: Face[] = [{ t: "title" }, ...Array.from({ length: pages }, (_, i): Face => ({ t: "page", i }))];
  // Mỗi tờ có hai mặt: thiếu một mặt thì thêm trang đếm ngày trước lá thư
  if (inner.length % 2 === 0) inner.push({ t: "days" });
  inner.push({ t: "letter" });
  return [{ t: "cover" }, { t: "end" }, ...inner, { t: "end" }, { t: "back" }];
}

/** Đổi cách xếp mà không mất ảnh nào đang có, trừ khi ô mới ít hơn */
export function withLayout(page: Page, k: LayoutKey): Page {
  const kept = page.s.filter((x) => x !== null);
  return { k, s: LAYOUTS[k].boxes.map((_, i) => kept[i] ?? null), t: page.t.slice(0, captionLimit(k)) };
}

/** Nhịp xếp trang: xen trang nhiều ảnh với trang một ảnh lớn cho cuốn sách khỏi đều đều */
const TALL: LayoutKey[] = ["one", "duo", "full", "four", "one", "strip", "duo", "full"];
const FLAT: LayoutKey[] = ["two", "wide", "two"];

/** Tự xếp ảnh vào trang theo thứ tự tải lên: ảnh dọc vào ô dọc, ảnh ngang vào ô ngang. Mỗi ảnh dùng đúng một lần. */
export function arrange(photos: Pick<BookPhoto, "id" | "width" | "height">[]): Page[] {
  const left = [...photos];
  const pages: Page[] = [];
  const flat = (p: { width: number; height: number }) => p.width > p.height * 1.08;
  let tall = 0;
  let wide = 0;
  while (left.length) {
    const first = left[0];
    // Một ảnh ngang đi kèm hai ảnh dọc gần đó
    const near = left.slice(1, 4).filter((p) => !flat(p));
    let k: LayoutKey;
    let take: typeof left;
    if (flat(first) && near.length >= 2 && wide % 2 === 1) {
      [k, take] = ["three", [first, near[0], near[1]]];
      wide++;
    } else {
      const same = left.slice(0, 6).filter((p) => flat(p) === flat(first));
      const order = flat(first) ? FLAT : TALL;
      let i = flat(first) ? wide++ : tall++;
      while (LAYOUTS[order[i % order.length]].boxes.length > same.length) i++;
      k = order[i % order.length];
      take = same.slice(0, LAYOUTS[k].boxes.length);
    }
    pages.push({ k, s: take.map((p) => ({ id: p.id })), t: "" });
    for (const p of take) left.splice(left.indexOf(p), 1);
  }
  return pages;
}

/** Mã các ảnh đang dùng trong sách */
export function usedIds(c: Pick<BookContent, "cover" | "pages">): Set<string> {
  return new Set([...c.cover, ...c.pages.flatMap((p) => p.s)].flatMap((x) => (x ? [x.id] : [])));
}

/** Bìa chưa đủ ảnh thì lấy tiếp ảnh trong các trang */
export function coverShots(book: Pick<Book, "designId" | "cover" | "pages">): (Shot | null)[] {
  const n = coverSlots(designOf(book.designId).design);
  const pool = book.pages.flatMap((p) => p.s).filter((x) => x !== null);
  const chosen = new Set(book.cover.flatMap((x) => (x ? [x.id] : [])));
  const rest = pool.filter((x) => !chosen.has(x.id));
  return Array.from({ length: n }, (_, i) => book.cover[i] ?? rest.shift() ?? null);
}

const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v * 100) / 100)) : undefined);
const line = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const text = (v: unknown, max: number) =>
  (typeof v === "string" ? v : "").replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);

/** "2023-09-12" có thật và không ở tương lai xa; sai thì trả chuỗi trống */
export function cleanDate(v: unknown): string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return "";
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v) && v >= "1940-01-01" && v < "2100-01-01" ? v : "";
}

/** Làm sạch dữ liệu trình duyệt gửi lên. `owned`: ảnh người này được dùng; ảnh khác bị bỏ khỏi ô. */
export function cleanBook(raw: unknown, owned: ReadonlySet<string>): Book | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (typeof r.designId !== "string") return null;
  const found = findDesign(r.designId);
  if (!found) return null;
  const shot = (v: unknown): Shot | null => {
    const o = (v ?? {}) as Record<string, unknown>;
    if (typeof o.id !== "string" || !owned.has(o.id)) return null;
    const [x, y, z] = [num(o.x, 0, 100), num(o.y, 0, 100), num(o.z, 1, 3)];
    return { id: o.id, ...(x !== undefined && { x }), ...(y !== undefined && { y }), ...(z !== undefined && z > 1 && { z }) };
  };
  const pages = (Array.isArray(r.pages) ? r.pages : []).slice(0, MAX_PAGES).flatMap((v): Page[] => {
    const p = (v ?? {}) as Record<string, unknown>;
    if (!isLayout(p.k)) return [];
    const list: unknown[] = Array.isArray(p.s) ? p.s : [];
    return [{ k: p.k, s: LAYOUTS[p.k].boxes.map((_, i) => shot(list[i])), t: text(p.t, captionLimit(p.k)) }];
  });
  const cover: unknown[] = Array.isArray(r.cover) ? r.cover : [];
  return {
    designId: r.designId,
    title: line(r.title, LIMITS.title),
    nameA: line(r.nameA, LIMITS.nameA),
    nameB: line(r.nameB, LIMITS.nameB),
    since: cleanDate(r.since),
    letter: text(r.letter, LIMITS.letter),
    note: line(r.note, LIMITS.note),
    // Giữ đủ bốn ô để đổi qua lại giữa kiểu một ảnh và kiểu photobooth không mất ảnh bìa
    cover: Array.from({ length: 4 }, (_, i) => shot(cover[i])),
    pages,
  };
}

/** Số ngày bên nhau tính theo ngày Việt Nam, kể cả ngày đầu; chưa tới ngày thì trả null */
export function daysTogether(since: string, now: number): number | null {
  if (!since) return null;
  const today = Math.floor((now + 7 * 3600_000) / 86_400_000);
  const days = today - Date.parse(`${since}T00:00:00Z`) / 86_400_000 + 1;
  return days > 0 ? days : null;
}
export const dateDots = (since: string) => since.split("-").reverse().join(".");
