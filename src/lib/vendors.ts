/**
 * Dịch vụ cưới: danh bạ nhà cung cấp (studio, váy cưới, trang điểm, hoa…), dùng chung server và client.
 * Nhà cung cấp tự đăng ký ở /dashboard/vendors, admin duyệt ở /admin/vendors; trang công khai /vendors
 * gợi ý theo vị trí (định vị trình duyệt) hoặc tỉnh/thành được chọn, kèm sao đánh giá Google (src/lib/google-places.ts).
 */

import type { IconName } from "@/components/MenuIcon";

export const VENDOR_CATEGORIES = [
  { value: "chup-anh", label: "Chụp ảnh cưới", en: "Wedding photography", icon: "camera", google: "studio chụp ảnh cưới" },
  { value: "quay-phim", label: "Quay phim cưới", en: "Wedding videography", icon: "video", google: "quay phim phóng sự cưới" },
  { value: "vay-cuoi", label: "Váy cưới & áo dài", en: "Wedding dresses & áo dài", icon: "dress", google: "cho thuê váy cưới áo dài cưới" },
  { value: "vest", label: "Vest chú rể", en: "Groom suits", icon: "suit", google: "may cho thuê vest cưới chú rể" },
  { value: "trang-diem", label: "Trang điểm cô dâu", en: "Bridal make-up", icon: "brush", google: "trang điểm cô dâu makeup cưới" },
  { value: "hoa-cuoi", label: "Hoa cưới", en: "Wedding flowers", icon: "flower", google: "hoa cưới cầm tay cô dâu" },
  { value: "trap-an-hoi", label: "Tráp ăn hỏi", en: "Engagement trays", icon: "basket", google: "tráp ăn hỏi trọn gói" },
  { value: "trang-tri", label: "Trang trí, rạp cưới", en: "Decoration & tents", icon: "tent", google: "trang trí tiệc cưới rạp cưới" },
  { value: "nha-hang", label: "Nhà hàng tiệc cưới", en: "Wedding venues", icon: "dining", google: "nhà hàng tiệc cưới" },
  { value: "nhan-cuoi", label: "Nhẫn cưới", en: "Wedding rings", icon: "ring", google: "nhẫn cưới" },
  { value: "thiep-qua", label: "Thiệp & quà cưới", en: "Cards & favors", icon: "gift", google: "in thiệp cưới quà cưới" },
  { value: "xe-hoa", label: "Xe hoa", en: "Wedding cars", icon: "car", google: "cho thuê xe hoa cưới" },
  { value: "mc-am-nhac", label: "MC & âm nhạc", en: "MC & music", icon: "mic", google: "MC đám cưới ban nhạc đám cưới" },
] as const satisfies readonly { value: string; label: string; en: string; icon: IconName; google: string }[];

export type VendorCategory = (typeof VENDOR_CATEGORIES)[number]["value"];
export const isVendorCategory = (v: unknown): v is VendorCategory => VENDOR_CATEGORIES.some((c) => c.value === v);
export const vendorCategory = (v: string) => VENDOR_CATEGORIES.find((c) => c.value === v);
/**
 * Trang /vendors chỉ tập trung vào 3 mảng (chủ web chọn): studio chụp ảnh / quay phim, váy cô dâu, vest chú rể.
 * Mỗi mảng gom vài danh mục nhà cung cấp và có các "kiểu" con, mỗi kiểu là một câu tìm trên Google Maps
 * (kiểu có categories thì lọc danh bạ riêng theo đó). Các danh mục khác vẫn còn trong VENDOR_CATEGORIES
 * để không vỡ dữ liệu cũ, nhưng không hiện công khai và form đăng ký không cho chọn nữa.
 */
