/**
 * Dữ liệu ao cá của làng game (thuần cấu hình, dùng chung client và server).
 * Một loài mới là một object ở đây; không đổi `id` (DB lưu theo id).
 * Cá vớt lên vào kho nông sản dưới id `f_{loài}`; loài có `kitchen` gửi được vào bếp của quán.
 */

export type FishRarity = "common" | "rare" | "epic";
export type FishBody = "fish" | "long" | "flat" | "eel" | "shrimp" | "crab" | "fancy" | "arowana";

export interface FishDef {
  id: string;
  name: string;
  rarity: FishRarity;
  /** Giá một con giống */
  fry: number;
  /** Phút lớn tới trưởng thành, chỉ tính lúc cá còn no */
  growMin: number;
  /** Số phần thu được khi vớt một con trưởng thành */
  yield: number;
  /** Giá bán mỗi phần */
  price: number;
  exp: number;
  level: number;
  body: FishBody;
  /** Màu thân, bụng, vây; hoa văn */
  color: string;
  belly: string;
  fin: string;
  pattern?: "stripes" | "spots" | "patches" | "scales";
  /** Cảnh: chỉ bán, giá cao, mỗi con 1 phần */
  ornamental?: boolean;
  /** Chỉ có từ lưới may mắn mỗi ngày, không bán ở cửa hàng */
  netOnly?: boolean;
  /** Id nguyên liệu bếp */
  kitchen?: string;
}

const LIST: FishDef[] = [
  { id: "ro_phi", name: "Cá rô phi", rarity: "common", fry: 14, growMin: 15, yield: 3, price: 7, exp: 3, level: 1, body: "fish", color: "#64748b", belly: "#cbd5e1", fin: "#475569", pattern: "stripes", kitchen: "ca_loc" },
  { id: "chep", name: "Cá chép", rarity: "common", fry: 24, growMin: 40, yield: 4, price: 8, exp: 5, level: 1, body: "fish", color: "#ca8a04", belly: "#fde68a", fin: "#b45309", pattern: "scales", kitchen: "ca_loc" },
  { id: "bay_mau", name: "Cá bảy màu", rarity: "common", fry: 20, growMin: 25, yield: 1, price: 46, exp: 4, level: 2, body: "fancy", color: "#38bdf8", belly: "#e0f2fe", fin: "#f472b6", ornamental: true },
  { id: "tre", name: "Cá trê", rarity: "common", fry: 34, growMin: 60, yield: 4, price: 9, exp: 7, level: 3, body: "long", color: "#57534e", belly: "#d6d3d1", fin: "#44403c", kitchen: "ca_loc" },
  { id: "vang", name: "Cá vàng", rarity: "common", fry: 40, growMin: 80, yield: 1, price: 95, exp: 8, level: 3, body: "fancy", color: "#f97316", belly: "#fed7aa", fin: "#fb923c", ornamental: true },
  { id: "tom_cang", name: "Tôm càng xanh", rarity: "rare", fry: 60, growMin: 120, yield: 3, price: 16, exp: 11, level: 4, body: "shrimp", color: "#0ea5e9", belly: "#bae6fd", fin: "#f97316", kitchen: "tom" },
  { id: "loc", name: "Cá lóc", rarity: "common", fry: 50, growMin: 120, yield: 5, price: 9, exp: 11, level: 5, body: "long", color: "#3f6212", belly: "#d9f99d", fin: "#365314", pattern: "patches", kitchen: "ca_loc" },
  { id: "cua_dong", name: "Cua đồng", rarity: "rare", fry: 70, growMin: 180, yield: 3, price: 19, exp: 14, level: 6, body: "crab", color: "#a16207", belly: "#fde68a", fin: "#78350f", kitchen: "cua" },
  { id: "tram", name: "Cá trắm cỏ", rarity: "common", fry: 60, growMin: 180, yield: 6, price: 9, exp: 14, level: 6, body: "long", color: "#65a30d", belly: "#ecfccb", fin: "#4d7c0f", pattern: "scales", kitchen: "ca_loc" },
  { id: "luon", name: "Lươn", rarity: "rare", fry: 90, growMin: 200, yield: 4, price: 17, exp: 15, level: 7, body: "eel", color: "#854d0e", belly: "#facc15", fin: "#713f12" },
  { id: "koi", name: "Cá Koi", rarity: "rare", fry: 120, growMin: 240, yield: 1, price: 270, exp: 18, level: 7, body: "fish", color: "#fafaf9", belly: "#fff", fin: "#fecaca", pattern: "patches", ornamental: true },
  { id: "ca_hoi", name: "Cá hồi", rarity: "rare", fry: 140, growMin: 300, yield: 4, price: 32, exp: 22, level: 8, body: "fish", color: "#94a3b8", belly: "#fdba74", fin: "#64748b", pattern: "spots", kitchen: "ca_hoi" },
  { id: "dia", name: "Cá dĩa", rarity: "rare", fry: 160, growMin: 300, yield: 1, price: 340, exp: 22, level: 9, body: "flat", color: "#ef4444", belly: "#fde047", fin: "#2563eb", pattern: "stripes", ornamental: true },
  { id: "tam", name: "Cá tầm", rarity: "rare", fry: 200, growMin: 480, yield: 5, price: 46, exp: 30, level: 10, body: "long", color: "#475569", belly: "#e2e8f0", fin: "#334155", pattern: "spots" },
  { id: "la_han", name: "Cá la hán", rarity: "epic", fry: 300, growMin: 600, yield: 1, price: 820, exp: 40, level: 11, body: "fish", color: "#be123c", belly: "#fda4af", fin: "#881337", pattern: "spots", ornamental: true },
  { id: "ca_rong", name: "Cá rồng", rarity: "epic", fry: 420, growMin: 720, yield: 1, price: 1150, exp: 50, level: 12, body: "arowana", color: "#dc2626", belly: "#fde047", fin: "#b91c1c", pattern: "scales", ornamental: true },
  { id: "chep_vang", name: "Chép vàng may mắn", rarity: "epic", fry: 0, growMin: 180, yield: 1, price: 600, exp: 40, level: 1, body: "fancy", color: "#facc15", belly: "#fef9c3", fin: "#f59e0b", pattern: "scales", ornamental: true, netOnly: true },
];

