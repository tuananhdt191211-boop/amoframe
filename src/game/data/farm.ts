/**
 * Dữ liệu nông trại của làng game (thuần cấu hình, dùng chung client và server).
 * Một loại cây, vật nuôi hay phân bón mới là một object ở đây; không đổi `id` (DB lưu theo id).
 * Nông sản có `kitchen` gửi được vào kho nguyên liệu của quán (id trong ingredients.ts).
 */

import { fishOfItem } from "./pond";

export type CropShape = "leafy" | "round" | "root" | "grain" | "bush" | "vine" | "mushroom" | "flower" | "tall";

export interface CropDef {
  id: string;
  name: string;
  /** Giá hạt giống (vàng) cho một ô */
  seed: number;
  /** Thời gian lớn tới chín, phút (vụ đầu) */
  growMin: number;
  /** Số nông sản một ô cho mỗi vụ (trước khi trừ sâu / cỏ / khô và bị hái trộm) */
  yield: number;
  /** Giá bán mỗi nông sản ở chợ */
  price: number;
  /** EXP mỗi lần thu hoạch một ô */
  exp: number;
  level: number;
  /** Số vụ một lần gieo; vụ sau mọc lại từ cây non, mất `regrowPct` thời gian */
  seasons: number;
  shape: CropShape;
  /** Màu quả / củ / hạt, màu lá */
  fruit: string;
  leaf: string;
  /** Id nguyên liệu bếp tương ứng */
  kitchen?: string;
}

export const REGROW_PCT = 0.6;

const C = (c: CropDef) => c;

