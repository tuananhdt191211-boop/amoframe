/**
 * Mẫu photobook cho cặp đôi (quà tặng, kỷ niệm; không phải thiệp cưới): 12 kiểu, mỗi kiểu một bìa, một cách gắn ảnh và một bộ chữ riêng, đổi được 3 màu.
 * `Photobook.designId` = "{kiểu}.{màu}": ĐỪNG đổi hay xóa khóa kiểu, khóa màu.
 */

/** Cách gắn ảnh lên trang (lớp pb-f-* trong book.css) */
export type FrameKey = "plain" | "white" | "tape" | "polaroid" | "corner" | "round" | "film" | "line" | "arch";
export type CoverKey = "linen" | "magazine" | "booth" | "scrap" | "polaroid" | "film" | "news" | "heart" | "minimal" | "floral" | "silk" | "music";
export type FontKey = "playfair" | "cormorant" | "anton" | "patrick" | "mali" | "dancing" | "vt323" | "garamond" | "pacifico" | "montserrat" | "xanh" | "greatVibes" | "quicksand" | "prata";

export type BookColor = {
  key: string;
  vi: string;
  en: string;
  /** Bìa và chữ trên bìa */
  cover: string;
  on: string;
  /** Trang trong: giấy, mực, màu nhấn */
  paper: string;
  ink: string;
  accent: string;
  /** Mặt bàn sau cuốn sách */
  desk: string;
};

export type BookDesign = {
  key: CoverKey;
  vi: string;
  en: string;
  noteVi: string;
  noteEn: string;
  frame: FrameKey;
  /** Ảnh dán hơi nghiêng như dán tay */
  tilt: boolean;
  /** Nền trang: trơn, vân giấy, ô vuông, chấm */
  sheet: "plain" | "paper" | "grid" | "dots";
  title: FontKey;
  hand: FontKey;
  /** Hình dán ở góc ảnh (public/thiep-tay, public/hoa); trống = không dán */
  stickers: string[];
  colors: [BookColor, BookColor, BookColor];
};

const s = (...names: string[]) => names.map((n) => `/thiep-tay/${n}.webp`);
const h = (...names: string[]) => names.map((n) => `/hoa/${n}.webp`);
const c = (key: string, vi: string, en: string, cover: string, on: string, paper: string, ink: string, accent: string, desk: string): BookColor => ({ key, vi, en, cover, on, paper, ink, accent, desk });

