import { COLLAGE_MAX, autoPages, pageLayouts, readBoxes, type Box, type CollageKind, type CollagePhoto } from "./collage";
import { isDecor, type DecorId } from "./slideshow-decor";

/**
 * Kịch bản slideshow tiệc cưới do chủ thiệp sắp xếp (Wedding.slideshowSlides, Json): slide ảnh, nhiều ảnh, trang chữ và
 * slide thiết kế tự do (ảnh + chữ đặt tự do, kéo thả trong trình sửa), cùng nền, hạt bay, chuyển động ảnh, hiệu ứng.
 * Dùng chung cho trình sửa (/dashboard/[id]/slideshow), server action lưu và màn chiếu (/slideshow/[token]).
 * slideshowSlides = null: chiếu mọi ảnh trong thư viện theo thứ tự, hiệu ứng mặc định (như trước khi có trình sửa).
 * Mọi key ở đây khớp lớp CSS trong src/app/slideshow/slideshow.css; đổi tên key là làm hỏng slide đã lưu.
 */

type Label = { vi: string; en: string };
const has = <T extends object>(map: T, v: unknown): v is keyof T => typeof v === "string" && Object.prototype.hasOwnProperty.call(map, v);

/** Hiệu ứng chuyển cảnh: tên khớp lớp `fx-<key>` */
export const SLIDE_FX = {
  fade: { vi: "Mờ dần", en: "Fade" },
  zoom: { vi: "Phóng vào", en: "Zoom in" },
  zoomout: { vi: "Lùi xa", en: "Zoom out" },
  slide: { vi: "Trượt ngang", en: "Slide" },
  rise: { vi: "Trượt lên", en: "Rise" },
  blur: { vi: "Nhòe", en: "Blur" },
  iris: { vi: "Vòng tròn mở", en: "Circle reveal" },
  wipe: { vi: "Kéo rèm", en: "Wipe" },
  flip: { vi: "Lật 3D", en: "3D flip" },
  spin: { vi: "Xoay nhẹ", en: "Swirl" },
  flash: { vi: "Lóe sáng", en: "Flash" },
} as const;
export type SlideFx = keyof typeof SLIDE_FX;
export const SLIDE_FX_KEYS = Object.keys(SLIDE_FX) as SlideFx[];

/** "auto": mỗi slide một hiệu ứng theo vòng này (chọn những kiểu êm, hợp tiệc cưới) */
export const AUTO_FX_CYCLE: SlideFx[] = ["fade", "zoom", "slide", "iris", "blur", "rise", "wipe", "zoomout", "flip", "spin"];
export type FxChoice = SlideFx | "auto";
export const isFx = (v: unknown): v is SlideFx => has(SLIDE_FX, v);
export const isFxChoice = (v: unknown): v is FxChoice => v === "auto" || isFx(v);

/** Cách bày một ảnh trên màn chiếu */
export const SLIDE_LOOKS = {
  full: { vi: "Toàn màn hình", en: "Full screen" },
  polaroid: { vi: "Polaroid", en: "Polaroid" },
  frame: { vi: "Khung viền", en: "Framed" },
} as const;
export type SlideLook = keyof typeof SLIDE_LOOKS;
export const isLook = (v: unknown): v is SlideLook => has(SLIDE_LOOKS, v);

/**
 * Bố cục nhiều ảnh trên một slide. `cells`: số ô; các ô đánh số 1, 2, 3… theo thứ tự trong `photoIds`.
 * `boxes`: vị trí từng ô [x, y, rộng, cao, độ nghiêng] theo % của màn 16:9, khớp `.ss-grid-<key>` trong CSS;
 * dùng khi chuyển slide sang "thiết kế tự do" để các ô giữ nguyên chỗ rồi kéo thả tiếp.
 */
export const GROUP_LAYOUTS = {
  duo: { vi: "2 ảnh cạnh nhau", en: "Two side by side", cells: 2, polaroid: false, boxes: [[5, 9, 43, 82, 0], [52, 9, 43, 82, 0]] },
  duoTilt: { vi: "2 polaroid chồng nhau", en: "Two overlapping polaroids", cells: 2, polaroid: true, boxes: [[13, 11, 37, 78, -4], [48, 9, 37, 78, 3]] },
  trio: { vi: "3 ảnh hàng ngang", en: "Three in a row", cells: 3, polaroid: false, boxes: [[4, 12, 29.3, 76, 0], [35.35, 12, 29.3, 76, 0], [66.7, 12, 29.3, 76, 0]] },
  feature: { vi: "1 lớn + 2 nhỏ", en: "One large + two small", cells: 3, polaroid: false, boxes: [[4, 7, 57, 86, 0], [63, 7, 33, 41.5, 0], [63, 51.5, 33, 41.5, 0]] },
  scatter: { vi: "3 polaroid rải trên bàn", en: "Three scattered polaroids", cells: 3, polaroid: true, boxes: [[5, 15, 31, 68, -6], [34.5, 7, 31, 72, 3], [64, 17, 31, 66, -3]] },
  quad: { vi: "Lưới 4 ảnh", en: "Grid of four", cells: 4, polaroid: false, boxes: [[13, 5, 36.5, 44, 0], [50.5, 5, 36.5, 44, 0], [13, 51, 36.5, 44, 0], [50.5, 51, 36.5, 44, 0]] },
} as const;
export type GroupLayout = keyof typeof GROUP_LAYOUTS;
export const GROUP_LAYOUT_KEYS = Object.keys(GROUP_LAYOUTS) as GroupLayout[];
export const isGroupLayout = (v: unknown): v is GroupLayout => has(GROUP_LAYOUTS, v);

/**
 * Bố cục "smart" (ghép thông minh, collage.ts): 2–9 ảnh, vị trí ô tính từ tỉ lệ thật của ảnh và lưu trong `boxes` của slide.
 * Thiếu `boxes` (một ảnh đã bị xóa) thì tính lại lúc vẽ (smartGroup).
 */
export type SlideLayout = GroupLayout | "smart";
export const SMART_LABEL = { vi: "Ghép thông minh", en: "Smart collage" };
/** Màn chiếu 16:9 */
export const SCREEN_RATIO = 16 / 9;
/** Kiểu thẻ của slide ghép thông minh; bỏ trống = lưới */
export type SmartCard = Exclude<CollageKind, "grid">;

/** Ô và kiểu thẻ của một slide ghép thông minh, xếp theo thứ tự `photoIds` */
export function smartGroup(photos: CollagePhoto[], boxes?: Box[], card?: SmartCard): { boxes: Box[]; card?: SmartCard } {
  if (boxes?.length === photos.length) return { boxes, card };
  // Cùng một ảnh đặt hai lần vẫn đúng ô: tính theo số thứ tự, không theo id
  const a = pageLayouts(photos.map((p, i) => ({ ...p, id: String(i) })), SCREEN_RATIO, 1)[0];
  return { boxes: photos.map((_, i) => a.boxes[a.ids.indexOf(String(i))]) };
}

/** Slide từ một gợi ý bố cục */
export const smartSlide = (a: { ids: string[]; boxes: Box[]; kind: CollageKind }) =>
  ({ kind: "group", layout: "smart", photoIds: a.ids, boxes: a.boxes, ...(a.kind !== "grid" && { card: a.kind }) }) as const;