const LIST: CropDef[] = [
  C({ id: "rau_thom", name: "Rau thơm", seed: 8, growMin: 5, yield: 10, price: 2, exp: 2, level: 1, seasons: 1, shape: "leafy", fruit: "#4ade80", leaf: "#16a34a", kitchen: "rau_thom" }),
  C({ id: "ca_chua", name: "Cà chua", seed: 20, growMin: 20, yield: 12, price: 3, exp: 4, level: 1, seasons: 2, shape: "round", fruit: "#ef4444", leaf: "#15803d", kitchen: "ca_chua" }),
  C({ id: "ot", name: "Ớt", seed: 16, growMin: 15, yield: 14, price: 2, exp: 3, level: 2, seasons: 1, shape: "round", fruit: "#dc2626", leaf: "#166534", kitchen: "ot" }),
  C({ id: "hanh_toi", name: "Hành tỏi", seed: 22, growMin: 30, yield: 12, price: 3, exp: 5, level: 2, seasons: 1, shape: "root", fruit: "#f5d0fe", leaf: "#65a30d", kitchen: "hanh_toi" }),
  C({ id: "la_que", name: "Húng quế", seed: 30, growMin: 45, yield: 10, price: 5, exp: 6, level: 3, seasons: 1, shape: "leafy", fruit: "#15803d", leaf: "#14532d", kitchen: "la_que" }),
  C({ id: "khoai_tay", name: "Khoai tây", seed: 34, growMin: 60, yield: 14, price: 4, exp: 8, level: 3, seasons: 1, shape: "root", fruit: "#d6b26b", leaf: "#4d7c0f", kitchen: "khoai_tay" }),
  C({ id: "lua", name: "Lúa", seed: 30, growMin: 90, yield: 18, price: 3, exp: 9, level: 4, seasons: 1, shape: "grain", fruit: "#eab308", leaf: "#84cc16", kitchen: "gao" }),
  C({ id: "ngo", name: "Ngô", seed: 26, growMin: 60, yield: 12, price: 3, exp: 7, level: 4, seasons: 1, shape: "tall", fruit: "#facc15", leaf: "#65a30d" }),
  C({ id: "dau_xanh", name: "Đậu xanh", seed: 40, growMin: 120, yield: 16, price: 4, exp: 11, level: 5, seasons: 2, shape: "vine", fruit: "#84cc16", leaf: "#3f6212", kitchen: "dau_xanh" }),
  C({ id: "huong_duong", name: "Hướng dương", seed: 45, growMin: 150, yield: 10, price: 8, exp: 12, level: 5, seasons: 1, shape: "flower", fruit: "#facc15", leaf: "#4d7c0f" }),
  C({ id: "chanh", name: "Chanh", seed: 60, growMin: 180, yield: 18, price: 4, exp: 14, level: 6, seasons: 2, shape: "bush", fruit: "#a3e635", leaf: "#166534", kitchen: "chanh" }),
  C({ id: "nam", name: "Nấm", seed: 70, growMin: 180, yield: 14, price: 7, exp: 15, level: 6, seasons: 1, shape: "mushroom", fruit: "#d6d3d1", leaf: "#78716c", kitchen: "nam" }),
  C({ id: "sa_rieng", name: "Sả", seed: 55, growMin: 200, yield: 16, price: 4, exp: 15, level: 7, seasons: 2, shape: "tall", fruit: "#bef264", leaf: "#65a30d", kitchen: "sa_rieng" }),
  C({ id: "dau_tay", name: "Dâu tây", seed: 90, growMin: 240, yield: 14, price: 9, exp: 18, level: 7, seasons: 3, shape: "bush", fruit: "#fb7185", leaf: "#15803d", kitchen: "dau_tay" }),
  C({ id: "dau_phong", name: "Đậu phộng", seed: 80, growMin: 300, yield: 20, price: 5, exp: 20, level: 8, seasons: 1, shape: "root", fruit: "#d97706", leaf: "#4d7c0f", kitchen: "dau_phong" }),
  C({ id: "bi_ngo", name: "Bí ngô", seed: 110, growMin: 360, yield: 8, price: 18, exp: 24, level: 8, seasons: 1, shape: "vine", fruit: "#f97316", leaf: "#4d7c0f" }),
  C({ id: "tra", name: "Chè xanh", seed: 120, growMin: 360, yield: 20, price: 6, exp: 24, level: 9, seasons: 3, shape: "bush", fruit: "#65a30d", leaf: "#14532d", kitchen: "tra" }),
  C({ id: "dua_hau", name: "Dưa hấu", seed: 150, growMin: 480, yield: 8, price: 26, exp: 30, level: 10, seasons: 1, shape: "vine", fruit: "#16a34a", leaf: "#365314" }),
  C({ id: "ca_phe", name: "Cà phê", seed: 180, growMin: 480, yield: 22, price: 9, exp: 32, level: 11, seasons: 3, shape: "bush", fruit: "#b91c1c", leaf: "#14532d", kitchen: "ca_phe" }),
  C({ id: "bo_trai", name: "Bơ sáp", seed: 220, growMin: 600, yield: 12, price: 22, exp: 38, level: 12, seasons: 2, shape: "bush", fruit: "#65a30d", leaf: "#14532d", kitchen: "bo_trai" }),
];

export const CROPS: Record<string, CropDef> = Object.fromEntries(LIST.map((c) => [c.id, c]));
export const CROP_LIST: readonly CropDef[] = LIST;

/* ───────── Vật nuôi ───────── */

export interface AnimalDef {
  id: string;
  name: string;
  cost: number;
  level: number;
  /** Sản phẩm (id trong PRODUCTS) */
  product: string;
  /** Phút cho một sản phẩm, chỉ tính khi còn no (needsFeed) */
  everyMin: number;
  /** Tối đa sản phẩm chờ nhặt */
  cap: number;
  exp: number;
  /** false: không cần cho ăn (tổ ong) */
  needsFeed: boolean;
  /** Một lần cho ăn: số ngô trong kho, hoặc số vàng nếu hết ngô; no thêm `feedHours` (tối đa FARM.maxFedHours) */
  feedCorn: number;
  feedCoins: number;
}

