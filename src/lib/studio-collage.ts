import { PHOTO_FILTERS, isPhotoFilter, type PhotoFilter } from "./slideshow-slides";
import { COLLAGE_MAX, COLLAGE_MIN, focusOf, readBoxes, suggestCollages, withGap, type Arrangement, type Box, type CollageKind, type CollagePhoto } from "./collage";

/**
 * Ảnh ghép của album Studio (StudioCollage.design, Json). Chỉ lưu bố cục và cách đặt ảnh, không tạo file mới: trang web vẽ bằng
 * CSS (CollageView), tải về thì trình duyệt vẽ ra JPEG (collage-export.ts). Luôn đọc qua readCollage: ảnh đã xóa hoặc đang ẩn
 * thì xếp lại bố cục cho các ảnh còn lại. Không đổi tên các khóa ở đây, chúng nằm trong dữ liệu đã lưu.
 */

/** Khuôn khổ ảnh ghép; `ratio` null = tự co theo ảnh, không cắt tấm nào */
export const COLLAGE_FORMATS = {
  free: { ratio: null, vi: "Vừa khít ảnh", en: "Fit the photos", hint: { vi: "Khung tự co theo ảnh, không cắt tấm nào", en: "The frame follows the photos, nothing is cropped" } },
  portrait: { ratio: 4 / 5, vi: "Dọc 4:5", en: "Portrait 4:5", hint: { vi: "bài đăng Facebook, Instagram", en: "Facebook, Instagram posts" } },
  square: { ratio: 1, vi: "Vuông", en: "Square", hint: { vi: "ảnh đại diện, bài đăng", en: "profile, posts" } },
  story: { ratio: 9 / 16, vi: "Story 9:16", en: "Story 9:16", hint: { vi: "story, màn hình điện thoại", en: "stories, phone screens" } },
  landscape: { ratio: 3 / 2, vi: "Ngang 3:2", en: "Landscape 3:2", hint: { vi: "in ảnh 15×10, 30×20", en: "15×10, 30×20 prints" } },
  screen: { ratio: 16 / 9, vi: "Màn chiếu 16:9", en: "Screen 16:9", hint: { vi: "tivi, máy chiếu, slideshow", en: "TVs, projectors, slideshows" } },
} as const;
export type CollageFormat = keyof typeof COLLAGE_FORMATS;

/** Nền; `css` null = ảnh đầu tiên làm mờ. `dark`: chữ trên nền màu sáng */
export const COLLAGE_BGS = {
  white: { css: "#ffffff", dark: false, vi: "Trắng", en: "White" },
  ivory: { css: "#f7f1e8", dark: false, vi: "Ngà", en: "Ivory" },
  blush: { css: "#f4e3df", dark: false, vi: "Hồng phấn", en: "Blush" },
  sage: { css: "#dbe1d3", dark: false, vi: "Xanh xô thơm", en: "Sage" },
  ink: { css: "#1d1216", dark: true, vi: "Đen", en: "Black" },
  wine: { css: "#5b0d1e", dark: true, vi: "Đỏ rượu", en: "Wine" },
  blur: { css: null, dark: true, vi: "Ảnh làm mờ", en: "Blurred photo" },
} as const;
export type CollageBg = keyof typeof COLLAGE_BGS;

/** Kiểu chữ của dòng dưới ảnh (font ở collage-fonts.ts, mọi font có dấu tiếng Việt) */
export const COLLAGE_FONTS = {
  serif: { vi: "Có chân", en: "Serif" },
  sans: { vi: "Gọn", en: "Clean" },
  script: { vi: "Viết tay", en: "Handwritten" },
} as const;
export type CollageFont = keyof typeof COLLAGE_FONTS;
/** Tông màu chung cho cả tấm: nhiều ảnh khác ánh sáng đứng cạnh nhau vẫn hợp */
export const COLLAGE_TONES = (Object.keys(PHOTO_FILTERS) as PhotoFilter[]).filter((k) => k !== "noir" && k !== "fade");
export const toneCss = (d: Pick<CollageDesign, "tone">) => (d.tone ? PHOTO_FILTERS[d.tone].css : "");

export const COLLAGE_TITLE_MAX = 60;
export const MAX_COLLAGES = 100;
/** Dải chữ dưới khối ảnh, theo phần bề ngang */
const BAND = 0.14;

/** Phần ảnh hiện trong ô: điểm lấy nét (%) và phóng to (1–3) */
export type Focus = [px: number, py: number, zoom: number];
export type CollageDesign = {
  v: 1;
  fmt: CollageFormat;
  kind: CollageKind;
  /** Tỉ lệ khối ảnh (chưa kể dải chữ) */
  ratio: number;
  /** Khóa bố cục trong suggestCollages, để trình sửa biết đang chọn cái nào */
  sig: string;
  boxes: Box[];
  ids: string[];
  focus: Focus[];
  /** Khe giữa các ảnh, % bề ngang (chỉ kiểu lưới) */
  gap: number;
  /** Bo góc, % bề ngang */
  round: number;
  bg: CollageBg;
  tone?: PhotoFilter;
  font?: CollageFont;
  title?: string;
};
export type CollageLook = Pick<CollageDesign, "fmt" | "gap" | "round" | "bg" | "tone" | "font" | "title">;

const has = <T extends object>(map: T, v: unknown): v is keyof T => typeof v === "string" && Object.prototype.hasOwnProperty.call(map, v);
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v)) * 100) / 100 : d);

