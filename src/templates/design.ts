import * as FONTS from "./fonts";
import { FLOWERS, type Flower } from "./flowers";
import { OPENING_LABEL, type Decor, type Effect, type Opening, type Template } from "./index";
import type { SealDesign, SealFinish } from "./Europe";
import { familySets } from "./photo-families";
import { PHOTO_OPENINGS, type PhotoOpeningId } from "./photo-openings";
import { SCENE_KINDS } from "./shot-kinds";

/**
 * Tự thiết kế trên mẫu (Wedding.design, gói có PLANS.customDesign): chủ thiệp đổi màu, phông chữ, màn mở,
 * hiệu ứng, hoa văn, hoa trang trí, kiểu hiện chữ, dấu sáp và ẩn bớt mục, nhưng vẫn giữ bố cục và kiểu thân của mẫu
 * (để thiệp luôn đọc được trên điện thoại). `applyDesign` trả về một Template mới; Invitation.tsx không cần biết gì thêm.
 * Mọi giá trị đọc từ DB / form đều qua `parseDesign` (chỉ giữ khoá và giá trị đã biết).
 */

export type ColorKey = "bg" | "surface" | "text" | "muted" | "accent" | "panel";
export type HideKey = "countdown" | "album" | "interlude" | "dress" | "hotel" | "rsvp" | "gift" | "music" | "wishes";

export type Design = {
  colors?: Partial<Record<ColorKey, string>>;
  /** Khoá export trong fonts.ts */
  nameFont?: FontKey;
  headingFont?: FontKey;
  opening?: Opening;
  /** Màn mở dựng thật (photo-openings.ts), kèm luôn màu của nó; có thì thắng `opening` */
  photoOpening?: PhotoOpeningId;
  effect?: Effect;
  effectColor?: string;
  ornament?: Template["ornament"];
  /** "none" = bỏ hoa của mẫu; object = hoa tự chọn */
  decor?: "none" | Decor;
  reveal?: Template["reveal"];
  textFx?: Template["textFx"];
  seal?: string;
  sealDesign?: SealDesign;
  sealFinish?: SealFinish;
  paper?: string;
  hide?: HideKey[];
};

/* ───────── Lựa chọn (nhãn tiếng Việt / tiếng Anh) ───────── */

type Choice<T extends string> = { value: T; vi: string; en: string };

export const COLOR_FIELDS: Choice<ColorKey>[] = [
  { value: "bg", vi: "Nền trang", en: "Page background" },
  { value: "surface", vi: "Nền khung", en: "Card background" },
  { value: "text", vi: "Chữ chính", en: "Main text" },
  { value: "muted", vi: "Chữ phụ", en: "Secondary text" },
  { value: "accent", vi: "Màu nhấn", en: "Accent" },
  { value: "panel", vi: "Khung ngày lễ", en: "Ceremony panel" },
];

const FONT_LIST = [
  { key: "greatVibes", label: "Great Vibes", kind: "script" },
  { key: "dancing", label: "Dancing Script", kind: "script" },
  { key: "pinyon", label: "Pinyon Script", kind: "script" },
  { key: "alexBrush", label: "Alex Brush", kind: "script" },
  { key: "italianno", label: "Italianno", kind: "script" },
  { key: "imperial", label: "Imperial Script", kind: "script" },
  { key: "allura", label: "Allura", kind: "script" },
  { key: "corinthia", label: "Corinthia", kind: "script" },
  { key: "bonheur", label: "Bonheur Royale", kind: "script" },
  { key: "pacifico", label: "Pacifico", kind: "script" },
  { key: "lobster", label: "Lobster", kind: "script" },
  { key: "mali", label: "Mali", kind: "hand" },
  { key: "patrickHand", label: "Patrick Hand", kind: "hand" },
  { key: "playfair", label: "Playfair Display", kind: "serif" },
  { key: "playfairSC", label: "Playfair SC", kind: "serif" },
  { key: "cormorant", label: "Cormorant Garamond", kind: "serif" },
  { key: "garamond", label: "EB Garamond", kind: "serif" },
  { key: "lora", label: "Lora", kind: "serif" },
  { key: "prata", label: "Prata", kind: "serif" },
  { key: "notoDisplay", label: "Noto Serif Display", kind: "serif" },
  { key: "fraunces", label: "Fraunces", kind: "serif" },
  { key: "yeseva", label: "Yeseva One", kind: "serif" },
  { key: "montserrat", label: "Montserrat", kind: "sans" },
  { key: "josefin", label: "Josefin Sans", kind: "sans" },
  { key: "quicksand", label: "Quicksand", kind: "sans" },
  { key: "oswald", label: "Oswald", kind: "sans" },
  { key: "beVietnam", label: "Be Vietnam Pro", kind: "sans" },
  { key: "xanhMono", label: "Xanh Mono", kind: "mono" },
] as const satisfies readonly { key: keyof typeof FONTS; label: string; kind: string }[];