/**
 * Tự ghép cả buổi chiếu: mỗi đoạn slide ảnh liền nhau được chia lại thành trang 1–5 ảnh; trang chữ và slide thiết kế giữ nguyên
 * chỗ. Ảnh đứng một mình vẫn là slide ảnh thường (phủ kín màn hoặc đặt giữa nền mờ).
 */
export function autoCompose(items: SlideItem[], ratioOf: (id: string) => number | undefined): SlideItem[] {
  const out: SlideItem[] = [];
  let run: string[] = [];
  const flush = () => {
    const shots = [...new Set(run)].flatMap((id) => {
      const ratio = ratioOf(id);
      return ratio ? [{ id, ratio }] : [];
    });
    run = [];
    for (const p of autoPages(shots, SCREEN_RATIO)) out.push(p.ids.length === 1 ? { kind: "photo", photoId: p.ids[0] } : smartSlide(p));
  };
  for (const it of items) {
    if (it.kind === "photo") run.push(it.photoId);
    else if (it.kind === "group") run.push(...it.photoIds);
    else {
      flush();
      out.push(it);
    }
  }
  flush();
  return out;
}

/** Khung viền mảnh vẽ bằng 4 dải gradient (không ảnh): `inset` % chiều ngang, chiều dọc tự quy đổi cho màn 16:9 để lề đều */
function frameLines(color: string, inset: number, px = 1.5): string {
  const iy = Math.round(((inset * 16) / 9) * 10) / 10;
  const g = `linear-gradient(${color}, ${color})`;
  return [
    `${g} center top ${iy}% / ${100 - 2 * inset}% ${px}px no-repeat`,
    `${g} center bottom ${iy}% / ${100 - 2 * inset}% ${px}px no-repeat`,
    `${g} left ${inset}% center / ${px}px ${100 - 2 * iy}% no-repeat`,
    `${g} right ${inset}% center / ${px}px ${100 - 2 * iy}% no-repeat`,
  ].join(", ");
}
/** Khung đôi: một đường đậm, một đường mờ bên trong */
const doubleFrame = (color: string, faint: string) => `${frameLines(color, 3, 2)}, ${frameLines(faint, 4.4, 1)}`;
/** Họa tiết SVG lặp (tim, sao, hoa, hình khối): data URI, không tải file */
const svgTile = (svg: string, size: number, base: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 ${size} ${size}'>${svg}</svg>`)}") 0 0 / ${size}px ${size}px, ${base}`;
const HEART = (x: number, y: number, s: number, c: string) =>
  `<path transform='translate(${x} ${y}) scale(${s})' fill='${c}' d='M10 18C4 13 0 9.6 0 5.5 0 2.4 2.4 0 5.3 0 7.2 0 9 1 10 2.6 11 1 12.8 0 14.7 0 17.6 0 20 2.4 20 5.5 20 9.6 16 13 10 18z'/>`;
const STAR = (x: number, y: number, s: number, c: string) =>
  `<path transform='translate(${x} ${y}) scale(${s})' fill='${c}' d='M10 0l2.9 6.6 7.1.6-5.4 4.7 1.7 7.1L10 15.3 3.7 19l1.7-7.1L0 7.2l7.1-.6z'/>`;
const FLOWER = (x: number, y: number, c: string, mid: string) =>
  `<g transform='translate(${x} ${y})'>${[0, 72, 144, 216, 288].map((a) => `<ellipse rx='4' ry='7' cy='-7' fill='${c}' transform='rotate(${a})'/>`).join("")}<circle r='3.2' fill='${mid}'/></g>`;

/** Bầu trời sao: chấm sáng cố định (không ngẫu nhiên, hai lần vẽ giống nhau) */
const STARS = Array.from({ length: 36 }, (_, i) => {
  const x = (i * 37.3 + 11) % 100;
  const y = (i * 61.7 + 7) % 100;
  const r = i % 5 === 0 ? 2.2 : i % 2 ? 1.2 : 1.6;
  return `radial-gradient(${r}px ${r}px at ${x.toFixed(1)}% ${y.toFixed(1)}%, rgb(255 248 230 / ${i % 3 ? 0.75 : 1}), transparent)`;
}).join(", ");
const GOLD_BOKEH = [
  [12, 22, 9], [28, 70, 6], [46, 30, 5], [63, 78, 8], [78, 18, 7], [88, 58, 10], [36, 50, 4], [70, 45, 4],
]
  .map(([x, y, r]) => `radial-gradient(circle at ${x}% ${y}%, rgb(236 198 120 / 0.42), rgb(236 198 120 / 0.12) ${r - 2}%, transparent ${r}%)`)
  .join(", ");

/**
 * Nền slide. `css`: giá trị background; null = ảnh (ảnh làm mờ / ảnh rõ). `dark`: nền tối (chữ mặc định sáng màu).
 * Họa tiết vẽ bằng gradient CSS, không tải ảnh.
 */
export const SLIDE_BGS = {
  blur: { vi: "Ảnh làm mờ", en: "Blurred photo", css: null, dark: true, group: "photo" },
  photo: { vi: "Ảnh rõ, tối nhẹ", en: "Photo, dimmed", css: null, dark: true, group: "photo" },
  ink: { vi: "Đen mực", en: "Ink", css: "#0f0c0b", dark: true, group: "solid" },
  navy: { vi: "Xanh đêm", en: "Midnight", css: "#16233a", dark: true, group: "solid" },
  wine: { vi: "Đỏ rượu", en: "Wine", css: "#43121d", dark: true, group: "solid" },
  forest: { vi: "Xanh rêu", en: "Forest", css: "#1f2e25", dark: true, group: "solid" },
  ivory: { vi: "Trắng ngà", en: "Ivory", css: "#f7f1e8", dark: false, group: "solid" },
  blush: { vi: "Hồng phấn", en: "Blush", css: "#f4dcd6", dark: false, group: "solid" },
  sage: { vi: "Xanh xô thơm", en: "Sage", css: "#d5ddcb", dark: false, group: "solid" },
  champagne: { vi: "Sâm panh", en: "Champagne", css: "#ecdcc3", dark: false, group: "solid" },
  dusk: { vi: "Hoàng hôn", en: "Dusk", css: "linear-gradient(135deg, #2b1a2f, #7a3b4e 55%, #e2a07a)", dark: true, group: "gradient" },
  roseGold: { vi: "Vàng hồng", en: "Rose gold", css: "linear-gradient(135deg, #f8dfd2, #d9a691 50%, #a8695b)", dark: false, group: "gradient" },
  aurora: { vi: "Cực quang", en: "Aurora", css: "linear-gradient(135deg, #0f2027, #203a43 50%, #2c5364)", dark: true, group: "gradient" },
  peach: { vi: "Đào sáng", en: "Peach glow", css: "radial-gradient(circle at 30% 20%, #fff4ee, #f6cfc2 55%, #e4a597)", dark: false, group: "gradient" },
  lilac: { vi: "Tím oải hương", en: "Lilac", css: "linear-gradient(160deg, #f3ecf8, #d9c8ea 55%, #a993c4)", dark: false, group: "gradient" },
  gold: { vi: "Ánh vàng", en: "Gold light", css: "radial-gradient(ellipse at 50% 30%, #4a3a22, #1a140c 70%)", dark: true, group: "gradient" },
  linen: { vi: "Vải lanh", en: "Linen", css: "repeating-linear-gradient(0deg, rgb(120 100 80 / 0.05) 0 1px, transparent 1px 4px), repeating-linear-gradient(90deg, rgb(120 100 80 / 0.05) 0 1px, transparent 1px 4px), #f2ebe0", dark: false, group: "pattern" },
  dots: { vi: "Chấm bi", en: "Polka dots", css: "radial-gradient(#d6b49a 1.2px, transparent 1.6px) 0 0 / 22px 22px, #f8f1ea", dark: false, group: "pattern" },
  stripes: { vi: "Sọc mảnh", en: "Pinstripes", css: "repeating-linear-gradient(115deg, rgb(255 255 255 / 0.05) 0 2px, transparent 2px 14px), #2a1f1b", dark: true, group: "pattern" },
  grid: { vi: "Ô lưới giấy", en: "Paper grid", css: "linear-gradient(rgb(160 130 110 / 0.18) 1px, transparent 1px) 0 0 / 28px 28px, linear-gradient(90deg, rgb(160 130 110 / 0.18) 1px, transparent 1px) 0 0 / 28px 28px, #fbf7f1", dark: false, group: "pattern" },
  marble: { vi: "Cẩm thạch", en: "Marble", css: "radial-gradient(ellipse at 20% 30%, rgb(255 255 255 / 0.9), transparent 60%), radial-gradient(ellipse at 80% 70%, rgb(220 210 200 / 0.8), transparent 55%), linear-gradient(120deg, #efe9e2, #d9d0c6)", dark: false, group: "pattern" },
  velvet: { vi: "Nhung đỏ", en: "Red velvet", css: "radial-gradient(ellipse at 50% 40%, #7a1f2b, #2b080d 75%)", dark: true, group: "pattern" },
  // Sang trọng: ánh kim, đá, lụa, nhung, khung viền vàng
  goldFoil: { vi: "Lá vàng kim", en: "Gold foil", css: "linear-gradient(120deg, #8a6a2f, #e9cf8a 22%, #a8823c 42%, #f6e5ae 62%, #9c7535 82%, #e3c47e)", dark: false, group: "luxury" },
  blackGold: { vi: "Đen viền vàng", en: "Black & gold", css: `${doubleFrame("#c9a45c", "rgb(201 164 92 / 0.5)")}, radial-gradient(ellipse at 50% 40%, #2a2418, #0b0907 72%)`, dark: true, group: "luxury" },
  emerald: { vi: "Lục bảo viền vàng", en: "Emerald & gold", css: `${doubleFrame("#d4b06a", "rgb(212 176 106 / 0.45)")}, radial-gradient(ellipse at 50% 35%, #145a43, #062017 75%)`, dark: true, group: "luxury" },
  royal: { vi: "Xanh hoàng gia", en: "Royal navy", css: `${doubleFrame("#d8b874", "rgb(216 184 116 / 0.45)")}, radial-gradient(ellipse at 50% 35%, #1e3560, #0a1428 75%)`, dark: true, group: "luxury" },
  bordeaux: { vi: "Đỏ Bordeaux viền vàng", en: "Bordeaux & gold", css: `${doubleFrame("#d6ad6a", "rgb(214 173 106 / 0.45)")}, radial-gradient(ellipse at 50% 38%, #6e1a2c, #22060d 75%)`, dark: true, group: "luxury" },
  ivoryGold: { vi: "Ngà viền vàng", en: "Ivory & gold", css: `${doubleFrame("#b8925a", "rgb(184 146 90 / 0.45)")}, radial-gradient(ellipse at 50% 40%, #fffaf1, #f1e6d3 80%)`, dark: false, group: "luxury" },
  blushGold: { vi: "Hồng phấn viền vàng", en: "Blush & gold", css: `${doubleFrame("#c39a63", "rgb(195 154 99 / 0.45)")}, radial-gradient(ellipse at 50% 40%, #fdf1ee, #f0d3cc 80%)`, dark: false, group: "luxury" },
  pearl: { vi: "Ngọc trai", en: "Pearl", css: "linear-gradient(120deg, rgb(255 222 232 / 0.35), rgb(214 232 255 / 0.3) 45%, rgb(255 242 214 / 0.35)), radial-gradient(ellipse at 30% 20%, #ffffff, #f2ede7 40%, #e2d9cf 75%, #d3c6b8)", dark: false, group: "luxury" },
  silk: { vi: "Lụa sâm panh", en: "Champagne silk", css: "linear-gradient(115deg, #e9d9ba 0%, #faf2e2 18%, #e0c99f 36%, #f7ecd6 54%, #d9bf93 72%, #f4e7cd 90%, #e6d3ae)", dark: false, group: "luxury" },
  roseMarble: { vi: "Cẩm thạch hồng", en: "Rose marble", css: "linear-gradient(118deg, transparent 38%, rgb(196 140 138 / 0.28) 39.5%, transparent 41.5%), linear-gradient(32deg, transparent 58%, rgb(196 140 138 / 0.2) 59.2%, transparent 60.8%), linear-gradient(160deg, transparent 70%, rgb(201 164 92 / 0.35) 70.6%, transparent 71.4%), radial-gradient(ellipse at 25% 30%, #fffaf8, transparent 60%), linear-gradient(135deg, #f6e8e4, #ead2cc)", dark: false, group: "luxury" },
  blackMarble: { vi: "Cẩm thạch đen vân vàng", en: "Black marble", css: "linear-gradient(118deg, transparent 36%, rgb(214 176 106 / 0.55) 36.6%, transparent 37.6%), linear-gradient(28deg, transparent 62%, rgb(214 176 106 / 0.35) 62.5%, transparent 63.3%), linear-gradient(150deg, transparent 20%, rgb(255 255 255 / 0.08) 21%, transparent 24%), radial-gradient(ellipse at 70% 30%, #2b2826, #0d0c0b 75%)", dark: true, group: "luxury" },
  artDeco: { vi: "Art Deco vàng đen", en: "Art Deco", css: "radial-gradient(circle at 50% 100%, transparent 30%, rgb(201 164 92 / 0.55) 31% 33%, transparent 34% 50%, rgb(201 164 92 / 0.4) 51% 53%, transparent 54% 70%, rgb(201 164 92 / 0.28) 71% 73%, transparent 74%) 0 0 / 64px 32px, #121010", dark: true, group: "luxury" },
  damask: { vi: "Lưới kim cương đỏ", en: "Diamond lattice", css: "repeating-linear-gradient(45deg, rgb(214 173 106 / 0.2) 0 1px, transparent 1px 26px), repeating-linear-gradient(-45deg, rgb(214 173 106 / 0.2) 0 1px, transparent 1px 26px), radial-gradient(ellipse at 50% 40%, #5c1424, #22060d 78%)", dark: true, group: "luxury" },
  starry: { vi: "Trời sao", en: "Starry night", css: `${STARS}, radial-gradient(ellipse at 50% 110%, #2c3d6e, #0d1330 55%, #05070f)`, dark: true, group: "luxury" },
  goldBokeh: { vi: "Đốm vàng lung linh", en: "Golden bokeh", css: `${GOLD_BOKEH}, radial-gradient(ellipse at 50% 50%, #2a2115, #0c0906 80%)`, dark: true, group: "luxury" },
  champagneGlow: { vi: "Ánh sâm panh", en: "Champagne glow", css: "radial-gradient(ellipse at 50% 35%, #fff9ee, #f2e0c0 45%, #d8b98a 90%)", dark: false, group: "luxury" },
  // Tươi trẻ: chuyển màu rực, năng động
  coral: { vi: "San hô", en: "Coral", css: "linear-gradient(135deg, #ff9a8b, #ff6a88 55%, #ff99ac)", dark: true, group: "fresh" },
  sunset: { vi: "Cam rực", en: "Sunset orange", css: "linear-gradient(135deg, #f83600, #f9d423)", dark: true, group: "fresh" },
  mango: { vi: "Xoài chín", en: "Mango", css: "linear-gradient(135deg, #ffe259, #ffa751)", dark: false, group: "fresh" },
  mint: { vi: "Bạc hà", en: "Mint", css: "linear-gradient(135deg, #43e97b, #38f9d7)", dark: false, group: "fresh" },
  lime: { vi: "Chanh xanh", en: "Lime", css: "linear-gradient(135deg, #d4fc79, #96e6a1)", dark: false, group: "fresh" },
  sky: { vi: "Trời xanh", en: "Sky", css: "linear-gradient(135deg, #89f7fe, #66a6ff)", dark: false, group: "fresh" },
  ocean: { vi: "Biển xanh", en: "Ocean", css: "linear-gradient(135deg, #2193b0, #6dd5ed)", dark: true, group: "fresh" },
  tropical: { vi: "Nhiệt đới", en: "Tropical", css: "linear-gradient(135deg, #f093fb, #f5576c)", dark: true, group: "fresh" },
  berry: { vi: "Tím mọng", en: "Berry", css: "linear-gradient(135deg, #8e2de2, #4a00e0)", dark: true, group: "fresh" },
  candy: { vi: "Kẹo ngọt", en: "Candy", css: "linear-gradient(135deg, #ff6fd8, #3813c2)", dark: true, group: "fresh" },
  watermelon: { vi: "Dưa hấu", en: "Watermelon", css: "linear-gradient(135deg, #ff5f6d, #ffc371)", dark: true, group: "fresh" },
  lagoon: { vi: "Đầm xanh", en: "Lagoon", css: "linear-gradient(135deg, #00c6ff, #0072ff)", dark: true, group: "fresh" },
  neon: { vi: "Đèn neon", en: "Neon night", css: "radial-gradient(circle at 20% 25%, rgb(255 0 204 / 0.55), transparent 40%), radial-gradient(circle at 80% 75%, rgb(51 102 255 / 0.6), transparent 42%), radial-gradient(circle at 70% 15%, rgb(0 255 200 / 0.3), transparent 35%), #0f0c29", dark: true, group: "fresh" },
  rainbow: { vi: "Cầu vồng", en: "Rainbow", css: "linear-gradient(120deg, #ffb3ba, #ffdfba 20%, #ffffba 40%, #baffc9 60%, #bae1ff 80%, #e0c3fc)", dark: false, group: "fresh" },
  // Pastel: nhẹ nhàng, ngọt ngào
  pastelPink: { vi: "Hồng kẹo", en: "Candy pink", css: "#ffd6e0", dark: false, group: "pastel" },
  pastelMint: { vi: "Xanh mint", en: "Pastel mint", css: "#c9f2e3", dark: false, group: "pastel" },
  pastelSky: { vi: "Xanh baby", en: "Baby blue", css: "#cfe6ff", dark: false, group: "pastel" },
  pastelLemon: { vi: "Vàng chanh", en: "Lemon", css: "#fff4bd", dark: false, group: "pastel" },
  pastelLilac: { vi: "Tím pastel", en: "Lilac", css: "#e6dcff", dark: false, group: "pastel" },
  pastelPeach: { vi: "Cam đào", en: "Peach", css: "#ffdcc7", dark: false, group: "pastel" },
  cottonCandy: { vi: "Kẹo bông", en: "Cotton candy", css: "linear-gradient(135deg, #fbc2eb, #a6c1ee)", dark: false, group: "pastel" },
  dreamy: { vi: "Mộng mơ", en: "Dreamy", css: "radial-gradient(circle at 15% 20%, #ffd6e8, transparent 45%), radial-gradient(circle at 85% 30%, #d4e4ff, transparent 45%), radial-gradient(circle at 50% 90%, #fff1c9, transparent 50%), #fdf7fb", dark: false, group: "pastel" },
  peachSky: { vi: "Đào và trời", en: "Peach sky", css: "linear-gradient(180deg, #ffecd2, #fcb69f 55%, #c9d6ff)", dark: false, group: "pastel" },
  seafoam: { vi: "Bọt biển", en: "Seafoam", css: "linear-gradient(135deg, #e0f7fa, #b2ebf2 50%, #fce4ec)", dark: false, group: "pastel" },
  // Họa tiết vui: tim, sao, hoa, kẻ caro, sọc kẹo
  hearts: { vi: "Tim nhỏ", en: "Little hearts", css: svgTile(HEART(6, 8, 1, "#ff8fab") + HEART(34, 36, 0.8, "#ffc2d1"), 56, "#fff0f4"), dark: false, group: "fun" },
  starsGold: { vi: "Sao vàng đêm xanh", en: "Gold stars", css: svgTile(STAR(8, 8, 0.9, "#ffd166") + STAR(38, 34, 0.6, "#ffe9a8"), 60, "#1b2a55"), dark: true, group: "fun" },
  flowers: { vi: "Hoa nhí", en: "Ditsy flowers", css: svgTile(FLOWER(16, 16, "#ffb3c6", "#ffd166") + FLOWER(48, 46, "#bde0fe", "#ffffff"), 64, "#f1fbf6"), dark: false, group: "fun" },
  memphis: { vi: "Hình khối vui", en: "Memphis", css: svgTile("<circle cx='12' cy='14' r='6' fill='#ff8fab'/><path d='M44 8l9 15H35z' fill='#4cc9f0'/><path d='M14 50q6-8 12 0t12 0' stroke='#ffb703' stroke-width='3' fill='none' stroke-linecap='round'/><rect x='46' y='44' width='10' height='10' fill='#80ed99' transform='rotate(20 51 49)'/>", 70, "#fffaf0"), dark: false, group: "fun" },
  checker: { vi: "Caro hồng", en: "Pink checks", css: "conic-gradient(#ffd6e0 25%, #ffffff 0 50%, #ffd6e0 0 75%, #ffffff 0) 0 0 / 44px 44px", dark: false, group: "fun" },
  gingham: { vi: "Kẻ ô picnic", en: "Gingham", css: "repeating-linear-gradient(0deg, rgb(255 107 107 / 0.22) 0 14px, transparent 14px 28px), repeating-linear-gradient(90deg, rgb(255 107 107 / 0.22) 0 14px, transparent 14px 28px), #ffffff", dark: false, group: "fun" },
  candyStripes: { vi: "Sọc kẹo", en: "Candy stripes", css: "repeating-linear-gradient(45deg, #ffc8dd 0 18px, #ffffff 18px 36px)", dark: false, group: "fun" },
  zigzag: { vi: "Ziczac xanh", en: "Zigzag", css: "linear-gradient(135deg, #a0e7e5 25%, transparent 25%) -16px 0 / 32px 32px, linear-gradient(225deg, #a0e7e5 25%, transparent 25%) -16px 0 / 32px 32px, linear-gradient(315deg, #a0e7e5 25%, transparent 25%) 0 0 / 32px 32px, linear-gradient(45deg, #a0e7e5 25%, transparent 25%) 0 0 / 32px 32px, #ffffff", dark: false, group: "fun" },
  sunburst: { vi: "Tia nắng", en: "Sunburst", css: "repeating-conic-gradient(from 0deg at 50% 65%, #ffd166 0 9deg, #ffb703 9deg 18deg)", dark: false, group: "fun" },
  bubbles: { vi: "Bong bóng", en: "Bubbles", css: "radial-gradient(circle at 15% 25%, #ffadad 0 6%, transparent 6.4%), radial-gradient(circle at 78% 20%, #a0c4ff 0 9%, transparent 9.4%), radial-gradient(circle at 60% 72%, #caffbf 0 7%, transparent 7.4%), radial-gradient(circle at 28% 80%, #ffd6a5 0 5%, transparent 5.4%), radial-gradient(circle at 92% 82%, #bdb2ff 0 4%, transparent 4.4%), #fffdf7", dark: false, group: "fun" },
  confettiDots: { vi: "Chấm hoa giấy", en: "Confetti dots", css: svgTile("<circle cx='8' cy='10' r='3' fill='#ff595e'/><circle cx='34' cy='6' r='2.5' fill='#ffca3a'/><circle cx='24' cy='30' r='3' fill='#8ac926'/><circle cx='46' cy='38' r='2.5' fill='#1982c4'/><circle cx='10' cy='46' r='2.5' fill='#6a4c93'/>", 54, "#ffffff"), dark: false, group: "fun" },
} as const satisfies Record<string, Label & { css: string | null; dark: boolean; group: string }>;
export type SlideBg = keyof typeof SLIDE_BGS;
export const SLIDE_BG_KEYS = Object.keys(SLIDE_BGS) as SlideBg[];
export const isBg = (v: unknown): v is SlideBg => has(SLIDE_BGS, v);
export const BG_GROUPS: { key: string; vi: string; en: string }[] = [
  { key: "photo", vi: "Ảnh", en: "Photo" },
  { key: "solid", vi: "Màu trơn", en: "Solid" },
  { key: "gradient", vi: "Chuyển màu", en: "Gradient" },
  { key: "pattern", vi: "Họa tiết", en: "Pattern" },
  { key: "luxury", vi: "Sang trọng", en: "Luxury" },
  { key: "fresh", vi: "Tươi trẻ", en: "Fresh & bright" },
  { key: "pastel", vi: "Pastel", en: "Pastel" },
  { key: "fun", vi: "Họa tiết vui", en: "Playful patterns" },
];

/**
 * Chỉnh ảnh ngay trên slideshow, không đụng ảnh gốc: chọn phần ảnh hiện trong khung (px, py = điểm lấy nét, %), phóng to,
 * bộ lọc màu, sáng / tương phản / độ rực, lật ngang, viền tối. Vẽ bằng CSS (object-position, `scale`, filter) trong SlideView.
 */
export const PHOTO_FILTERS = {
  none: { vi: "Gốc", en: "Original", css: "" },
  warm: { vi: "Ấm áp", en: "Warm", css: "sepia(0.22) saturate(1.15) hue-rotate(-6deg)" },
  cool: { vi: "Mát lạnh", en: "Cool", css: "saturate(0.95) hue-rotate(12deg) brightness(1.03)" },
  golden: { vi: "Nắng vàng", en: "Golden hour", css: "sepia(0.35) saturate(1.3) brightness(1.04) contrast(1.05)" },
  rose: { vi: "Hồng nhẹ", en: "Rosy", css: "sepia(0.15) saturate(1.2) hue-rotate(-14deg) brightness(1.04)" },
  vivid: { vi: "Rực rỡ", en: "Vivid", css: "saturate(1.45) contrast(1.08)" },
  soft: { vi: "Mềm mại", en: "Soft", css: "brightness(1.08) contrast(0.9) saturate(0.9)" },
  fade: { vi: "Phai màu", en: "Faded", css: "contrast(0.82) brightness(1.1) saturate(0.75)" },
  film: { vi: "Phim cũ", en: "Film", css: "sepia(0.25) contrast(1.1) saturate(0.85) brightness(0.98)" },
  vintage: { vi: "Hoài cổ", en: "Vintage", css: "sepia(0.55) contrast(0.95) brightness(1.02) saturate(0.8)" },
  bw: { vi: "Đen trắng", en: "Black & white", css: "grayscale(1) contrast(1.08)" },
  noir: { vi: "Đen trắng đậm", en: "Noir", css: "grayscale(1) contrast(1.4) brightness(0.92)" },
} as const;
export type PhotoFilter = keyof typeof PHOTO_FILTERS;
export const isPhotoFilter = (v: unknown): v is PhotoFilter => has(PHOTO_FILTERS, v);

/** Chỉnh ảnh: mọi trường bỏ trống = như ảnh gốc */
export type PhotoAdjust = {
  /** Phóng to 1–3 */
  zoom?: number;
  /** Điểm lấy nét (0–100 %): phần ảnh giữ lại khi khung cắt bớt */
  px?: number;
  py?: number;
  filter?: PhotoFilter;
  /** -50…50 (%) */
  bright?: number;
  contrast?: number;
  sat?: number;
  flip?: boolean;
  vignette?: boolean;
};

/** Làm sạch chỉnh ảnh; undefined nếu không chỉnh gì */
export function readAdjust(raw: unknown): PhotoAdjust | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const a = raw as Record<string, unknown>;
  const n = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v)) * 100) / 100 : d);
  const out: PhotoAdjust = {
    ...(n(a.zoom, 1, 3, 1) !== 1 && { zoom: n(a.zoom, 1, 3, 1) }),
    ...(n(a.px, 0, 100, 50) !== 50 && { px: n(a.px, 0, 100, 50) }),
    ...(n(a.py, 0, 100, 50) !== 50 && { py: n(a.py, 0, 100, 50) }),
    ...(isPhotoFilter(a.filter) && a.filter !== "none" && { filter: a.filter }),
    ...(n(a.bright, -50, 50, 0) !== 0 && { bright: n(a.bright, -50, 50, 0) }),
    ...(n(a.contrast, -50, 50, 0) !== 0 && { contrast: n(a.contrast, -50, 50, 0) }),
    ...(n(a.sat, -50, 50, 0) !== 0 && { sat: n(a.sat, -50, 50, 0) }),
    ...(a.flip === true && { flip: true }),
    ...(a.vignette === true && { vignette: true }),
  };
  return Object.keys(out).length ? out : undefined;
}

