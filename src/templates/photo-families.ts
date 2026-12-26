import { PHOTO_SWATCHES } from "./photo-swatches";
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
] as const;

export type PhotoFamily = (typeof PHOTO_FAMILIES)[number]["key"];

const IDS = Object.keys(PHOTO_SWATCHES) as PhotoOpeningId[];

export const familyOf = (id: PhotoOpeningId): PhotoFamily => PHOTO_FAMILIES.find((f) => id.startsWith(f.key))!.key;
export const openingThumb = (id: PhotoOpeningId) => `/mo-thiep/${id}/thumb.webp`;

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
  return IDS.filter((id) => familyOf(id) === key)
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

/** "Giấy kem, sáp xanh navy, nền be" */
export function openingColors(id: PhotoOpeningId, lang: "vi" | "en") {
  const [paper, wax, cloth] = PHOTO_SWATCHES[id].map((c) => colorName(c, lang));
  return lang === "en" ? `${paper} paper, ${wax} seal, ${cloth} backdrop` : `Giấy ${paper}, sáp ${wax}, nền ${cloth}`;
}