export type FontKey = (typeof FONT_LIST)[number]["key"];
export const FONT_CHOICES: readonly { key: FontKey; label: string; kind: string; className: string }[] = FONT_LIST.map((f) => ({
  ...f,
  className: (FONTS[f.key] as { className: string }).className,
}));
const FONT_BY_KEY = new Map(FONT_CHOICES.map((f) => [f.key, f]));
/** Khoá font của một className (để hiện lựa chọn hiện tại của mẫu) */
export const fontKeyOf = (className: string) => FONT_CHOICES.find((f) => f.className === className)?.key;

const OPENINGS = Object.keys(OPENING_LABEL) as Opening[];
/** Ba kiểu này nay chỉ có bản dựng thật (nhóm giay- / cuon- trong photo-families.ts): thiệp cũ đã lưu vẫn đọc được, phần chọn không liệt kê */
const REBUILT: Partial<Record<Opening, "giay-" | "cuon-">> = { envelope: "giay-", seal: "giay-", scroll: "cuon-" };
const WITH_PHOTO: Opening[] = ["laynet", "nang", "khe", "voan", ...SCENE_KINDS];
/** Màn mở ngoài nhóm dựng thật, chia theo cách làm để dễ tìm */
export const OPENING_GROUPS: { vi: string; en: string; items: Opening[] }[] = [
  { vi: "Từ ảnh cưới của hai bạn", en: "Made from your photos", items: WITH_PHOTO },
  { vi: "Hoạt cảnh khác", en: "Animated scenes", items: OPENINGS.filter((o) => !REBUILT[o] && !WITH_PHOTO.includes(o)) },
];

export const EFFECT_LABEL: Record<Effect, { vi: string; en: string }> = {
  petals: { vi: "Cánh hoa rơi", en: "Falling petals" },
  hearts: { vi: "Trái tim bay", en: "Floating hearts" },
  sparkles: { vi: "Lấp lánh", en: "Sparkles" },
  stars: { vi: "Sao", en: "Stars" },
  snow: { vi: "Tuyết", en: "Snow" },
  leaves: { vi: "Lá rơi", en: "Falling leaves" },
  fireflies: { vi: "Đom đóm", en: "Fireflies" },
  bubbles: { vi: "Bong bóng", en: "Bubbles" },
  confetti: { vi: "Giấy màu", en: "Confetti" },
  lanterns: { vi: "Đèn lồng", en: "Lanterns" },
  gold: { vi: "Kim tuyến vàng", en: "Gold dust" },
  butterflies: { vi: "Bướm", en: "Butterflies" },
  balloons: { vi: "Bóng bay", en: "Balloons" },
  blossoms: { vi: "Hoa của mẫu rơi", en: "Template flowers falling" },
  dandelion: { vi: "Bồ công anh", en: "Dandelion" },
  feathers: { vi: "Lông vũ", en: "Feathers" },
  none: { vi: "Không hiệu ứng", en: "No effect" },
};