export const DESIGNS: BookDesign[] = [
  {
    key: "linen", vi: "Bìa vải lanh", en: "Linen", noteVi: "Bìa vải ép ảnh, chữ ép nhũ như photobook studio", noteEn: "A cloth cover with an inset photo, like a studio album",
    frame: "plain", tilt: false, sheet: "plain", title: "playfair", hand: "cormorant", stickers: [],
    colors: [
      c("be", "Be", "Sand", "#d8c7b0", "#6a4d35", "#fdfbf7", "#41362d", "#a07850", "#efe7dc"),
      c("reu", "Xanh rêu", "Moss", "#6d7862", "#f4e9cd", "#fbfbf6", "#363c30", "#6d7862", "#dfe2d6"),
      c("hong-dat", "Hồng đất", "Clay rose", "#bd8a84", "#fff3e8", "#fefaf8", "#4a3431", "#a8655e", "#f1e1dd"),
    ],
  },
  {
    key: "booth", vi: "Photobooth", en: "Photobooth", noteVi: "Dải ảnh bốn tấm, bìa kẹo ngọt", noteEn: "Four-shot strips on a candy cover",
    frame: "round", tilt: false, sheet: "dots", title: "pacifico", hand: "mali", stickers: s("tim", "no", "cherry", "nu-hon", "tim-lap-lanh"),
    colors: [
      c("hong", "Hồng", "Pink", "#f8b6c6", "#7d1f3c", "#fff7f8", "#6b2a3e", "#e5537d", "#fde4ea"),
      c("bo", "Vàng bơ", "Butter", "#f8df94", "#6d4413", "#fffcf1", "#5d4420", "#dd8a24", "#fcf1cf"),
      c("xanh", "Xanh trời", "Sky", "#aed4ee", "#1f4468", "#f6fbff", "#28455f", "#3f86bd", "#dfeffa"),
    ],
  },
  {
    key: "magazine", vi: "Tạp chí", en: "Magazine", noteVi: "Hai bạn lên bìa như một số tạp chí", noteEn: "The two of you on the cover of an issue",
    frame: "plain", tilt: false, sheet: "plain", title: "anton", hand: "montserrat", stickers: [],
    colors: [
      c("do", "Đỏ", "Red", "#1c1716", "#ff5148", "#ffffff", "#1b1817", "#d3202c", "#e9e5e1"),
      c("chanh", "Xanh chanh", "Lime", "#1a1c16", "#e4f36a", "#fdfef6", "#1c1f16", "#6f8a12", "#e6ead3"),
      c("coban", "Xanh cô-ban", "Cobalt", "#131a35", "#9dbcff", "#fbfcff", "#141c3b", "#2747d8", "#dde2f3"),
    ],
  },
  {
    key: "scrap", vi: "Sổ dán tay", en: "Scrapbook", noteVi: "Ảnh dán băng keo, hình dán, chữ viết tay", noteEn: "Taped photos, stickers and handwriting",
    frame: "tape", tilt: true, sheet: "grid", title: "patrick", hand: "patrick", stickers: s("gau-bong", "hoa-cuc", "may-anh", "ca-phe", "ngoi-sao", "thu-tim"),
    colors: [
      c("kraft", "Giấy kraft", "Kraft", "#c49d73", "#43290f", "#faf4e8", "#4b3620", "#c2553a", "#e9dac6"),
      c("denim", "Xanh denim", "Denim", "#4b648a", "#f7efdd", "#f8f6ee", "#2d3d57", "#d0793f", "#d6dfeb"),
      c("la", "Xanh lá", "Leaf", "#8aa078", "#24351b", "#f9f8ec", "#35452b", "#d06b5b", "#dfe8d5"),
    ],
  },
  {
    key: "polaroid", vi: "Polaroid", en: "Polaroid", noteVi: "Ảnh lấy liền viền trắng, màu kem sữa", noteEn: "Instant photos on soft pastel pages",
    frame: "polaroid", tilt: true, sheet: "plain", title: "dancing", hand: "patrick", stickers: s("tim-no", "may", "buom", "tulip-3d"),
    colors: [
      c("tim", "Tím oải hương", "Lavender", "#c9bde6", "#432f73", "#f6f2fd", "#46386b", "#8467c4", "#e9e2f7"),
      c("dao", "Cam đào", "Peach", "#f6c3a4", "#763a1c", "#fff6f0", "#66412e", "#e0784a", "#fde7da"),
      c("bac-ha", "Bạc hà", "Mint", "#b3dcc8", "#1f5240", "#f3fbf7", "#2c5144", "#3f9a77", "#ddf1e7"),
    ],
  },
  {
    key: "film", vi: "Cuộn phim", en: "Film roll", noteVi: "Trang đen, khung phim, ngày chụp màu cam", noteEn: "Black pages, film frames, an orange date stamp",
    frame: "film", tilt: false, sheet: "plain", title: "vt323", hand: "xanh", stickers: [],
    colors: [
      c("den", "Đen", "Black", "#141212", "#f6f0e6", "#1a1817", "#efe8dc", "#ff8a3c", "#38332f"),
      c("ruou", "Đỏ rượu", "Wine", "#3c1018", "#f8e7da", "#2b0d13", "#f5e3d8", "#ffa35c", "#5b2630"),
      c("dem", "Xanh đêm", "Midnight", "#101d30", "#e9f0f8", "#0f1a2a", "#e2eaf4", "#ffb35c", "#2b3d57"),
    ],
  },
  {
    key: "news", vi: "Tờ báo", en: "Newspaper", noteVi: "Số đặc biệt: chuyện hai người lên trang nhất", noteEn: "Special issue: your story on the front page",
    frame: "line", tilt: false, sheet: "paper", title: "prata", hand: "garamond", stickers: [],
    colors: [
      c("nga", "Trắng ngà", "Ivory", "#f1e9d8", "#1f1b16", "#f5efe2", "#28231d", "#8d2a22", "#d9cfbc"),
      c("hong", "Hồng nhạt", "Salmon", "#f6d9c8", "#2a1c18", "#f9e4d7", "#33231e", "#9a3b34", "#e6c5b4"),
      c("bac", "Xám bạc", "Silver", "#dfe2e1", "#191d1e", "#ebeeed", "#23292a", "#2f5a66", "#c3cac9"),
    ],
  },
  {
    key: "heart", vi: "Trái tim", en: "Sweetheart", noteVi: "Ảnh bìa cắt hình trái tim", noteEn: "A heart-shaped cover photo",
    frame: "white", tilt: true, sheet: "plain", title: "greatVibes", hand: "dancing", stickers: s("tim", "tim-lap-lanh", "tim-mui-ten", "hoa-hong", "nu-hon"),
    colors: [
      c("do", "Đỏ", "Red", "#c01f35", "#fff4ee", "#fff8f6", "#5c1a24", "#c01f35", "#f7d9d6"),
      c("hong", "Hồng phấn", "Blush", "#f4c4cc", "#8f2440", "#fffafa", "#6d2c3e", "#d4567a", "#fbe8ea"),
      c("mo-chin", "Đỏ rượu", "Burgundy", "#5a1626", "#f3d9c4", "#fcf6f1", "#4c1a26", "#9c3148", "#e5cfcc"),
    ],
  },
  {
    key: "minimal", vi: "Tối giản", en: "Minimal", noteVi: "Nhiều khoảng trắng, chữ nhỏ, chỉ có ảnh", noteEn: "White space, small type, just the photos",
    frame: "plain", tilt: false, sheet: "plain", title: "cormorant", hand: "montserrat", stickers: [],
    colors: [
      c("trang", "Trắng", "White", "#f7f5f1", "#2a2826", "#ffffff", "#2a2826", "#8b857c", "#e6e2dc"),
      c("xam", "Xám khói", "Smoke", "#8f9292", "#ffffff", "#fafafa", "#2f3232", "#7a7f7f", "#dcdedd"),
      c("den", "Đen", "Black", "#1d1c1b", "#f4f1ec", "#fdfcfa", "#1d1c1b", "#8a7b68", "#cfcac3"),
    ],
  },
  {
    key: "floral", vi: "Hoa ép", en: "Pressed flowers", noteVi: "Khung vòm và hoa thật ép giữa trang", noteEn: "Arched frames and real flowers between the pages",
    frame: "arch", tilt: false, sheet: "paper", title: "greatVibes", hand: "cormorant", stickers: h("peony-blush", "cosmos", "rose-pink-stem", "anemone-white", "ranunculus-pink"),
    colors: [
      c("kem", "Kem", "Cream", "#f3e8da", "#74503c", "#fcf7ef", "#4f3f34", "#b8715f", "#eadfd0"),
      c("la-xo", "Xanh lá xô", "Sage", "#cdd6c3", "#37452f", "#f8faf3", "#3c4736", "#a9616b", "#dfe6d7"),
      c("hong", "Hồng cánh sen", "Rose", "#efcdd0", "#7d3445", "#fef7f6", "#5a3640", "#bb5a72", "#f6e2e3"),
    ],
  },
  {
    key: "silk", vi: "Lụa đỏ", en: "Red silk", noteVi: "Bìa lụa, viền vàng đôi, ảnh trong khung bầu dục", noteEn: "A silk cover, double gold borders and an oval photo",
    frame: "corner", tilt: false, sheet: "paper", title: "playfair", hand: "garamond", stickers: [],
    colors: [
      c("do", "Đỏ son", "Crimson", "#9c1424", "#f1d08c", "#fbf3e4", "#4d1a18", "#a8202c", "#ecd2bd"),
      c("ngoc", "Xanh ngọc", "Jade", "#0f5450", "#ecd49a", "#f6f6ea", "#173f3c", "#17706a", "#cde0d8"),
      c("cham", "Xanh chàm", "Indigo", "#1b2a55", "#ecd49a", "#f7f3e8", "#202c50", "#3b4f8f", "#cfd5e6"),
    ],
  },
  {
    key: "music", vi: "Đĩa nhạc", en: "Now playing", noteVi: "Bìa là trình phát nhạc của hai bạn", noteEn: "Your song on a music-player cover",
    frame: "round", tilt: false, sheet: "plain", title: "quicksand", hand: "quicksand", stickers: s("not-nhac", "tai-nghe", "tim-vang", "ngoi-sao"),
    colors: [
      c("dem", "Tím đêm", "Night", "#2c2145", "#fbf6ff", "#f8f5fc", "#2f2549", "#8a5be0", "#d9cfec"),
      c("dao", "Hồng đào", "Peach pink", "#f3a6a0", "#4d1519", "#fff7f5", "#5a2527", "#dd5a58", "#fbdcd7"),
      c("bien", "Xanh biển", "Ocean", "#1f5f74", "#f0fbff", "#f3fafc", "#1c4452", "#1f8aa8", "#cbe4ec"),
    ],
  },
];