/** Chuỗi CSS filter của một lần chỉnh ảnh ("" = không lọc) */
export function adjustFilter(a: PhotoAdjust | undefined): string {
  if (!a) return "";
  const parts: string[] = [];
  if (a.filter) parts.push(PHOTO_FILTERS[a.filter].css);
  if (a.bright) parts.push(`brightness(${1 + a.bright / 100})`);
  if (a.contrast) parts.push(`contrast(${1 + a.contrast / 100})`);
  if (a.sat) parts.push(`saturate(${1 + a.sat / 100})`);
  return parts.join(" ");
}

/** Hạt bay trên slide (lớp `.ss-pt-<key>`); tắt khi giảm chuyển động và trên màn cảm ứng */
export const SLIDE_PARTICLES = {
  none: { vi: "Không", en: "None" },
  hearts: { vi: "Tim bay", en: "Hearts" },
  petals: { vi: "Cánh hoa rơi", en: "Petals" },
  sparkles: { vi: "Lấp lánh", en: "Sparkles" },
  snow: { vi: "Tuyết", en: "Snow" },
  bokeh: { vi: "Đốm sáng", en: "Bokeh" },
  confetti: { vi: "Hoa giấy", en: "Confetti" },
} as const;
export type SlideParticles = keyof typeof SLIDE_PARTICLES;
export const isParticles = (v: unknown): v is SlideParticles => has(SLIDE_PARTICLES, v);