export const ORNAMENT_LABEL: Record<Template["ornament"], { vi: string; en: string }> = {
  line: { vi: "Đường kẻ", en: "Line" },
  flowers: { vi: "Hoa nhỏ", en: "Small flowers" },
  stars: { vi: "Sao", en: "Stars" },
  "double-happiness": { vi: "Song Hỷ", en: "Double happiness" },
  clouds: { vi: "Mây", en: "Clouds" },
  leaves: { vi: "Lá", en: "Leaves" },
  deco: { vi: "Hình học", en: "Art deco" },
  waves: { vi: "Sóng", en: "Waves" },
  none: { vi: "Không", en: "None" },
};

export const REVEAL_LABEL: Record<Template["reveal"], { vi: string; en: string }> = {
  up: { vi: "Trượt lên", en: "Slide up" },
  zoom: { vi: "Phóng to", en: "Zoom" },
  blur: { vi: "Rõ dần", en: "Unblur" },
  slide: { vi: "Trượt ngang", en: "Slide in" },
  flip: { vi: "Lật", en: "Flip" },
};

export const TEXTFX_LABEL: Record<Template["textFx"], { vi: string; en: string }> = {
  rise: { vi: "Từng chữ nổi lên", en: "Letters rise" },
  drop: { vi: "Từng chữ rơi xuống", en: "Letters drop" },
  glow: { vi: "Phát sáng", en: "Glow" },
  flip: { vi: "Lật chữ", en: "Flip" },
};

export const DECOR_STYLE_LABEL: Record<Decor["style"], { vi: string; en: string }> = {
  corners: { vi: "Hai góc", en: "Corners" },
  arch: { vi: "Vòm hoa", en: "Arch" },
  cascade: { vi: "Rủ xuống", en: "Cascade" },
  sides: { vi: "Hai bên", en: "Sides" },
  wreath: { vi: "Vòng hoa", en: "Wreath" },
  bouquet: { vi: "Bó hoa", en: "Bouquet" },
};

export const SEAL_DESIGN_LABEL: Record<SealDesign, { vi: string; en: string }> = {
  monogram: { vi: "Chữ lồng", en: "Monogram" },
  rose: { vi: "Hoa hồng", en: "Rose" },
  laurel: { vi: "Vòng nguyệt quế", en: "Laurel" },
  heart: { vi: "Trái tim", en: "Heart" },
  botanical: { vi: "Lá cỏ", en: "Botanical" },
};

export const SEAL_FINISH_LABEL: Record<SealFinish, { vi: string; en: string }> = {
  matte: { vi: "Sáp mờ", en: "Matte" },
  pearl: { vi: "Ánh ngọc", en: "Pearl" },
  metallic: { vi: "Nhũ kim loại", en: "Metallic" },
};

export const HIDE_CHOICES: Choice<HideKey>[] = [
  { value: "countdown", vi: "Đếm ngược", en: "Countdown" },
  { value: "album", vi: "Album ảnh", en: "Photo album" },
  { value: "interlude", vi: "Ảnh xen giữa các mục", en: "Photos between sections" },
  { value: "dress", vi: "Trang phục", en: "Dress code" },
  { value: "hotel", vi: "Khách sạn gợi ý", en: "Recommended hotel" },
  { value: "rsvp", vi: "Xác nhận tham dự", en: "RSVP" },
  { value: "gift", vi: "Hộp quà mừng", en: "Gift box" },
  { value: "music", vi: "Trạm phát nhạc", en: "Music station" },
  { value: "wishes", vi: "Sổ lưu bút", en: "Guestbook" },
];

/** Hoa cắt nền dùng được (bỏ lá: lá chỉ đi kèm hoa) */
export const FLOWER_CHOICES = (Object.keys(FLOWERS) as Flower[]).map((f) => ({ value: f, label: FLOWERS[f].label }));

