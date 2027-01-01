import { PHOTO_SWATCHES } from "./photo-swatches";
import { OBJECT_COLORS } from "./photo-objects";
import type { Opening } from "./index";
import type { PhotoOpeningId } from "./photo-openings";

/**
 * Nhóm các bộ màn mở dựng thật (photo-openings.ts) cho phần chọn màn mở: mỗi nhóm một kiểu, mỗi bộ trong nhóm một màu.
 * Khoá nhóm là phần đầu của tên bộ. `match`: màu nào của bộ đổi theo màu nhấn của thiệp (0 giấy, 1 sáp, 2 nền);
 * `paper`: giấy của nhóm có nhiều màu nên so cả với màu giấy của thiệp.
 */
export const PHOTO_FAMILIES = [
  { key: "giay-", vi: "Phong bì giấy, nến dấu", en: "Paper envelope, wax seal", match: 1, paper: true },
  { key: "cuon-", vi: "Cuộn thư, dải lụa và nến dấu", en: "Paper scroll, silk ribbon and seal", match: 1, paper: false },
  { key: "thu-gap-", vi: "Thư giấy dó buộc ruy băng", en: "Handmade-paper letter with ribbon", match: 2, paper: false },
  { key: "thu-hong-", vi: "Phong bì dập nổi hoa văn", en: "Embossed floral envelope", match: 1, paper: false },
  { key: "bo-cau-", vi: "Phong bì sáp vàng bồ câu", en: "Envelope with a golden dove seal", match: 0, paper: false },
  { key: "phong-bi-hong-dat", vi: "Phong bì nắp lượn sóng", en: "Wavy-flap envelope", match: 0, paper: false },
  // Đồ vật và khung cảnh (một màu chính, không có sáp)
  { key: "quat-", vi: "Quạt giấy xoè", en: "Paper fan", match: 0, paper: false },
  { key: "hoa-", vi: "Hoa nở trên mặt nước", en: "Flower opening on water", match: 0, paper: false },
  { key: "canh-", vi: "Thiệp hai cánh dập nổi", en: "Embossed gatefold card", match: 0, paper: false },
  { key: "gap-", vi: "Thiệp gập, đai lụa", en: "Folded card, silk band", match: 0, paper: false },
  { key: "tim-", vi: "Thiệp trái tim", en: "Heart card", match: 0, paper: false },
  { key: "sach-", vi: "Sách bọc vải", en: "Cloth-bound book", match: 0, paper: false },
  { key: "gapba-", vi: "Thư gập ba, nến dấu", en: "Tri-fold letter, wax seal", match: 0, paper: false },
  { key: "lua-", vi: "Giấy can, dải lụa", en: "Vellum and silk ribbon", match: 0, paper: false },
  { key: "ve-", vi: "Vé trong bao da", en: "Ticket in a leather sleeve", match: 0, paper: false },
  { key: "qua-", vi: "Hộp quà thắt nơ", en: "Gift box with a bow", match: 0, paper: false },
  { key: "trap-", vi: "Tráp sơn mài", en: "Lacquer box", match: 0, paper: false },
  { key: "nhan-", vi: "Hộp nhẫn nhung", en: "Velvet ring box", match: 0, paper: false },
  { key: "rem-", vi: "Rèm nhung", en: "Velvet curtain", match: 0, paper: false },
  { key: "cua-", vi: "Cửa gỗ mở ra vườn", en: "Wooden doors", match: 0, paper: false },
  { key: "anh-", vi: "Xấp ảnh cưới", en: "Stack of photos", match: 0, paper: false },
  { key: "pola-", vi: "Ảnh polaroid", en: "Polaroid", match: 2, paper: false },
  { key: "phim-", vi: "Bảng quay phim", en: "Film clapperboard", match: 0, paper: false },
  { key: "kinh-", vi: "Ống kính máy ảnh", en: "Camera lens", match: 0, paper: false },
  { key: "dia-", vi: "Đĩa than", en: "Vinyl record", match: 0, paper: false },
  { key: "bong-", vi: "Bóng bay", en: "Balloons", match: 0, paper: false },
  { key: "may-", vi: "Mây trời", en: "Clouds", match: 2, paper: false },
  { key: "den-", vi: "Đèn trời", en: "Sky lanterns", match: 2, paper: false },
  { key: "tuyet-", vi: "Quả cầu tuyết", en: "Snow globe", match: 2, paper: false },
  { key: "ly-", vi: "Ly sâm panh", en: "Champagne glasses", match: 2, paper: false },
  // Bộ làm mới (tháng 1/2027), có cả phim đóng
  { key: "mat-", vi: "Mặt dây chuyền bầu dục", en: "Oval locket", match: 1, paper: false },
] as const;

export type PhotoFamily = (typeof PHOTO_FAMILIES)[number]["key"];

export const familyOf = (id: PhotoOpeningId): PhotoFamily => PHOTO_FAMILIES.find((f) => id.startsWith(f.key))!.key;
const BY_FAMILY = new Map<PhotoFamily, PhotoOpeningId[]>(PHOTO_FAMILIES.map((f) => [f.key, []]));
for (const id of Object.keys(PHOTO_SWATCHES) as PhotoOpeningId[]) BY_FAMILY.get(familyOf(id))!.push(id);
export const openingThumb = (id: PhotoOpeningId) => `/mo-thiep/${id}/thumb.webp`;