/** Chuyển động chậm của ảnh trong lúc slide đứng (lớp `.ss-mo-<key>`); "auto" = mỗi ảnh trôi một hướng như cũ */
export const SLIDE_MOTIONS = {
  auto: { vi: "Tự động", en: "Auto" },
  none: { vi: "Đứng yên", en: "Still" },
  zoomIn: { vi: "Phóng vào chậm", en: "Slow zoom in" },
  zoomOut: { vi: "Lùi ra chậm", en: "Slow zoom out" },
  panLeft: { vi: "Lia sang trái", en: "Pan left" },
  panRight: { vi: "Lia sang phải", en: "Pan right" },
  panUp: { vi: "Lia lên", en: "Pan up" },
  panDown: { vi: "Lia xuống", en: "Pan down" },
  tilt: { vi: "Nghiêng nhẹ", en: "Tilt" },
  breathe: { vi: "Phập phồng", en: "Breathe" },
} as const;
export type SlideMotion = keyof typeof SLIDE_MOTIONS;
export const isMotion = (v: unknown): v is SlideMotion => has(SLIDE_MOTIONS, v);

/** Hiệu ứng hiện ra của từng chữ / ảnh trên slide thiết kế (lớp `.ss-an-<key>`) */
export const EL_ANIMS = {
  fade: { vi: "Hiện dần", en: "Fade in" },
  rise: { vi: "Bay lên", en: "Rise" },
  drop: { vi: "Rơi xuống", en: "Drop" },
  left: { vi: "Trượt từ trái", en: "From left" },
  right: { vi: "Trượt từ phải", en: "From right" },
  zoom: { vi: "Phóng ra", en: "Pop" },
  blur: { vi: "Từ nhòe đến rõ", en: "Unblur" },
  spread: { vi: "Giãn chữ", en: "Letter spread" },
  swing: { vi: "Đung đưa", en: "Swing in" },
  flip: { vi: "Lật 3D", en: "3D flip" },
  spin: { vi: "Xoay tròn", en: "Spin in" },
  bounce: { vi: "Nảy lên", en: "Bounce" },
  unfold: { vi: "Mở rèm", en: "Unfold" },
  none: { vi: "Không", en: "None" },
} as const;
export type ElAnim = keyof typeof EL_ANIMS;
export const isElAnim = (v: unknown): v is ElAnim => has(EL_ANIMS, v);
/** Hiệu ứng dùng được cho từng ô ảnh của slide nhiều ảnh (bỏ kiểu chỉ hợp với chữ) */
export const CELL_ANIM_KEYS = (Object.keys(EL_ANIMS) as ElAnim[]).filter((k) => k !== "spread" && k !== "none");
/** Nhịp hiện các ô của slide nhiều ảnh (giây giữa hai ô liên tiếp); bỏ trống = 0.22 */
export const CELL_STAGGERS = [
  { secs: 0.22, vi: "Lần lượt nhanh", en: "Quick sequence" },
  { secs: 0.6, vi: "Lần lượt vừa", en: "Steady sequence" },
  { secs: 1.2, vi: "Từng ảnh một", en: "One by one" },
  { secs: 2, vi: "Thật chậm", en: "Very slow" },
  { secs: 0, vi: "Cùng lúc", en: "All together" },
] as const;
export const DEFAULT_STAGGER = 0.22;