export const FOCUS = [
  {
    value: "studio",
    label: "Studio chụp ảnh",
    en: "Photo studios",
    short: "studio",
    shortEn: "studios",
    icon: "camera",
    categories: ["chup-anh", "quay-phim"],
    kinds: [
      { value: "", label: "Tất cả", en: "All", google: "studio chụp ảnh cưới" },
      { value: "album", label: "Album trong studio", en: "In-studio album", google: "studio chụp ảnh cưới phim trường", categories: ["chup-anh"] },
      { value: "ngoai-canh", label: "Pre-wedding ngoại cảnh", en: "Outdoor pre-wedding", google: "chụp ảnh cưới ngoại cảnh pre-wedding", categories: ["chup-anh"] },
      { value: "phong-su", label: "Phóng sự ngày cưới", en: "Wedding day reportage", google: "chụp ảnh phóng sự cưới", categories: ["chup-anh"] },
      { value: "quay-phim", label: "Quay phim cưới", en: "Wedding videography", google: "quay phim phóng sự cưới", categories: ["quay-phim"] },
    ],
  },
  {
    value: "vay-cuoi",
    label: "Váy cô dâu",
    en: "Bridal dresses",
    short: "tiệm váy cưới",
    shortEn: "bridal shops",
    icon: "dress",
    categories: ["vay-cuoi"],
    kinds: [
      { value: "", label: "Tất cả", en: "All", google: "váy cưới cô dâu" },
      { value: "thue", label: "Cho thuê váy", en: "Dress rental", google: "cho thuê váy cưới cô dâu" },
      { value: "may", label: "May / thiết kế", en: "Tailored / designer", google: "may váy cưới thiết kế" },
      { value: "ao-dai", label: "Áo dài cưới", en: "Wedding áo dài", google: "áo dài cưới cô dâu" },
    ],
  },
  {
    value: "vest",
    label: "Vest chú rể",
    en: "Groom suits",
    short: "tiệm vest",
    shortEn: "suit shops",
    icon: "suit",
    categories: ["vest"],
    kinds: [
      { value: "", label: "Tất cả", en: "All", google: "vest cưới chú rể" },
      { value: "thue", label: "Cho thuê vest", en: "Suit rental", google: "cho thuê vest cưới chú rể" },
      { value: "may", label: "May đo vest", en: "Tailored suits", google: "may đo vest nam chú rể" },
    ],
  },
] as const satisfies readonly {
  value: string;
  label: string;
  en: string;
  short: string;
  shortEn: string;
  icon: IconName;
  categories: readonly VendorCategory[];
  kinds: readonly { value: string; label: string; en: string; google: string; categories?: readonly VendorCategory[] }[];
}[];

export type Focus = (typeof FOCUS)[number];
/** Danh mục còn nhận đăng ký và hiện công khai */
export const ACTIVE_CATEGORIES: readonly string[] = FOCUS.flatMap((f) => f.categories);
/** Mảng chứa một danh mục (link cũ ?muc=chup-anh vẫn chạy), mặc định studio */
export const focusOf = (v: string | null | undefined): Focus => FOCUS.find((f) => f.value === v || (f.categories as readonly string[]).includes(v ?? "")) ?? FOCUS[0];

/** Bán kính lọc khi khách dùng "Gần tôi" (km) */
export const RADII = [3, 5, 10, 20] as const;

/** Danh mục có thể gắn Studio (portfolio ảnh) */
export const STUDIO_CATEGORIES: readonly string[] = ["chup-anh", "quay-phim"];

/**
 * 34 tỉnh, thành sau sắp xếp đơn vị hành chính (hiệu lực 1/7/2025). Tọa độ là trung tâm hành chính mới,
 * dùng để đoán tỉnh gần nhất từ định vị và làm tâm tìm kiếm Google khi khách chọn tỉnh.
 */
