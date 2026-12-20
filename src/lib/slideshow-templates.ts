import type { DesignEl, DesignPhotoEl, DesignTextEl, SlideFont, SlideItem } from "./slideshow-slides";

/**
 * Slide mẫu cho trình thiết kế slideshow: mỗi mẫu là một slide "design" dựng sẵn (nền, hạt bay, ảnh, chữ). Chèn vào
 * trình chiếu thì ô ảnh nhận ảnh chưa dùng trong thư viện, chữ điền tên cô dâu chú rể + ngày cưới, rồi sửa tự do như slide
 * tự thiết kế (kéo thả, đổi chữ, đổi font, đổi ảnh). Thêm mẫu: thêm một phần tử vào SLIDE_TEMPLATES, không cần sửa chỗ khác.
 */

export type TemplateCtx = {
  groom: string;
  bride: string;
  /** Ngày cưới đã định dạng sẵn */
  date: string;
  /** Ảnh để điền vào ô ảnh theo thứ tự; thiếu thì ô để trống, chủ thiệp tự chọn */
  photos: string[];
  en: boolean;
};

type Design = Extract<SlideItem, { kind: "design" }>;
export type SlideTemplate = { key: string; vi: string; en: string; photos: number; build: (c: TemplateCtx) => Design };

const T = (text: string, x: number, y: number, w: number, size: number, font: SlideFont, color: string, more: Partial<DesignTextEl> = {}): DesignTextEl => ({
  t: "text",
  text,
  x,
  y,
  w,
  size,
  font,
  color,
  ...more,
});
const P = (c: TemplateCtx, n: number, x: number, y: number, w: number, h: number, more: Partial<DesignPhotoEl> = {}): DesignPhotoEl => ({
  t: "photo",
  ...(c.photos[n] && { photoId: c.photos[n] }),
  x,
  y,
  w,
  h,
  ...more,
});
const L = (c: TemplateCtx, vi: string, en: string) => (c.en ? en : vi);
const design = (els: DesignEl[], more: Omit<Partial<Design>, "kind" | "els"> = {}): Design => ({ kind: "design", els, ...more });