/** Khung ảnh trên slide thiết kế (lớp `.ss-fr-<key>`) */
export const PHOTO_FRAMES = {
  none: { vi: "Không khung", en: "No frame" },
  rounded: { vi: "Bo góc", en: "Rounded" },
  polaroid: { vi: "Polaroid", en: "Polaroid" },
  border: { vi: "Viền trắng", en: "White border" },
  circle: { vi: "Tròn", en: "Circle" },
  arch: { vi: "Vòm", en: "Arch" },
  heart: { vi: "Trái tim", en: "Heart" },
  film: { vi: "Phim", en: "Film" },
} as const;
export type PhotoFrame = keyof typeof PHOTO_FRAMES;
export const isFrame = (v: unknown): v is PhotoFrame => has(PHOTO_FRAMES, v);

/** Font chữ (tên khớp src/app/slideshow/fonts.ts; mọi font có dấu tiếng Việt) */
export const SLIDE_FONTS = {
  playfair: { vi: "Playfair (có chân, sang)", en: "Playfair" },
  cormorant: { vi: "Cormorant (cổ điển)", en: "Cormorant" },
  prata: { vi: "Prata (tiêu đề)", en: "Prata" },
  garamond: { vi: "Garamond", en: "Garamond" },
  greatVibes: { vi: "Great Vibes (viết tay)", en: "Great Vibes" },
  dancing: { vi: "Dancing (viết tay vui)", en: "Dancing Script" },
  pinyon: { vi: "Pinyon (thư pháp)", en: "Pinyon Script" },
  alexBrush: { vi: "Alex Brush (bút lông)", en: "Alex Brush" },
  allura: { vi: "Allura", en: "Allura" },
  patrickHand: { vi: "Patrick Hand (nét tay)", en: "Patrick Hand" },
  montserrat: { vi: "Montserrat (hiện đại)", en: "Montserrat" },
  josefin: { vi: "Josefin (thanh mảnh)", en: "Josefin Sans" },
  quicksand: { vi: "Quicksand (tròn mềm)", en: "Quicksand" },
  beVietnam: { vi: "Be Vietnam (gọn)", en: "Be Vietnam" },
} as const;
export type SlideFont = keyof typeof SLIDE_FONTS;
export const isFont = (v: unknown): v is SlideFont => has(SLIDE_FONTS, v);