export const PROVINCES = [
  { value: "ha-noi", name: "Hà Nội", lat: 21.028, lng: 105.854 },
  { value: "ho-chi-minh", name: "TP. Hồ Chí Minh", lat: 10.776, lng: 106.701 },
  { value: "hai-phong", name: "Hải Phòng", lat: 20.856, lng: 106.683 },
  { value: "da-nang", name: "Đà Nẵng", lat: 16.054, lng: 108.202 },
  { value: "can-tho", name: "Cần Thơ", lat: 10.034, lng: 105.788 },
  { value: "hue", name: "Huế", lat: 16.463, lng: 107.59 },
  { value: "an-giang", name: "An Giang", lat: 10.012, lng: 105.081 },
  { value: "bac-ninh", name: "Bắc Ninh", lat: 21.273, lng: 106.194 },
  { value: "ca-mau", name: "Cà Mau", lat: 9.177, lng: 105.15 },
  { value: "cao-bang", name: "Cao Bằng", lat: 22.666, lng: 106.258 },
  { value: "dak-lak", name: "Đắk Lắk", lat: 12.667, lng: 108.038 },
  { value: "dien-bien", name: "Điện Biên", lat: 21.386, lng: 103.023 },
  { value: "dong-nai", name: "Đồng Nai", lat: 10.957, lng: 106.843 },
  { value: "dong-thap", name: "Đồng Tháp", lat: 10.36, lng: 106.36 },
  { value: "gia-lai", name: "Gia Lai", lat: 13.776, lng: 109.224 },
  { value: "ha-tinh", name: "Hà Tĩnh", lat: 18.343, lng: 105.906 },
  { value: "hung-yen", name: "Hưng Yên", lat: 20.646, lng: 106.051 },
  { value: "khanh-hoa", name: "Khánh Hòa", lat: 12.239, lng: 109.197 },
  { value: "lai-chau", name: "Lai Châu", lat: 22.396, lng: 103.458 },
  { value: "lam-dong", name: "Lâm Đồng", lat: 11.941, lng: 108.438 },
  { value: "lang-son", name: "Lạng Sơn", lat: 21.853, lng: 106.761 },
  { value: "lao-cai", name: "Lào Cai", lat: 21.722, lng: 104.911 },
  { value: "nghe-an", name: "Nghệ An", lat: 18.679, lng: 105.681 },
  { value: "ninh-binh", name: "Ninh Bình", lat: 20.254, lng: 105.975 },
  { value: "phu-tho", name: "Phú Thọ", lat: 21.322, lng: 105.402 },
  { value: "quang-ngai", name: "Quảng Ngãi", lat: 15.121, lng: 108.806 },
  { value: "quang-ninh", name: "Quảng Ninh", lat: 20.951, lng: 107.08 },
  { value: "quang-tri", name: "Quảng Trị", lat: 17.468, lng: 106.622 },
  { value: "son-la", name: "Sơn La", lat: 21.327, lng: 103.914 },
  { value: "tay-ninh", name: "Tây Ninh", lat: 10.536, lng: 106.413 },
  { value: "thai-nguyen", name: "Thái Nguyên", lat: 21.594, lng: 105.848 },
  { value: "thanh-hoa", name: "Thanh Hóa", lat: 19.807, lng: 105.776 },
  { value: "tuyen-quang", name: "Tuyên Quang", lat: 21.823, lng: 105.214 },
  { value: "vinh-long", name: "Vĩnh Long", lat: 10.254, lng: 105.972 },
] as const;

export type ProvinceCode = (typeof PROVINCES)[number]["value"];
export const isProvince = (v: unknown): v is ProvinceCode => PROVINCES.some((p) => p.value === v);
export const province = (v: string) => PROVINCES.find((p) => p.value === v);
export const provinceName = (v: string) => province(v)?.name ?? v;

export const VENDOR_LIMITS = {
  name: [3, 80],
  tagline: 120,
  description: 3000,
  images: 8,
  imageBytes: 15 * 1024 * 1024,
  /** Số trang mỗi tài khoản (admin không giới hạn) */
  perOwner: 5,
  perPage: 24,
  /** Bán kính (km) tính là "gần bạn" khi khách dùng định vị */
  nearKm: 60,
} as const;

export const VENDOR_TAG = "vendors";
export const vendorTag = (slug: string) => `vendor:${slug}`;

/** vendor/{userId}/{random}-lg.webp (+ -sm.webp), phát công khai qua /media */
export const VENDOR_KEY_RE = /^vendor\/(?:[a-z0-9]+\/[a-z0-9]+|seed\/[a-z0-9-]+)-(lg|sm)\.webp$/;
/** Nhận quản lý trang nhập sẵn (VendorClaim) */
export const CLAIM_LIMITS = { images: 5, note: 1000 } as const;
export const CLAIM_ROLES = [
  { value: "chu", label: "Chủ cơ sở", en: "Owner" },
  { value: "quan-ly", label: "Quản lý", en: "Manager" },
  { value: "nhan-vien", label: "Nhân viên được ủy quyền", en: "Authorized staff" },
  { value: "khac", label: "Khác", en: "Other" },
] as const;
export const claimRoleLabel = (v: string) => CLAIM_ROLES.find((r) => r.value === v)?.label ?? v;

/** Ảnh chứng minh khi nhận trang (claim/{userId}/…): riêng tư, /media luôn 403, admin xem qua /api/admin/claim-images */
export const CLAIM_KEY_RE = /^claim\/[a-z0-9]+\/[a-z0-9-]+\.webp$/;
export const vendorImageUrl = (key: string, size: "lg" | "sm" = "lg") => `/media/${size === "sm" ? key.replace(/-lg\.webp$/, "-sm.webp") : key}`;

/** Khoảng cách theo đường chim bay (km) */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Tỉnh có trung tâm gần tọa độ nhất (ước lượng, đủ để gợi ý; khách đổi được) */
export function nearestProvince(at: { lat: number; lng: number }) {
  return PROVINCES.reduce((best, p) => (distanceKm(at, p) < distanceKm(at, best) ? p : best), PROVINCES[0] as (typeof PROVINCES)[number]);
}

/** Tọa độ trong lãnh thổ Việt Nam (khung bao, gồm biển gần bờ) */
export const inVietnam = (lat: number, lng: number) => lat >= 8 && lat <= 23.5 && lng >= 102 && lng <= 110;