/** Bảng màu gợi ý: đã kiểm tra chữ đọc rõ trên nền */
export const PALETTES: { id: string; vi: string; en: string; colors: Record<ColorKey, string> }[] = [
  { id: "ivory-rose", vi: "Ngà & hồng phấn", en: "Ivory & blush", colors: { bg: "#fbf6f1", surface: "#ffffff", text: "#3b2a2a", muted: "#7a6262", accent: "#b5646e", panel: "#8f4651" } },
  { id: "sage", vi: "Xanh lá xô thơm", en: "Sage", colors: { bg: "#f3f5ef", surface: "#ffffff", text: "#27332a", muted: "#5f6e62", accent: "#6b8a6f", panel: "#3f5a44" } },
  { id: "forest", vi: "Xanh rêu đậm", en: "Forest", colors: { bg: "#1f2b23", surface: "#283a2e", text: "#f1ede2", muted: "#c3c9b8", accent: "#d3b56d", panel: "#14201a" } },
  { id: "navy-gold", vi: "Xanh navy & vàng", en: "Navy & gold", colors: { bg: "#16213a", surface: "#1e2b49", text: "#f4efe3", muted: "#c2c6d3", accent: "#d4af6a", panel: "#0e1628" } },
  { id: "black-gold", vi: "Đen & vàng", en: "Black & gold", colors: { bg: "#121212", surface: "#1c1b19", text: "#f2ead8", muted: "#bdb5a3", accent: "#cfa55b", panel: "#0a0a0a" } },
  { id: "terracotta", vi: "Đất nung", en: "Terracotta", colors: { bg: "#f8efe6", surface: "#fffaf5", text: "#3d2418", muted: "#7c5a4a", accent: "#b65a3a", panel: "#8a3f26" } },
  { id: "lavender", vi: "Tím oải hương", en: "Lavender", colors: { bg: "#f5f2fa", surface: "#ffffff", text: "#2f2840", muted: "#6c6382", accent: "#8a72b8", panel: "#5a4688" } },
  { id: "dusty-blue", vi: "Xanh khói", en: "Dusty blue", colors: { bg: "#f1f5f8", surface: "#ffffff", text: "#24303b", muted: "#5d6c78", accent: "#6a8aa6", panel: "#3e5a73" } },
  { id: "burgundy", vi: "Đỏ rượu vang", en: "Burgundy", colors: { bg: "#fbf4f1", surface: "#ffffff", text: "#3a1a20", muted: "#7a5258", accent: "#8c2f3e", panel: "#6a1f2c" } },
  { id: "red-gold", vi: "Đỏ hỷ & vàng", en: "Red & gold", colors: { bg: "#fff8ef", surface: "#ffffff", text: "#3b1612", muted: "#7a4a40", accent: "#b3261e", panel: "#8f1a14" } },
];

/* ───────── Độ tương phản (WCAG) ───────── */

const HEX = /^#[0-9a-f]{6}$/i;