/** Bảng màu gợi ý cho chữ (ô màu tự chọn vẫn nhận mọi mã #rrggbb) */
export const TEXT_COLORS = ["#ffffff", "#fbf3ea", "#f3d9c1", "#e3bc9c", "#c99a6b", "#b8860b", "#e11d48", "#9f1239", "#7c2d12", "#3b2f2a", "#1c1917", "#1e3a5f", "#3f5a40", "#6b4c8a"];
const HEX = /^#[0-9a-fA-F]{6}$/;

/** Thời gian riêng của một slide (giây); bỏ trống = theo "Mỗi ảnh" của cả slideshow */
export const SLIDE_SECS = [3, 4, 5, 7, 10, 12, 15, 20, 30] as const;
const isSecs = (v: unknown): v is number => typeof v === "number" && (SLIDE_SECS as readonly number[]).includes(v);

export const CAPTION_MAX = 120;
export const TEXT_TITLE_MAX = 80;
export const TEXT_SUB_MAX = 160;
export const EL_TEXT_MAX = 300;
/** Trang chữ + slide thiết kế tối đa (ngoài ảnh) */
export const MAX_TEXT_SLIDES = 60;
/** Phần tử tối đa trên một slide thiết kế */
export const MAX_ELEMENTS = 16;

/** Nền, hạt bay, chuyển động ảnh: dùng chung cho mọi loại slide (bỏ trống = mặc định của loại đó) */
export type SlideLookExtras = { bg?: SlideBg; bgPhotoId?: string; particles?: SlideParticles; motion?: SlideMotion };