export const formatKm = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString("vi-VN", { maximumFractionDigits: km < 10 ? 1 : 0 })} km`);

export function formatPrice(vnd: number, lang: "vi" | "en" = "vi") {
  if (vnd >= 1_000_000) return `${(vnd / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}${lang === "en" ? "M" : " triệu"}`;
  if (vnd >= 1_000) return `${Math.round(vnd / 1_000)}k`;
  return `${vnd.toLocaleString("vi-VN")}đ`;
}

/** Link tìm địa điểm trên Google Maps (mở app Maps trên điện thoại) */
export function mapsSearchUrl(q: string, placeId?: string | null) {
  const u = new URLSearchParams({ api: "1", query: q, ...(placeId && { query_place_id: placeId }) });
  return `https://www.google.com/maps/search/?${u}`;
}

/** Tên gọi khác thường gặp trong ô "Khu vực" của Studio (đã bỏ dấu, chữ thường) */
const PROVINCE_ALIASES: Partial<Record<ProvinceCode, string[]>> = {
  "ho-chi-minh": ["ho chi minh", "sai gon", "saigon", "hcm", "tphcm", "tp hcm"],
  "ha-noi": ["ha noi", "hanoi"],
  "da-nang": ["da nang", "danang", "hoi an", "quang nam"],
  "hai-phong": ["hai phong", "hai duong"],
  "can-tho": ["can tho", "soc trang", "hau giang"],
  hue: ["hue", "thua thien"],
  "khanh-hoa": ["khanh hoa", "nha trang", "ninh thuan", "phan rang"],
  "lam-dong": ["lam dong", "da lat", "dalat", "phan thiet", "binh thuan", "dak nong"],
  "quang-ninh": ["quang ninh", "ha long"],
  "gia-lai": ["gia lai", "pleiku", "quy nhon", "binh dinh"],
  "dak-lak": ["dak lak", "buon ma thuot", "phu yen", "tuy hoa"],
  "dong-nai": ["dong nai", "bien hoa", "binh phuoc"],
  "tay-ninh": ["tay ninh", "long an"],
  "vinh-long": ["vinh long", "ben tre", "tra vinh"],
  "dong-thap": ["dong thap", "tien giang", "my tho"],
  "an-giang": ["an giang", "kien giang", "phu quoc", "rach gia"],
  "ca-mau": ["ca mau", "bac lieu"],
  "ninh-binh": ["ninh binh", "nam dinh", "ha nam"],
  "bac-ninh": ["bac ninh", "bac giang"],
  "hung-yen": ["hung yen", "thai binh"],
  "phu-tho": ["phu tho", "viet tri", "vinh phuc", "hoa binh"],
  "nghe-an": ["nghe an", "vinh"],
  "quang-tri": ["quang tri", "quang binh", "dong hoi"],
  "quang-ngai": ["quang ngai", "kon tum"],
  "lao-cai": ["lao cai", "sa pa", "sapa", "yen bai"],
  "thai-nguyen": ["thai nguyen", "bac kan"],
  "tuyen-quang": ["tuyen quang", "ha giang"],
};

function plain(s: string) {
  return ` ${s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
}

/** Ô "Khu vực" tự do của Studio có nhắc tới tỉnh này không (vd "Sài Gòn · nhận chụp toàn quốc") */
export function locationMatches(location: string | null | undefined, code: string) {
  if (!location) return false;
  const p = province(code);
  if (!p) return false;
  const text = plain(location);
  const names = [plain(p.name).trim().replace(/^tp /, ""), ...(PROVINCE_ALIASES[code as ProvinceCode] ?? [])];
  return names.some((n) => text.includes(` ${n} `));
}

/** Tỉnh/thành được nhắc tới trong một câu tự do (tìm bằng câu hỏi), ưu tiên tên dài nhất khớp được */
export function provinceInText(text: string): ProvinceCode | null {
  const t = plain(text);
  let best: { code: ProvinceCode; len: number } | null = null;
  for (const p of PROVINCES) {
    const code = p.value as ProvinceCode;
    for (const n of [plain(p.name).trim().replace(/^tp /, ""), ...(PROVINCE_ALIASES[code] ?? [])]) {
      if (t.includes(` ${n} `) && (!best || n.length > best.len)) best = { code, len: n.length };
    }
  }
  return best?.code ?? null;
}

/** Bỏ dấu, chữ thường, chỉ còn chữ số và khoảng trắng (có khoảng trắng hai đầu để khớp nguyên từ) */
export const plainText = plain;