export const SLIDE_TEMPLATES: SlideTemplate[] = [
  {
    key: "opening",
    vi: "Lời mở đầu",
    en: "Opening",
    photos: 0,
    build: (c) =>
      design(
        [
          T(L(c, "Chào mừng đến lễ cưới của", "Welcome to the wedding of"), 15, 24, 70, 3.6, "josefin", "#f3d9c1", { upper: true, spacing: 30, anim: "fade", delay: 0.3 }),
          T(`${c.groom} & ${c.bride}`, 5, 36, 90, 15, "greatVibes", "#fbf3ea", { shadow: true, anim: "blur", delay: 0.8 }),
          T(c.date, 20, 70, 60, 4, "cormorant", "#e3bc9c", { spacing: 20, anim: "rise", delay: 1.6 }),
        ],
        { bg: "dusk", particles: "sparkles" },
      ),
  },
  {
    key: "saveDate",
    vi: "Save the date",
    en: "Save the date",
    photos: 1,
    build: (c) =>
      design(
        [
          P(c, 0, 55, 8, 36, 84, { frame: "arch", motion: "zoomIn", anim: "rise", delay: 0.2 }),
          T("Save the date", 6, 26, 46, 11, "pinyon", "#9f1239", { anim: "left", delay: 0.6 }),
          T(`${c.groom} & ${c.bride}`, 6, 50, 46, 5, "prata", "#3b2f2a", { anim: "left", delay: 1 }),
          T(c.date, 6, 62, 46, 3.6, "josefin", "#7c2d12", { upper: true, spacing: 25, anim: "fade", delay: 1.4 }),
        ],
        { bg: "ivory" },
      ),
  },
  {
    key: "story",
    vi: "Chuyện tình hai polaroid",
    en: "Two polaroids story",
    photos: 2,
    build: (c) =>
      design(
        [
          P(c, 0, 10, 14, 30, 70, { frame: "polaroid", rot: -6, anim: "drop", delay: 0.2 }),
          P(c, 1, 33, 20, 30, 70, { frame: "polaroid", rot: 4, anim: "drop", delay: 0.6 }),
          T(L(c, "Chuyện của\nchúng mình", "Our\nlove story"), 66, 30, 30, 9, "dancing", "#7c2d12", { anim: "right", delay: 1 }),
          T(L(c, "Từ hai người lạ đến một nhà", "From strangers to family"), 66, 62, 30, 3.4, "quicksand", "#57463e", { anim: "fade", delay: 1.5 }),
        ],
        { bg: "linen" },
      ),
  },
  {
    key: "firstMeet",
    vi: "Ngày đầu gặp nhau",
    en: "The day we met",
    photos: 1,
    build: (c) =>
      design(
        [
          P(c, 0, 32, 6, 36, 74, { frame: "polaroid", rot: -2, anim: "zoom", delay: 0.2 }),
          T(L(c, "Ngày đầu gặp nhau", "The day we met"), 15, 82, 70, 7, "greatVibes", "#fbf3ea", { shadow: true, anim: "rise", delay: 0.9 }),
        ],
        { bg: "blur" },
      ),
  },
  {
    key: "heart",
    vi: "Khung trái tim",
    en: "Heart frame",
    photos: 1,
    build: (c) =>
      design(
        [
          P(c, 0, 33, 10, 34, 62, { frame: "heart", motion: "breathe", anim: "zoom", delay: 0.2 }),
          T(c.groom, 3, 36, 30, 9, "alexBrush", "#9f1239", { anim: "left", delay: 0.8 }),
          T(c.bride, 67, 36, 30, 9, "alexBrush", "#9f1239", { anim: "right", delay: 0.8 }),
          T(c.date, 25, 80, 50, 3.6, "josefin", "#7c2d12", { upper: true, spacing: 25, anim: "fade", delay: 1.4 }),
        ],
        { bg: "blush", particles: "hearts" },
      ),
  },
  {
    key: "film",
    vi: "Cuộn phim",
    en: "Film strip",
    photos: 3,
    build: (c) =>
      design(
        [
          T(L(c, "Những khoảnh khắc", "Moments"), 10, 8, 80, 8, "playfair", "#f3d9c1", { italic: true, anim: "drop", delay: 0.2 }),
          P(c, 0, 5, 30, 29, 52, { frame: "film", anim: "left", delay: 0.5 }),
          P(c, 1, 35.5, 30, 29, 52, { frame: "film", anim: "rise", delay: 0.8 }),
          P(c, 2, 66, 30, 29, 52, { frame: "film", anim: "right", delay: 1.1 }),
        ],
        { bg: "stripes" },
      ),
  },
  {
    key: "magazine",
    vi: "Bìa tạp chí",
    en: "Magazine cover",
    photos: 1,
    build: (c) =>
      design(
        [
          P(c, 0, 0, 0, 55, 100, { motion: "panUp", anim: "fade" }),
          T(L(c, "Đám cưới", "The wedding"), 59, 18, 38, 3.4, "montserrat", "#9f1239", { upper: true, spacing: 45, bold: true, anim: "fade", delay: 0.5 }),
          T(c.groom, 59, 30, 38, 10, "prata", "#1c1917", { anim: "right", delay: 0.8 }),
          T("&", 59, 46, 38, 7, "pinyon", "#b8860b", { anim: "fade", delay: 1.1 }),
          T(c.bride, 59, 58, 38, 10, "prata", "#1c1917", { anim: "right", delay: 1.3 }),
          T(c.date, 59, 82, 38, 3, "josefin", "#57463e", { upper: true, spacing: 30, anim: "fade", delay: 1.8 }),
        ],
        { bg: "ivory" },
      ),
  },
  {
    key: "circles",
    vi: "Hai khung tròn",
    en: "Two circles",
    photos: 2,
    build: (c) =>
      design(
        [
          P(c, 0, 14, 12, 31.5, 56, { frame: "circle", anim: "left", delay: 0.2 }),
          P(c, 1, 54.5, 12, 31.5, 56, { frame: "circle", anim: "right", delay: 0.5 }),
          T("♥", 45, 34, 10, 8, "playfair", "#9f1239", { anim: "zoom", delay: 1 }),
          T(c.groom, 10, 74, 40, 6.5, "dancing", "#3f5a40", { anim: "rise", delay: 1.2 }),
          T(c.bride, 50, 74, 40, 6.5, "dancing", "#3f5a40", { anim: "rise", delay: 1.4 }),
        ],
        { bg: "sage" },
      ),
  },
  {
    key: "collage",
    vi: "Bộ sưu tập 4 ảnh",
    en: "Four-photo collage",
    photos: 4,
    build: (c) =>
      design(
        [
          P(c, 0, 4, 8, 30, 46, { frame: "rounded", anim: "zoom", delay: 0.2 }),
          P(c, 1, 4, 57, 30, 36, { frame: "rounded", anim: "zoom", delay: 0.4 }),
          P(c, 2, 36, 8, 30, 85, { frame: "rounded", motion: "panDown", anim: "zoom", delay: 0.6 }),
          P(c, 3, 68, 8, 28, 50, { frame: "rounded", anim: "zoom", delay: 0.8 }),
          T(L(c, "Yêu thương\nmãi mãi", "Love\nforever"), 68, 63, 28, 6, "allura", "#7c2d12", { anim: "rise", delay: 1.2 }),
        ],
        { bg: "champagne" },
      ),
  },
  {
    key: "night",
    vi: "Ảnh lớn, chữ nổi",
    en: "Full photo, big names",
    photos: 1,
    build: (c) =>
      design(
        [
          T(`${c.groom}\n&\n${c.bride}`, 10, 22, 80, 12, "greatVibes", "#ffffff", { shadow: true, anim: "blur", delay: 0.6 }),
          T(c.date, 25, 82, 50, 3.6, "josefin", "#fbf3ea", { upper: true, spacing: 30, shadow: true, anim: "fade", delay: 1.4 }),
        ],
        { bg: "photo", particles: "bokeh", motion: "zoomIn", ...(c.photos[0] && { bgPhotoId: c.photos[0] }) },
      ),
  },
  {
    key: "quote",
    vi: "Câu trích dẫn",
    en: "Quote",
    photos: 0,
    build: (c) =>
      design(
        [
          T("“", 40, 6, 20, 24, "playfair", "#c99a6b", { anim: "fade", delay: 0.2 }),
          T(L(c, "Yêu không phải là nhìn nhau,\nmà là cùng nhìn về một hướng.", "Love does not consist of gazing at each other,\nbut in looking outward together."), 10, 34, 80, 6.5, "cormorant", "#3b2f2a", { italic: true, anim: "spread", delay: 0.6 }),
          T("Antoine de Saint-Exupéry", 25, 74, 50, 3.2, "josefin", "#7c2d12", { upper: true, spacing: 25, anim: "fade", delay: 1.6 }),
        ],
        { bg: "marble" },
      ),
  },
  {
    key: "frame",
    vi: "Ảnh viền trắng giữa tuyết",
    en: "White frame in the snow",
    photos: 1,
    build: (c) =>
      design(
        [
          P(c, 0, 8, 12, 42, 76, { frame: "border", rot: -2, motion: "zoomIn", anim: "swing", delay: 0.2 }),
          T(L(c, "Mãi bên nhau", "Forever"), 54, 32, 42, 11, "pinyon", "#fbf3ea", { anim: "right", delay: 0.8 }),
          T(`${c.groom} · ${c.bride}`, 54, 58, 42, 4, "cormorant", "#e3bc9c", { spacing: 10, anim: "fade", delay: 1.3 }),
        ],
        { bg: "navy", particles: "snow" },
      ),
  },
  {
    key: "cheers",
    vi: "Nâng ly chúc mừng",
    en: "Cheers",
    photos: 0,
    build: (c) =>
      design(
        [
          T(L(c, "Cùng nâng ly", "Let's raise a glass"), 10, 28, 80, 13, "greatVibes", "#fde68a", { shadow: true, anim: "zoom", delay: 0.3 }),
          T(L(c, "chúc mừng hạnh phúc", "to love and happiness"), 15, 58, 70, 4.4, "josefin", "#fbf3ea", { upper: true, spacing: 35, anim: "spread", delay: 1 }),
        ],
        { bg: "gold", particles: "confetti" },
      ),
  },
  {
    key: "thanks",
    vi: "Lời cảm ơn",
    en: "Thank you",
    photos: 1,
    build: (c) =>
      design(
        [
          P(c, 0, 40, 8, 20, 36, { frame: "circle", anim: "zoom", delay: 0.2 }),
          T(L(c, "Cảm ơn", "Thank you"), 10, 46, 80, 13, "alexBrush", "#fbf3ea", { shadow: true, anim: "rise", delay: 0.7 }),
          T(L(c, "vì đã đến chung vui cùng chúng mình", "for celebrating with us"), 15, 74, 70, 4, "cormorant", "#f3d9c1", { italic: true, anim: "fade", delay: 1.3 }),
        ],
        { bg: "wine", particles: "petals" },
      ),
  },
];