export const ANIMAL_LIST: readonly AnimalDef[] = [
  { id: "ga", name: "Gà mái", cost: 150, level: 2, product: "trung", everyMin: 30, cap: 4, exp: 2, needsFeed: true, feedCorn: 1, feedCoins: 8 },
  { id: "vit", name: "Vịt bầu", cost: 260, level: 3, product: "trung_vit", everyMin: 45, cap: 4, exp: 3, needsFeed: true, feedCorn: 1, feedCoins: 10 },
  { id: "bo", name: "Bò sữa", cost: 480, level: 5, product: "sua", everyMin: 60, cap: 3, exp: 5, needsFeed: true, feedCorn: 2, feedCoins: 20 },
  { id: "cuu", name: "Cừu", cost: 620, level: 7, product: "len", everyMin: 120, cap: 2, exp: 8, needsFeed: true, feedCorn: 2, feedCoins: 24 },
  { id: "ong", name: "Tổ ong", cost: 700, level: 6, product: "mat_ong", everyMin: 90, cap: 3, exp: 6, needsFeed: false, feedCorn: 0, feedCoins: 0 },
];
export const ANIMALS: Record<string, AnimalDef> = Object.fromEntries(ANIMAL_LIST.map((a) => [a.id, a]));

export interface ProductDef {
  id: string;
  name: string;
  price: number;
  kitchen?: string;
}

export const PRODUCTS: Record<string, ProductDef> = {
  trung: { id: "trung", name: "Trứng gà", price: 5, kitchen: "trung" },
  trung_vit: { id: "trung_vit", name: "Trứng vịt", price: 8 },
  sua: { id: "sua", name: "Sữa bò", price: 9, kitchen: "sua" },
  len: { id: "len", name: "Lông cừu", price: 30 },
  mat_ong: { id: "mat_ong", name: "Mật ong", price: 12, kitchen: "mat_ong" },
};

/** Tên, giá bán và nguyên liệu bếp của một món trong kho (nông sản hoặc sản phẩm vật nuôi) */
export function barnItem(id: string): { id: string; name: string; price: number; kitchen?: string } | null {
  const c = CROPS[id];
  if (c) return { id, name: c.name, price: c.price, kitchen: c.kitchen };
  const f = fishOfItem(id);
  if (f) return { id, name: f.name, price: f.price, kitchen: f.kitchen };
  return PRODUCTS[id] ?? null;
}

/* ───────── Phân bón, chó giữ nhà, mở ô ───────── */

export interface FertilizerDef {
  id: string;
  name: string;
  cost: number;
  level: number;
  /** Rút ngắn bằng tỉ lệ này của tổng thời gian vụ (không quá thời gian còn lại) */
  cut: number;
}

export const FERTILIZERS: readonly FertilizerDef[] = [
  { id: "thuong", name: "Phân thường", cost: 12, level: 1, cut: 0.2 },
  { id: "tot", name: "Phân hữu cơ", cost: 30, level: 5, cut: 0.4 },
];

export const FARM = {
  startPlots: 6,
  maxPlots: 24,
  /** Cột của lưới ô đất (6 x 4) */
  cols: 6,
  /** Mỗi sự cố chưa xử lý lúc thu hoạch trừ 15% sản lượng, tối thiểu còn 55% */
  eventPenalty: 0.15,
  minYieldPct: 0.55,
  /** Mỗi vụ: 0–3 sự cố (cỏ / sâu / khô) xuất hiện trong khoảng 15–90% thời gian vụ */
  maxEvents: 3,
  /** Hái trộm: mỗi người một lần mỗi ô mỗi vụ, 1–3 nông sản; chủ luôn giữ ít nhất 65% */
  stealMin: 1,
  stealMax: 3,
  keepPct: 0.65,
  stealExp: 1,
  /** Chó giữ nhà: giá mua, giá một bữa, no 24 giờ, tỉ lệ bắt được kẻ trộm, phạt kẻ trộm */
  dogCost: 500,
  dogLevel: 3,
  dogMealCoins: 30,
  dogMealHours: 24,
  dogCatchPct: 0.3,
  dogFine: 15,
  /** Giúp bạn (nhổ cỏ, bắt sâu, tưới): thưởng người giúp; tối đa mỗi ngày cho một nhà và tổng cộng */
  helpCoins: 2,
  helpExp: 3,
  helpsPerHost: 10,
  helpsPerDay: 40,
  /** Chủ tự xử lý sự cố, xới đất khô héo, gieo hạt */
  tendExp: 1,
  hoeExp: 1,
  /** Cho ăn: no thêm 4 giờ, dồn tối đa 12 giờ */
  feedHours: 4,
  maxFedHours: 12,
  logKeep: 30,
} as const;

