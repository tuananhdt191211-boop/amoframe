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
} as const satisfies Record<string, Label & { css: string | null; dark: boolean; group: string }>;
export type SlideBg = keyof typeof SLIDE_BGS;
export const SLIDE_BG_KEYS = Object.keys(SLIDE_BGS) as SlideBg[];
export const isBg = (v: unknown): v is SlideBg => has(SLIDE_BGS, v);
export const BG_GROUPS: { key: string; vi: string; en: string }[] = [
  { key: "photo", vi: "Ảnh", en: "Photo" },
  { key: "solid", vi: "Màu trơn", en: "Solid" },
  { key: "gradient", vi: "Chuyển màu", en: "Gradient" },
  { key: "pattern", vi: "Họa tiết", en: "Pattern" },
];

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
  none: { vi: "Không", en: "None" },
} as const;
export type ElAnim = keyof typeof EL_ANIMS;
export const isElAnim = (v: unknown): v is ElAnim => has(EL_ANIMS, v);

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
export type DesignEl = DesignPhotoEl | DesignTextEl;

/** fx bỏ trống = theo hiệu ứng mặc định của cả slideshow */
export type SlideItem =
  | ({ kind: "photo"; photoId: string; fx?: SlideFx; look?: SlideLook; caption?: string; secs?: number } & SlideLookExtras)
  | ({ kind: "group"; layout: GroupLayout; photoIds: string[]; fx?: SlideFx; caption?: string; secs?: number } & SlideLookExtras)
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
      out.push({ kind: "photo", photoId: r.photoId, ...common, ...(isLook(r.look) && r.look !== "full" && { look: r.look }), ...(caption && { caption }) });
    } else if (r.kind === "group") {
      const layout: unknown = r.layout;
      if (!isGroupLayout(layout) || !Array.isArray(r.photoIds)) continue;
      // Giữ đúng số ô của bố cục; ảnh đã xóa thì bỏ (ô đó để trống), cả nhóm hỏng hết thì bỏ slide
      const ids = (r.photoIds as unknown[]).slice(0, GROUP_LAYOUTS[layout].cells).filter((id): id is string => typeof id === "string" && photoIds.has(id));
      if (ids.length === 0 || photos + ids.length > maxPhotos) continue;
      photos += ids.length;
      const caption = str(r.caption, CAPTION_MAX);
      out.push({ kind: "group", layout, photoIds: ids, ...common, ...(caption && { caption }) });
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
export function toDesign(item: SlideItem): Extract<SlideItem, { kind: "design" }> {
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
    const L = GROUP_LAYOUTS[item.layout];
    return {
      ...base,
      els: [
        ...item.photoIds.map((photoId, n) => {
          const [x, y, w, h, rot] = L.boxes[n];
          return { t: "photo", photoId, x, y, w, h, ...(rot && { rot }), frame: L.polaroid ? "polaroid" : "rounded", ...(motion && { motion }), anim: "zoom", delay: 0.25 + n * 0.22 } as DesignEl;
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
      { t: "photo", photoId: item.photoId, x: box[0], y: box[1], w: box[2], h: box[3], ...(item.look === "polaroid" ? { frame: "polaroid", rot: -2 } : item.look === "frame" ? { frame: "border" } : {}), ...(motion && { motion }), anim: item.look ? "zoom" : "none" },
      ...caption(item.caption, item.look ? 88 : 80),
    ],
  };
}