/** Tỉ lệ khối ảnh để cả tấm (kèm dải chữ) ra đúng khuôn khổ; undefined = tự do */
export function contentRatio(fmt: CollageFormat, title: boolean): number | undefined {
  const R = COLLAGE_FORMATS[fmt].ratio;
  return R === null ? undefined : title ? 1 / (1 / R - BAND) : R;
}
/** Tỉ lệ cả tấm và phần cao của khối ảnh trong đó (0–1) */
export function outerOf(d: Pick<CollageDesign, "ratio" | "title">): { ratio: number; photos: number } {
  const ratio = d.title ? 1 / (1 / d.ratio + BAND) : d.ratio;
  return { ratio, photos: ratio / d.ratio };
}
/** Các ô thật sau khi chừa khe */
export const cellsOf = (d: Pick<CollageDesign, "kind" | "boxes" | "ratio" | "gap">): Box[] => (d.kind === "grid" ? withGap(d.boxes, d.ratio, d.gap) : d.boxes);
/** Tỉ lệ rộng / cao của phần ảnh trong ô n (polaroid chừa viền trắng) */
export function cellRatio(kind: CollageKind, ratio: number, box: Box): number {
  return ((box[2] / box[3]) * ratio * (kind === "polaroid" ? 0.92 : 1)) / (kind === "polaroid" ? 0.81 : 1);
}

/** Gợi ý bố cục cho một khuôn khổ. Khuôn cố định: lưới lấp kín khung (cắt tối đa 1/5), không lấp được thì chừa lề */
export function collageOptions(photos: CollagePhoto[], fmt: CollageFormat, title: boolean): Arrangement[] {
  return suggestCollages(photos, { ratio: contentRatio(fmt, title), maxCrop: 0.2, take: 14 });
}

/** Dựng thiết kế từ một gợi ý, ảnh tự lấy nét vào khuôn mặt (hoặc nửa trên) */
export function designFrom(a: Arrangement, photos: CollagePhoto[], look: CollageLook): CollageDesign {
  const byId = new Map(photos.map((p) => [p.id, p]));
  const base = { v: 1 as const, kind: a.kind, ratio: a.ratio, sig: a.sig, boxes: a.boxes, ids: a.ids, fmt: look.fmt, gap: look.gap, round: look.round, bg: look.bg, ...(look.tone && { tone: look.tone }), ...(look.font && { font: look.font }), ...(look.title && { title: look.title }) };
  return { ...base, focus: autoFocus(base, byId) };
}
export function autoFocus(d: Pick<CollageDesign, "kind" | "ratio" | "boxes" | "ids" | "gap">, byId: Map<string, CollagePhoto>): Focus[] {
  const cells = cellsOf(d);
  return d.ids.map((id, n): Focus => {
    const p = byId.get(id);
    return p ? [...focusOf(p, cellRatio(d.kind, d.ratio, cells[n])), 1] : [50, 50, 1];
  });
}

export const DEFAULT_LOOK = { fmt: "free", gap: 0.8, round: 0, bg: "white" } as const satisfies CollageLook;

/**
 * Đọc và làm sạch thiết kế (từ DB hoặc trình duyệt gửi lên). `photos`: ảnh được phép dùng (ảnh của album, khách thì bỏ ảnh ẩn).
 * Thiếu ảnh thì xếp lại cho số ảnh còn lại; dưới 2 ảnh thì trả null.
 */
export function readCollage(raw: unknown, photos: Map<string, number>): CollageDesign | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const d = raw as Record<string, unknown>;
  if (!Array.isArray(d.ids) || d.ids.length < COLLAGE_MIN || d.ids.length > COLLAGE_MAX) return null;
  const all = d.ids.map((x) => (typeof x === "string" ? x : ""));
  if (new Set(all).size !== all.length) return null;
  const boxes = readBoxes(d.boxes, all.length);
  const kind: CollageKind = d.kind === "polaroid" || d.kind === "stack" ? d.kind : "grid";
  const title = typeof d.title === "string" ? d.title.trim().replace(/\s+/g, " ").slice(0, COLLAGE_TITLE_MAX) : "";
  const look = {
    fmt: has(COLLAGE_FORMATS, d.fmt) ? d.fmt : ("free" as const),
    gap: num(d.gap, 0, 4, DEFAULT_LOOK.gap),
    round: num(d.round, 0, 6, 0),
    bg: has(COLLAGE_BGS, d.bg) ? d.bg : ("white" as const),
    ...(isPhotoFilter(d.tone) && d.tone !== "none" && { tone: d.tone }),
    ...(has(COLLAGE_FONTS, d.font) && d.font !== "serif" && { font: d.font }),
    ...(title && { title }),
  };
  const ids = all.filter((id) => photos.has(id));
  if (ids.length < COLLAGE_MIN) return null;
  // Không làm tròn: khuôn khổ 9:16, 16:9 phải giữ đúng tỉ lệ
  const ratio = typeof d.ratio === "number" && d.ratio >= 0.3 && d.ratio <= 3.5 ? d.ratio : 0;
  if (ids.length === all.length && boxes && ratio) {
    const rawFocus: unknown[] = Array.isArray(d.focus) ? d.focus : [];
    const focus = ids.map((_, n): Focus => {
      const f = rawFocus[n];
      return Array.isArray(f) ? [num(f[0], 0, 100, 50), num(f[1], 0, 100, 50), num(f[2], 1, 3, 1)] : [50, 50, 1];
    });
    return { v: 1, kind, ratio, sig: typeof d.sig === "string" ? d.sig.slice(0, 80) : "", boxes, ids, focus, ...look };
  }
  const rest = ids.map((id) => ({ id, ratio: photos.get(id)! }));
  const list = collageOptions(rest, look.fmt, !!title);
  const a = list.find((x) => x.kind === kind) ?? list[0];
  return a ? designFrom(a, rest, look) : null;
}