/** Phần tử của slide thiết kế; x, y, w, h theo % của slide 16:9; size chữ theo % chiều cao slide */
export type DesignPhotoEl = {
  t: "photo";
  photoId?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rot?: number;
  frame?: PhotoFrame;
  motion?: SlideMotion;
  anim?: ElAnim;
  delay?: number;
  adj?: PhotoAdjust;
};
export type DesignTextEl = {
  t: "text";
  text: string;
  x: number;
  y: number;
  w: number;
  size: number;
  font: SlideFont;
  color: string;
  align?: "left" | "center" | "right";
  rot?: number;
  bold?: boolean;
  italic?: boolean;
  upper?: boolean;
  shadow?: boolean;
  /** Giãn chữ, em/100 */
  spacing?: number;
  anim?: ElAnim;
  delay?: number;
};
/** Vật trang trí (ảnh thật tách nền: hoa, nhẫn, nến…); chiều cao theo đúng tỉ lệ ảnh */
export type DesignDecoEl = {
  t: "deco";
  deco: DecorId;
  x: number;
  y: number;
  w: number;
  rot?: number;
  /** Lật ngang */
  flip?: boolean;
  /** Độ đậm 10–100 (%), bỏ trống = 100 */
  opacity?: number;
  /** Bóng đổ nhẹ cho nổi trên nền */
  shadow?: boolean;
  anim?: ElAnim;
  delay?: number;
};
export type DesignEl = DesignPhotoEl | DesignTextEl | DesignDecoEl;

/** fx bỏ trống = theo hiệu ứng mặc định của cả slideshow */
export type SlideItem =
  | ({ kind: "photo"; photoId: string; fx?: SlideFx; look?: SlideLook; caption?: string; secs?: number; adj?: PhotoAdjust } & SlideLookExtras)
  | ({
      kind: "group";
      layout: SlideLayout;
      photoIds: string[];
      /** Chỉ bố cục "smart": vị trí từng ô và kiểu thẻ */
      boxes?: Box[];
      card?: SmartCard;
      fx?: SlideFx;
      caption?: string;
      secs?: number;
      adjs?: (PhotoAdjust | null)[];
      /** Hiệu ứng hiện ra riêng từng ô (null = kiểu mặc định của bố cục) */
      cellAnims?: (ElAnim | null)[];
      /** Giây giữa hai ô (CELL_STAGGERS) */
      stagger?: number;
    } & SlideLookExtras)
  | ({ kind: "text"; title: string; subtitle?: string; fx?: SlideFx; secs?: number } & SlideLookExtras)
  | ({ kind: "design"; els: DesignEl[]; fx?: SlideFx; secs?: number } & SlideLookExtras);

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v)) * 10) / 10 : d);

/** Làm sạch một phần tử thiết kế; null = bỏ */
function readEl(r: unknown, photoIds: Set<string>): DesignEl | null {
  if (!r || typeof r !== "object") return null;
  const e = r as Record<string, unknown>;
  const common = {
    x: num(e.x, -20, 100, 10),
    y: num(e.y, -20, 100, 10),
    ...(num(e.rot, -180, 180, 0) !== 0 && { rot: num(e.rot, -180, 180, 0) }),
    ...(isElAnim(e.anim) && { anim: e.anim }),
    ...(num(e.delay, 0, 10, 0) > 0 && { delay: num(e.delay, 0, 10, 0) }),
  };
  if (e.t === "photo") {
    const photoId = typeof e.photoId === "string" && photoIds.has(e.photoId) ? e.photoId : undefined;
    return {
      t: "photo",
      ...(photoId && { photoId }),
      ...common,
      w: num(e.w, 3, 140, 30),
      h: num(e.h, 3, 140, 40),
      ...(isFrame(e.frame) && e.frame !== "none" && { frame: e.frame }),
      ...(isMotion(e.motion) && e.motion !== "auto" && { motion: e.motion }),
      ...(photoId && readAdjust(e.adj) && { adj: readAdjust(e.adj) }),
    };
  }
  if (e.t === "deco") {
    if (!isDecor(e.deco)) return null;
    const opacity = num(e.opacity, 10, 100, 100);
    return {
      t: "deco",
      deco: e.deco,
      ...common,
      w: num(e.w, 2, 140, 20),
      ...(e.flip === true && { flip: true }),
      ...(opacity < 100 && { opacity: Math.round(opacity) }),
      ...(e.shadow === true && { shadow: true }),
    };
  }
  if (e.t === "text") {
    const text = typeof e.text === "string" ? e.text.slice(0, EL_TEXT_MAX) : "";
    if (!text.trim()) return null;
    return {
      t: "text",
      text,
      ...common,
      w: num(e.w, 3, 140, 60),
      size: num(e.size, 1, 40, 8),
      font: isFont(e.font) ? e.font : "playfair",
      color: typeof e.color === "string" && HEX.test(e.color) ? e.color : "#ffffff",
      ...((e.align === "left" || e.align === "right") && { align: e.align }),
      ...(e.bold === true && { bold: true }),
      ...(e.italic === true && { italic: true }),
      ...(e.upper === true && { upper: true }),
      ...(e.shadow === true && { shadow: true }),
      ...(num(e.spacing, -10, 80, 0) !== 0 && { spacing: num(e.spacing, -10, 80, 0) }),
    };
  }
  return null;
}

/**
 * Đọc và làm sạch kịch bản (từ DB hoặc từ trình duyệt gửi lên). Bỏ ảnh không còn trong `photoIds` (đã xóa / của thiệp khác),
 * trang chữ trống, vượt giới hạn. Trả null nếu không phải mảng (= chiếu tất cả ảnh).
 */