/** Vật nuôi tối đa theo cấp */
export const maxAnimals = (level: number) => Math.min(10, 2 + Math.floor(level / 2));

/** Ô thứ `index` (0-based): cấp cần và giá mở */
export function plotUnlock(index: number): { level: number; cost: number } {
  const n = index - FARM.startPlots;
  return { level: 2 + Math.floor(n / 2), cost: 200 + n * 180 };
}

/* ───────── Ảnh thay thế (Admin → Trang trí → Nông trại) ───────── */

export interface FarmSpriteAsset {
  id: string;
  name: string;
  group: "crop" | "animal" | "scene";
  description: string;
}

export const CROP_STAGE_LABEL = ["Hạt mới gieo", "Mầm", "Cây non", "Ra hoa", "Chín"] as const;

/** Mọi ảnh của nông trại có thể thay bằng ảnh tải lên (nền trong suốt, góc nhìn chéo từ trên) */
export const FARM_SPRITE_ASSETS: readonly FarmSpriteAsset[] = [
  ...LIST.flatMap((c): FarmSpriteAsset[] => [
    { id: `farm_crop_${c.id}_s2`, name: `${c.name}: cây non`, group: "crop", description: "Cây đang lớn trên luống" },
    { id: `farm_crop_${c.id}_s3`, name: `${c.name}: ra hoa`, group: "crop", description: "Sắp chín" },
    { id: `farm_crop_${c.id}`, name: `${c.name}: chín`, group: "crop", description: "Cây chín trên luống" },
    { id: `farm_item_${c.id}`, name: `${c.name}: nông sản`, group: "crop", description: "Biểu tượng trong kho và cửa hàng" },
  ]),
  ...ANIMAL_LIST.flatMap((a): FarmSpriteAsset[] => [
    { id: `farm_animal_${a.id}`, name: a.name, group: "animal", description: "Vật nuôi trên đồng cỏ" },
    { id: `farm_item_${a.product}`, name: PRODUCTS[a.product].name, group: "animal", description: "Sản phẩm trong kho" },
  ]),
  { id: "farm_dog", name: "Chó giữ nhà", group: "animal", description: "Đứng cạnh chuồng chó" },
  { id: "farm_seed", name: "Hạt mới gieo", group: "scene", description: "Luống vừa gieo" },
  { id: "farm_sprout", name: "Mầm", group: "scene", description: "Mầm chung cho mọi cây" },
  { id: "farm_dead", name: "Cây khô héo", group: "scene", description: "Sau khi thu hoạch, cần xới" },
  { id: "farm_weed", name: "Cỏ dại", group: "scene", description: "Sự cố trên luống" },
  { id: "farm_bug", name: "Sâu", group: "scene", description: "Sự cố trên luống" },
  { id: "farm_house", name: "Nhà", group: "scene", description: "Nhà của nông trại" },
  { id: "farm_doghouse", name: "Chuồng chó", group: "scene", description: "Cạnh nhà" },
  { id: "farm_barn", name: "Kho thóc", group: "scene", description: "Mở kho nông sản" },
];

export const FARM_SPRITE_IDS: ReadonlySet<string> = new Set(FARM_SPRITE_ASSETS.map((a) => a.id));