export const FISH: Record<string, FishDef> = Object.fromEntries(LIST.map((f) => [f.id, f]));
export const FISH_LIST: readonly FishDef[] = LIST;

/** Id trong kho nông sản của phần cá vớt lên */
export const fishItemId = (kind: string) => `f_${kind}`;
export const fishOfItem = (itemId: string) => (itemId.startsWith("f_") ? FISH[itemId.slice(2)] : undefined);

export const RARITY_LABEL: Record<FishRarity, string> = { common: "Thường", rare: "Hiếm", epic: "Quý" };

export const POND = {
  startCap: 6,
  maxCap: 30,
  capStep: 2,
  /** Cho cả ao ăn: mỗi con 1 lúa hoặc ngô trong kho, hết thì trả `feedCoins` vàng; no thêm 4 giờ, dồn tối đa 12 giờ */
  feedCoins: 3,
  feedHours: 4,
  maxFedHours: 12,
  /** Mỗi lần cho ăn hẹn 0–2 sự cố (rêu, rác, nước đục) trong `eventWindowHours` tới; mỗi sự cố chưa dọn lúc vớt trừ 10%, tối thiểu 70% */
  maxEvents: 2,
  eventWindowHours: 4,
  eventPenalty: 0.1,
  minYieldPct: 0.7,
  /** Câu trộm: mỗi người một lần mỗi con, 1 phần; chủ giữ ít nhất 65% */
  keepPct: 0.65,
  stealExp: 2,
  /** Lần đầu vớt được một loài: nhân EXP */
  firstCatchExp: 3,
  /** Lưới may mắn mỗi ngày: một con giống miễn phí; tỉ lệ ra chép vàng / loài hiếm */
  netGoldPct: 0.06,
  netRarePct: 0.2,
} as const;

/** Lần mở rộng ao kế tiếp (từ sức chứa hiện tại) */
export function pondUnlock(cap: number): { level: number; cost: number } | null {
  if (cap >= POND.maxCap) return null;
  const n = (cap - POND.startCap) / POND.capStep;
  return { level: 2 + n, cost: 300 + n * 260 };
}

export type FishStage = 0 | 1 | 2 | 3;
export const FISH_STAGE_LABEL = ["Cá bột", "Cá con", "Cá nhỡ", "Trưởng thành"] as const;
/** Cỡ hiển thị theo giai đoạn (tỉ lệ so với con trưởng thành) */
export const STAGE_SCALE = [0.38, 0.58, 0.8, 1] as const;

export type PondEventKind = "algae" | "trash" | "murky";
export const POND_EVENT_LABEL: Record<PondEventKind, string> = { algae: "Vớt rêu", trash: "Nhặt rác", murky: "Thay nước" };

/* ───────── Ảnh thay thế (Admin → Trang trí → Nông trại) ───────── */

export interface PondSpriteAsset {
  id: string;
  name: string;
  group: "fish" | "scene";
  description: string;
}

export const POND_SPRITE_ASSETS: readonly PondSpriteAsset[] = [
  ...LIST.map((f): PondSpriteAsset => ({ id: `pond_fish_${f.id}`, name: f.name, group: "fish", description: "Nhìn ngang, đầu quay sang phải; dùng cho mọi cỡ và biểu tượng trong kho" })),
  { id: "pond_bg", name: "Nền ao", group: "scene", description: "Ảnh nền cả ao (ngang, khoảng 16:10), thay cho nền vẽ" },
  { id: "pond_algae", name: "Rêu", group: "scene", description: "Sự cố trên mặt nước" },
  { id: "pond_trash", name: "Rác", group: "scene", description: "Sự cố trên mặt nước" },
  { id: "pond_murky", name: "Nước đục", group: "scene", description: "Bọt bùn trên mặt nước" },
  { id: "pond_food", name: "Thức ăn cho cá", group: "scene", description: "Rắc khi cho ăn" },
  { id: "pond_net", name: "Lưới may mắn", group: "scene", description: "Nút thả lưới mỗi ngày" },
];

export const POND_SPRITE_IDS: ReadonlySet<string> = new Set(POND_SPRITE_ASSETS.map((a) => a.id));