export function readSlides(raw: unknown, photoIds: Set<string>, maxPhotos: number): SlideItem[] | null {
  if (!Array.isArray(raw)) return null;
  const out: SlideItem[] = [];
  let photos = 0;
  let pages = 0;
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const fx = isFx(r.fx) ? r.fx : undefined;
    const secs = isSecs(r.secs) ? r.secs : undefined;
    const bgPhotoId = typeof r.bgPhotoId === "string" && photoIds.has(r.bgPhotoId) ? r.bgPhotoId : undefined;
    const common = {
      ...(fx && { fx }),
      ...(secs && { secs }),
      ...(isBg(r.bg) && { bg: r.bg }),
      ...(bgPhotoId && { bgPhotoId }),
      ...(isParticles(r.particles) && r.particles !== "none" && { particles: r.particles }),
      ...(isMotion(r.motion) && r.motion !== "auto" && { motion: r.motion }),
    };
    if (r.kind === "photo") {
      if (typeof r.photoId !== "string" || !photoIds.has(r.photoId) || photos >= maxPhotos) continue;
      photos++;
      const caption = str(r.caption, CAPTION_MAX);
      const adj = readAdjust(r.adj);
      out.push({ kind: "photo", photoId: r.photoId, ...common, ...(isLook(r.look) && r.look !== "full" && { look: r.look }), ...(caption && { caption }), ...(adj && { adj }) });
    } else if (r.kind === "group") {
      const layout: unknown = r.layout;
      if ((!isGroupLayout(layout) && layout !== "smart") || !Array.isArray(r.photoIds)) continue;
      const room = layout === "smart" ? COLLAGE_MAX : GROUP_LAYOUTS[layout].cells;
      // Giữ đúng số ô của bố cục; ảnh đã xóa thì bỏ (ô đó để trống), cả nhóm hỏng hết thì bỏ slide
      // Chỉnh ảnh từng ô đi theo ảnh của ô đó (lọc ảnh đã xóa cùng lúc để không lệch ô)
      const rawAdjs: unknown[] = Array.isArray(r.adjs) ? r.adjs : [];
      const rawAnims: unknown[] = Array.isArray(r.cellAnims) ? r.cellAnims : [];
      const cells = (r.photoIds as unknown[])
        .slice(0, room)
        .flatMap((id, n) => (typeof id === "string" && photoIds.has(id) ? [{ id, adj: readAdjust(rawAdjs[n]), anim: CELL_ANIM_KEYS.find((k) => k === rawAnims[n]) }] : []));
      const ids = cells.map((c) => c.id);
      if (ids.length === 0 || photos + ids.length > maxPhotos) continue;
      photos += ids.length;
      const caption = str(r.caption, CAPTION_MAX);
      const adjs = cells.some((c) => c.adj) ? cells.map((c) => c.adj ?? null) : undefined;
      const cellAnims = cells.some((c) => c.anim) ? cells.map((c) => c.anim ?? null) : undefined;
      const stagger = CELL_STAGGERS.find((x) => x.secs === r.stagger && x.secs !== DEFAULT_STAGGER)?.secs;
      // Mất ảnh thì bỏ vị trí đã lưu: lúc vẽ tự xếp lại cho số ảnh còn lại, không để ô trống
      const boxes = layout === "smart" && ids.length === r.photoIds.length ? readBoxes(r.boxes, ids.length) : null;
      const card = r.card === "polaroid" || r.card === "stack" ? r.card : undefined;
      out.push({ kind: "group", layout, photoIds: ids, ...(boxes && { boxes, ...(card && { card }) }), ...common, ...(caption && { caption }), ...(adjs && { adjs }), ...(cellAnims && { cellAnims }), ...(stagger !== undefined && { stagger }) });
    } else if (r.kind === "text") {
      const title = str(r.title, TEXT_TITLE_MAX);
      if (!title || pages >= MAX_TEXT_SLIDES) continue;
      pages++;
      const subtitle = str(r.subtitle, TEXT_SUB_MAX);
      out.push({ kind: "text", title, ...(subtitle && { subtitle }), ...common });
    } else if (r.kind === "design") {
      if (!Array.isArray(r.els) || pages >= MAX_TEXT_SLIDES) continue;
      const els = (r.els as unknown[]).slice(0, MAX_ELEMENTS).map((e) => readEl(e, photoIds)).filter((e): e is DesignEl => e !== null);
      const used = els.filter((e) => e.t === "photo" && e.photoId).length;
      if (els.length === 0 || photos + used > maxPhotos) continue;
      pages++;
      photos += used;
      out.push({ kind: "design", els, ...common });
    }
  }
  return out;
}

/** Hiệu ứng thật của slide thứ `i` (đếm cả màn tên mở đầu = 0) */
export function fxAt(own: SlideFx | undefined, fallback: FxChoice, i: number): SlideFx {
  const fx = own ?? fallback;
  return fx === "auto" ? AUTO_FX_CYCLE[i % AUTO_FX_CYCLE.length] : fx;
}

/** Nền mặc định khi slide chưa chọn: ảnh làm mờ cho slide ảnh, nền tối ấm cho trang chữ / thiết kế */
export function bgOf(item: { kind: SlideItem["kind"]; bg?: SlideBg }): SlideBg {
  return item.bg ?? (item.kind === "photo" || item.kind === "group" ? "blur" : "gold");
}

/**
 * Chuyển slide ảnh / nhiều ảnh / trang chữ thành slide thiết kế tự do với cùng bố cục, để kéo thả chỉnh tiếp.
 */
export function toDesign(item: SlideItem, ratioOf: (id: string) => number | undefined = () => undefined): Extract<SlideItem, { kind: "design" }> {
  const { fx, secs, bg, bgPhotoId, particles, motion } = item;
  const base = { kind: "design" as const, fx, secs, bg: bg ?? bgOf(item), bgPhotoId, particles };
  const caption = (text: string | undefined, y: number): DesignEl[] =>
    text ? [{ t: "text", text, x: 10, y, w: 80, size: 6, font: "playfair", color: "#fbf3ea", italic: true, shadow: true, anim: "rise", delay: 0.8 }] : [];
  if (item.kind === "design") return item;
  if (item.kind === "text") {
    return {
      ...base,
      els: [
        { t: "text", text: item.title, x: 10, y: 34, w: 80, size: 11, font: "playfair", color: "#fbf3ea", italic: true, shadow: true, anim: "rise", delay: 0.4 },
        ...(item.subtitle ? [{ t: "text", text: item.subtitle, x: 15, y: 58, w: 70, size: 4.2, font: "beVietnam", color: "#f3d9c1", anim: "fade", delay: 0.9 } as DesignEl] : []),
      ],
    };
  }
  if (item.kind === "group") {
    const smart = item.layout === "smart" ? smartGroup(item.photoIds.map((id) => ({ id, ratio: ratioOf(id) ?? 1.5 })), item.boxes, item.card) : null;
    const boxes: readonly (readonly number[])[] = smart ? smart.boxes : GROUP_LAYOUTS[item.layout as GroupLayout].boxes;
    const polaroid = smart ? smart.card === "polaroid" : GROUP_LAYOUTS[item.layout as GroupLayout].polaroid;
    return {
      ...base,
      els: [
        ...item.photoIds.map((photoId, n) => {
          const [x, y, w, h, rot] = boxes[n];
          const adj = item.adjs?.[n];
          const delay = Math.round((0.25 + n * (item.stagger ?? DEFAULT_STAGGER)) * 100) / 100;
          return { t: "photo", photoId, x, y, w, h, ...(rot && { rot }), frame: polaroid ? "polaroid" : smart?.card === "stack" && n > 0 ? "border" : "rounded", ...(motion && { motion }), anim: item.cellAnims?.[n] ?? "zoom", delay, ...(adj && { adj }) } as DesignEl;
        }),
        ...caption(item.caption, 86),
      ],
    };
  }
  const box: [number, number, number, number] = item.look === "polaroid" || item.look === "frame" ? [28, 6, 44, 88] : [0, 0, 100, 100];
  return {
    ...base,
    bg: bg ?? "blur",
    bgPhotoId: bgPhotoId ?? item.photoId,
    els: [
      { t: "photo", photoId: item.photoId, x: box[0], y: box[1], w: box[2], h: box[3], ...(item.look === "polaroid" ? { frame: "polaroid", rot: -2 } : item.look === "frame" ? { frame: "border" } : {}), ...(motion && { motion }), anim: item.look ? "zoom" : "none", ...(item.adj && { adj: item.adj }) },
      ...caption(item.caption, item.look ? 88 : 80),
    ],
  };
}