export const designId = (d: BookDesign, color: BookColor = d.colors[0]) => `${d.key}.${color.key}`;
export const ALL_DESIGN_IDS = DESIGNS.flatMap((d) => d.colors.map((x) => designId(d, x)));

/** Kiểu và màu của một designId; mã lạ trả null */
export function findDesign(id: string): { design: BookDesign; color: BookColor } | null {
  const [key, colorKey] = id.split(".");
  const design = DESIGNS.find((d) => d.key === key);
  const color = design?.colors.find((x) => x.key === colorKey);
  return design && color ? { design, color } : null;
}
/** Như findDesign nhưng mã lạ về mẫu đầu tiên (sách đã lưu luôn mở được) */
export const designOf = (id: string) => findDesign(id) ?? { design: DESIGNS[0], color: DESIGNS[0].colors[0] };

/**
 * Cách xếp ảnh trên một trang 100 × 140 (đơn vị = 1% bề ngang trang): [x, y, rộng, cao, độ nghiêng].
 * `text` là ô chữ; độ nghiêng chỉ áp dụng cho kiểu dán tay (`tilt`). `spots` là chỗ dán hình.
 * Khóa được lưu trong Photobook.content: đừng đổi tên.
 */
export type Box = [number, number, number, number, number];
export type Layout = { vi: string; en: string; boxes: Box[]; text: [number, number, number, number]; spots: [number, number, number, number][] };
export const LAYOUTS = {
  full: { vi: "Tràn trang", en: "Full page", boxes: [[0, 0, 100, 140, 0]], text: [8, 112, 84, 20], spots: [] },
  one: { vi: "Một ảnh dọc", en: "One portrait", boxes: [[11, 11, 78, 99, -1.5]], text: [11, 115, 78, 17], spots: [[79, 99, 17, 10], [3, 3, 16, -14]] },
  wide: { vi: "Một ảnh ngang", en: "One landscape", boxes: [[8, 32, 84, 58, 1.2]], text: [12, 98, 76, 26], spots: [[79, 81, 17, 8], [4, 24, 16, -12]] },
  two: { vi: "Hai ảnh ngang", en: "Two landscapes", boxes: [[10, 9, 80, 53, -1.2], [10, 67, 80, 53, 1.4]], text: [10, 124, 80, 12], spots: [[80, 55, 17, 10], [3, 111, 15, -10]] },
  duo: { vi: "Hai ảnh lệch", en: "Two offset", boxes: [[7, 9, 53, 70, -3.5], [40, 58, 53, 70, 2.5]], text: [65, 14, 29, 38], spots: [[10, 88, 20, -10], [84, 120, 14, 12]] },
  three: { vi: "Ba ảnh", en: "Three", boxes: [[9, 9, 82, 58, 0.8], [9, 72, 39, 49, -1.6], [52, 72, 39, 49, 1.6]], text: [9, 125, 82, 11], spots: [[42, 63, 16, 6]] },
  four: { vi: "Bốn ảnh", en: "Four", boxes: [[9, 9, 39.5, 54, -1.2], [51.5, 9, 39.5, 54, 1], [9, 68, 39.5, 54, 1.2], [51.5, 68, 39.5, 54, -1]], text: [9, 126, 82, 10], spots: [[42, 58, 16, 8]] },
  strip: { vi: "Dải photobooth", en: "Photo strip", boxes: [[13, 12, 38, 27, 0], [13, 42, 38, 27, 0], [13, 72, 38, 27, 0], [13, 102, 38, 27, 0]], text: [59, 38, 34, 64], spots: [[66, 12, 20, 10], [66, 110, 18, -10]] },
  words: { vi: "Chỉ có chữ", en: "Words only", boxes: [], text: [13, 22, 74, 96], spots: [[42, 8, 16, 0]] },
} satisfies Record<string, Layout>;
export type LayoutKey = keyof typeof LAYOUTS;
export const LAYOUT_KEYS = Object.keys(LAYOUTS) as LayoutKey[];
export const isLayout = (k: unknown): k is LayoutKey => typeof k === "string" && Object.hasOwn(LAYOUTS, k);

/** Số ảnh trên bìa: photobooth in dải bốn tấm, các kiểu khác một tấm */
export const coverSlots = (d: BookDesign) => (d.key === "booth" ? 4 : 1);