/** Kiểu màn mở từng vẽ bằng code nay mở bằng bản dựng thật của nhóm này; thiệp cũ đã lưu và mẫu đều đi qua bảng */
export const REBUILT: Partial<Record<Opening, PhotoFamily>> = {
  envelope: "giay-", seal: "giay-", scroll: "cuon-", fan: "quat-", bloom: "hoa-", gatefold: "canh-", emboss: "canh-", foldcard: "gap-", heart: "tim-", book: "sach-",
  letter: "gapba-", vellum: "lua-", silk: "lua-", ticket: "ve-", gift: "qua-", lacquer: "trap-", ringbox: "nhan-", curtain: "rem-", doors: "cua-", photos: "anh-", polaroid: "pola-",
  film: "phim-", iris: "kinh-", vinyl: "dia-", balloons: "bong-", clouds: "may-", lanterns: "den-", snowglobe: "tuyet-", champagne: "ly-",
};

/** Hex sang Oklab: khoảng cách trong không gian này gần với mắt nhìn */
function lab(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0815 * b);
  const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b);
  const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}

/** Sắc màu quan trọng hơn sáng tối: giấy chụp trong nắng luôn sẫm hơn màu chọn trên bảng */
function far(a: string, b: string) {
  const [x, y] = [lab(a), lab(b)];
  return Math.hypot((x[0] - y[0]) * 0.4, x[1] - y[1], x[2] - y[2]);
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Các bộ của một nhóm, màu hợp với thiệp nhất đứng trước. seal / paper: màu sáp và màu giấy của thiệp */
export function familySets(key: PhotoFamily, seal: string, paper: string): PhotoOpeningId[] {
  const f = PHOTO_FAMILIES.find((x) => x.key === key)!;
  const score = (id: PhotoOpeningId) => {
    const s = PHOTO_SWATCHES[id];
    return (HEX.test(seal) ? far(s[f.match], seal) : 0) + (f.paper && HEX.test(paper) ? far(s[0], paper) : 0);
  };
  return BY_FAMILY.get(key)!
    .map((id) => [score(id), id] as const)
    .sort((a, b) => a[0] - b[0])
    .map(([, id]) => id);
}

const NAMES: [string, string, string][] = [
  ["#e4e1da", "trắng ngà", "ivory"],
  ["#d9c9ac", "kem", "cream"],
  ["#c3b4a0", "be", "beige"],
  ["#a78463", "nâu nhạt", "light brown"],
  ["#5e4232", "nâu", "brown"],
  ["#b08a52", "vàng đồng", "bronze gold"],
  ["#7c6538", "vàng rêu", "olive gold"],
  ["#dfb4bb", "hồng phấn", "blush"],
  ["#b65a78", "hồng", "pink"],
  ["#9a6a70", "hồng đất", "dusty rose"],
  ["#d9a48e", "hồng đào", "peach"],
  ["#a8513b", "cam đất", "terracotta"],
  ["#a8382f", "đỏ", "red"],
  ["#5a1a22", "đỏ rượu", "burgundy"],
  ["#beb0ce", "tím nhạt", "lilac"],
  ["#614a74", "tím", "purple"],
  ["#aebcd2", "xanh nhạt", "pale blue"],
  ["#647688", "xanh khói", "smoke blue"],
  ["#33548a", "xanh dương", "blue"],
  ["#202c47", "xanh navy", "navy"],
  ["#93bab8", "xanh ngọc nhạt", "pale teal"],
  ["#2b6263", "xanh ngọc", "teal"],
  ["#a3ae8c", "xanh lá nhạt", "sage"],
  ["#5b6b47", "xanh rêu", "moss green"],
  ["#294a38", "xanh rừng", "forest green"],
  ["#c9c9c7", "xám nhạt", "light grey"],
  ["#8d9197", "xám", "grey"],
  ["#3a3a3a", "than", "charcoal"],
];

function colorName(hex: string, lang: "vi" | "en") {
  const best = NAMES.reduce((a, b) => (far(b[0], hex) + Math.abs(lab(b[0])[0] - lab(hex)[0]) * 0.4 < far(a[0], hex) + Math.abs(lab(a[0])[0] - lab(hex)[0]) * 0.4 ? b : a));
  return lang === "en" ? best[2] : best[1];
}

/** "Giấy kem, sáp xanh navy, nền be"; đồ vật và khung cảnh: "Màu đỏ rượu, nền kem" */
export function openingColors(id: PhotoOpeningId, lang: "vi" | "en") {
  if (id in OBJECT_COLORS) {
    const [main, , back] = PHOTO_SWATCHES[id].map((c) => colorName(c, lang));
    if (PHOTO_FAMILIES.find((f) => f.key === familyOf(id))!.match === 2) return lang === "en" ? `${back} backdrop` : `Nền ${back}`;
    return lang === "en" ? `${main}, ${back} backdrop` : `Màu ${main}, nền ${back}`;
  }
  const [paper, wax, cloth] = PHOTO_SWATCHES[id].map((c) => colorName(c, lang));
  return lang === "en" ? `${paper} paper, ${wax} seal, ${cloth} backdrop` : `Giấy ${paper}, sáp ${wax}, nền ${cloth}`;
}