function lum(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** Tỉ lệ tương phản giữa hai màu hex (1–21); null nếu không phải hex 6 số */
export function contrast(a: string, b: string): number | null {
  if (!HEX.test(a) || !HEX.test(b)) return null;
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/* ───────── Đọc / áp dụng ───────── */

const pick = <T extends string>(v: unknown, list: readonly T[]): T | undefined => (typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : undefined);
const hex = (v: unknown) => (typeof v === "string" && HEX.test(v) ? v.toLowerCase() : undefined);

/** Chỉ giữ khoá và giá trị đã biết; rỗng thì trả null (không tự thiết kế) */
export function parseDesign(raw: unknown): Design | null {
  let v = raw;
  if (typeof v === "string") {
    if (!v.trim()) return null;
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const d: Design = {};
  if (o.colors && typeof o.colors === "object") {
    const c: Design["colors"] = {};
    for (const { value } of COLOR_FIELDS) {
      const h = hex((o.colors as Record<string, unknown>)[value]);
      if (h) c[value] = h;
    }
    if (Object.keys(c).length) d.colors = c;
  }
  const fontKeys = FONT_CHOICES.map((f) => f.key);
  d.nameFont = pick(o.nameFont, fontKeys);
  d.headingFont = pick(o.headingFont, fontKeys);
  d.opening = pick(o.opening, OPENINGS);
  d.photoOpening = pick(o.photoOpening, Object.keys(PHOTO_OPENINGS) as PhotoOpeningId[]);
  d.effect = pick(o.effect, Object.keys(EFFECT_LABEL) as Effect[]);
  d.effectColor = hex(o.effectColor);
  d.ornament = pick(o.ornament, Object.keys(ORNAMENT_LABEL) as Template["ornament"][]);
  if (o.decor === "none") d.decor = "none";
  else if (o.decor && typeof o.decor === "object") {
    const x = o.decor as Record<string, unknown>;
    const flowers = Array.isArray(x.flowers) ? [...new Set(x.flowers.map((f) => pick(f, Object.keys(FLOWERS) as Flower[])).filter((f): f is Flower => !!f))].slice(0, 4) : [];
    const style = pick(x.style, Object.keys(DECOR_STYLE_LABEL) as Decor["style"][]) ?? "corners";
    if (flowers.length) d.decor = { flowers, style, ...(x.frame === true && { frame: true }) };
  }
  d.reveal = pick(o.reveal, Object.keys(REVEAL_LABEL) as Template["reveal"][]);
  d.textFx = pick(o.textFx, Object.keys(TEXTFX_LABEL) as Template["textFx"][]);
  d.seal = hex(o.seal);
  d.sealDesign = pick(o.sealDesign, Object.keys(SEAL_DESIGN_LABEL) as SealDesign[]);
  d.sealFinish = pick(o.sealFinish, Object.keys(SEAL_FINISH_LABEL) as SealFinish[]);
  d.paper = hex(o.paper);
  if (Array.isArray(o.hide)) {
    const h = [...new Set(o.hide.map((x) => pick(x, HIDE_CHOICES.map((c) => c.value))).filter((x): x is HideKey => !!x))];
    if (h.length) d.hide = h;
  }
  for (const k of Object.keys(d) as (keyof Design)[]) if (d[k] === undefined) delete d[k];
  return Object.keys(d).length ? d : null;
}

/** Màu sáp và màu giấy để chọn bộ màn mở hợp với thiệp */
export const openingTones = (t: Template) => [t.seal ?? t.colors.accent, t.paper ?? t.colors.surface] as const;

/** Bản dựng thật của kiểu phong bì / cuộn thư: của chính mẫu nếu mẫu dùng kiểu đó, không thì bộ gần màu thiệp nhất */
function rebuilt(t: Template, d: Design): PhotoOpeningId | undefined {
  const family = d.opening && REBUILT[d.opening];
  if (!family) return undefined;
  if (t.photoOpening?.startsWith(family)) return t.photoOpening;
  const tones = openingTones({ ...t, colors: { ...t.colors, ...d.colors }, seal: d.seal ?? t.seal, paper: d.paper ?? t.paper });
  return familySets(family, ...tones)[0];
}

/** Mẫu sau khi áp thiết kế riêng (không đổi bố cục, kiểu thân, id) */
export function applyDesign(t: Template, d: Design | null | undefined): Template {
  if (!d) return t;
  const font = (k?: FontKey) => (k ? FONT_BY_KEY.get(k)?.className : undefined);
  return {
    ...t,
    colors: { ...t.colors, ...d.colors },
    nameFont: font(d.nameFont) ?? t.nameFont,
    headingFont: font(d.headingFont) ?? t.headingFont,
    // Chọn màn mở khác thì bỏ màn mở bằng ảnh / video thật của mẫu (nó luôn thắng `opening`)
    ...(d.opening && { opening: d.opening, photoOpening: rebuilt(t, d), variant: undefined }),
    ...(d.photoOpening && { photoOpening: d.photoOpening }),
    effect: d.effect ?? t.effect,
    effectColor: d.effectColor ?? t.effectColor,
    ornament: d.ornament ?? t.ornament,
    decor: d.decor === "none" ? undefined : (d.decor ?? t.decor),
    reveal: d.reveal ?? t.reveal,
    textFx: d.textFx ?? t.textFx,
    seal: d.seal ?? t.seal,
    sealDesign: d.sealDesign ?? t.sealDesign,
    sealFinish: d.sealFinish ?? t.sealFinish,
    paper: d.paper ?? t.paper,
    hide: d.hide ?? t.hide,
  };
}
