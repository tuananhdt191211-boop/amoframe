import { EXTERIOR_ITEMS, EXTERIOR_SLOTS, FLOOR_TILES, exteriorDecorBonus, exteriorSlotKey } from "../data/exterior";
import { FURNITURE, SELL_RATE } from "../data/furniture";
import { levelDef } from "../data/levels";
import { RECIPES } from "../data/recipes";
import { THEMES } from "../data/themes";
import { INGREDIENTS } from "../data/ingredients";
import type { CookSlotView, ExteriorState, InventoryItem, PlacedItem } from "../data/types";

/**
 * Luật kinh tế dùng chung cho client (xem trước) và server (quyết định thật).
 * Không phụ thuộc DB hay PixiJS.
 */

export const PILE_PREFIX = "ctr:";
export const pileUid = (recipeId: string) => `${PILE_PREFIX}${recipeId}`;
export const isPile = (s: Pick<CookSlotView, "stoveUid">) => s.stoveUid.startsWith(PILE_PREFIX);

export const UID_RE = /^[A-Za-z0-9_-]{3,40}$/;

export function newUid(prefix = "i") {
  const rnd = Math.random().toString(36).slice(2, 10);
  return `${prefix}${Date.now().toString(36)}${rnd}`;
}

/** Tổng điểm trang trí của cả quán (tầng 1 + tầng 2 + mặt tiền) */
export const decorScore = (layout: readonly PlacedItem[], layoutFloor2: readonly PlacedItem[] = [], exterior?: ExteriorState) =>
  layout.reduce((s, i) => s + (FURNITURE[i.itemId]?.decorBonus ?? 0), 0) +
  layoutFloor2.reduce((s, i) => s + (FURNITURE[i.itemId]?.decorBonus ?? 0), 0) +
  (exterior ? exteriorDecorBonus(exterior) : 0);

/** Trần độ nổi tiếng: trang trí và cấp càng cao thì quán càng "nổi" được */
export const popularityCap = (level: number, layout: readonly PlacedItem[]) => Math.min(100, 55 + level * 2 + decorScore(layout));

/** Số loại món quầy bày được cùng lúc */
export const counterCapacity = (layout: readonly PlacedItem[]) =>
  layout.reduce((s, i) => s + (FURNITURE[i.itemId]?.kind === "counter" ? (FURNITURE[i.itemId]?.capacity ?? 1) : 0), 0);

export const isUnlockedRecipe = (id: string, level: number) => !!RECIPES[id] && RECIPES[id].unlockLevel <= level;

export const menuLimit = (level: number) => levelDef(level).maxMenu;

export interface Owned {
  layout: readonly PlacedItem[];
  inventory: readonly InventoryItem[];
  wallTheme: string;
  floorTheme: string;
}

export interface CostResult {
  ok: boolean;
  errors: string[];
  buy: number;
  buyGems: number;
  refund: number;
  themes: number;
  /** Số vàng thay đổi (âm = phải trả) */
  delta: number;
  /** Số Kim Cương thay đổi (âm = phải trả) */
  deltaGems: number;
  bought: string[];
  sold: string[];
}

/**
 * So đồ đang sở hữu (layout + kho) giữa trước và sau khi trang trí:
 * uid mới = mua (trừ giá), uid biến mất = bán (hoàn 50%), uid cũ không được đổi sang món khác.
 * Đổi gạch nền/tường trả giá của mẫu mới.
 */
export function layoutCost(prev: Owned, next: Owned, level: number): CostResult {
  const errors: string[] = [];
  const before = new Map<string, string>();
  for (const i of [...prev.layout, ...prev.inventory]) before.set(i.uid, i.itemId);
  const after = new Map<string, string>();
  for (const i of [...next.layout, ...next.inventory]) {
    if (!UID_RE.test(i.uid)) errors.push("Mã món đồ không hợp lệ.");
    if (after.has(i.uid)) errors.push("Một món đồ xuất hiện hai lần.");
    after.set(i.uid, i.itemId);
  }
  let buy = 0;
  let buyGems = 0;
  let refund = 0;
  const bought: string[] = [];
  const sold: string[] = [];
  for (const [uid, itemId] of after) {
    const def = FURNITURE[itemId];
    if (!def) {
      errors.push("Có món đồ không còn trong danh mục.");
      continue;
    }
    const old = before.get(uid);
    if (old === undefined) {
      if (!def.buyable) errors.push(`${def.name} không bán trong cửa hàng.`);
      else if (def.unlockLevel > level) errors.push(`${def.name} mở ở cấp ${def.unlockLevel}.`);
      if (def.gemPrice && def.gemPrice > 0) buyGems += def.gemPrice;
      else buy += def.price;
      bought.push(uid);
    } else if (old !== itemId) errors.push("Không thể đổi món đồ đã mua sang món khác.");
  }
  for (const [uid, itemId] of before) {
    if (after.has(uid)) continue;
    const def = FURNITURE[itemId];
    if (def && !def.sellable) {
      errors.push(`Không thể bán ${def.name}.`);
      continue;
    }
    refund += Math.floor((def?.price ?? 0) * SELL_RATE);
    sold.push(uid);
  }
  // Bộ chủ đề trả tiền một lần khi bắt đầu dùng (cho tường hoặc sàn); phối sang phần kia thì miễn phí
  const newSets = new Set<string>();
  for (const [key, label] of [
    ["wallTheme", "tường"],
    ["floorTheme", "sàn"],
  ] as const) {
    if (next[key] === prev[key]) continue;
    const t = THEMES[next[key]];
    if (!t) errors.push(`Chủ đề ${label} không tồn tại.`);
    else if (t.unlockLevel > level) errors.push(`${t.name} mở ở cấp ${t.unlockLevel}.`);
    else if (t.id !== prev.wallTheme && t.id !== prev.floorTheme) newSets.add(t.id);
  }
  const themes = [...newSets].reduce((sum, id) => sum + (THEMES[id]?.price ?? 0), 0);
  return { ok: errors.length === 0, errors: [...new Set(errors)], buy, buyGems, refund, themes, delta: refund - buy - themes, deltaGems: -buyGems, bought, sold };
}

export function exteriorCost(prev: ExteriorState, next: ExteriorState, level: number) {
  const errors: string[] = [];
  const owned = new Set(prev.owned);
  const bought: string[] = [];
  let cost = 0;
  let gemCost = 0;
  for (const slot of EXTERIOR_SLOTS) {
    const id = next[exteriorSlotKey(slot)];
    const def = EXTERIOR_ITEMS[id];
    if (!def || def.slot !== slot) {
      errors.push("Mẫu ngoại thất không hợp lệ.");
      continue;
    }
    if (!owned.has(id)) {
      if (def.unlockLevel > level) errors.push(`${def.name} mở ở cấp ${def.unlockLevel}.`);
      else {
        if (def.gemPrice && def.gemPrice > 0) gemCost += def.gemPrice;
      else cost += def.price;
        owned.add(id);
        bought.push(id);
      }
    }
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)], cost, gemCost, bought, nextOwned: [...owned] };
}

export function floorTilesCost(
  prev: Readonly<Record<string, string>>,
  next: Readonly<Record<string, string>>,
  level: number,
  gridSize: number,
) {
  const errors: string[] = [];
  let cost = 0;
  for (const [k, tileId] of Object.entries(next)) {
    if (prev[k] === tileId) continue;
    const def = FLOOR_TILES[tileId];
    if (!def) {
      errors.push("Loại gạch lát không tồn tại.");
      continue;
    }
    const [gx, gy] = k.split(",").map(Number);
    if (!Number.isInteger(gx) || !Number.isInteger(gy) || gx < 0 || gy < 0 || gx >= gridSize || gy >= gridSize) {
      errors.push("Ô gạch nằm ngoài sàn quán.");
      continue;
    }
    if (def.unlockLevel > level) errors.push(`${def.name} mở ở cấp ${def.unlockLevel}.`);
    else cost += def.price;
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)], cost };
}

/** Quán mới: 1 cửa, 1 bếp, 1 quầy, 2 bàn, 2 ghế, 1 bồn rửa, 1 WC, 1 chậu cây (sàn 8×8) */
export function defaultLayout(): PlacedItem[] {
  return [
    { uid: "door0", itemId: "door", gx: 0, gy: 3, rot: 0 },
    { uid: "stove0", itemId: "stove_basic", gx: 1, gy: 0, rot: 0 },
    { uid: "counter0", itemId: "counter_wood", gx: 3, gy: 0, rot: 0 },
    { uid: "trash0", itemId: "trash_bin", gx: 7, gy: 0, rot: 0 },
    { uid: "table0", itemId: "table_wood", gx: 2, gy: 4, rot: 0 },
    { uid: "chair0", itemId: "chair_wood", gx: 1, gy: 4, rot: 0 },
    { uid: "table1", itemId: "table_wood", gx: 5, gy: 4, rot: 0 },
    { uid: "chair1", itemId: "chair_wood", gx: 6, gy: 4, rot: 0 },
    { uid: "plant0", itemId: "plant_pot", gx: 0, gy: 6, rot: 0 },
    { uid: "wc0", itemId: "toilet_stall", gx: 0, gy: 2, rot: 0 },
  ];
}

export const DEFAULT_MENU = ["banh_mi_op_la", "tra_chanh_huong_duong"];

/** Sàn rộng ra (lên cấp): cửa dời ra hàng mặt tiền mới, đồ khác giữ nguyên chỗ */
export function growLayout(layout: readonly PlacedItem[], newSize: number): PlacedItem[] {
  return layout.map((i) => (FURNITURE[i.itemId]?.kind === "door" ? { ...i, gx: 0, gy: Math.min(i.gy, newSize - 1) } : i));
}

const VN_OFFSET = 7 * 3600_000;
/** Mốc 0 giờ (giờ Việt Nam) của ngày chứa `d` */
export const vnDayStart = (d: Date) => new Date(Math.floor((d.getTime() + VN_OFFSET) / 86_400_000) * 86_400_000 - VN_OFFSET);

/** "YYYY-MM-DD" theo giờ Việt Nam */
export const vnDayKey = (d: Date) => new Date(d.getTime() + VN_OFFSET).toISOString().slice(0, 10);

/** Khoá tuần theo giờ Việt Nam (tuần bắt đầu thứ Hai): ngày thứ Hai đầu tuần, "YYYY-MM-DD" */
export function vnWeekKey(d: Date) {
  const local = new Date(d.getTime() + VN_OFFSET);
  const dow = (local.getUTCDay() + 6) % 7;
  return new Date(local.getTime() - dow * 86_400_000).toISOString().slice(0, 10);
}

/** Giây kiên nhẫn khách được cộng thêm nhờ đồ trang trí (tối đa 15) */
export const patienceBonus = (layout: readonly PlacedItem[]) => Math.min(15, layout.reduce((s, i) => s + (FURNITURE[i.itemId]?.patienceBonus ?? 0), 0));

export const hasRestArea = (layout: readonly PlacedItem[]) => layout.some((i) => FURNITURE[i.itemId]?.kind === "rest");

/* ───────── Nguyên liệu ───────── */

export type Pantry = Record<string, number>;

/** Đọc kho nguyên liệu từ JSON (bỏ khoá lạ, số âm) */
export function parsePantry(v: unknown): Pantry {
  const out: Pantry = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
    const q = Math.floor(Number(n));
    if (INGREDIENTS[k] && q > 0) out[k] = Math.min(q, 99_999);
  }
  return out;
}

export const missingFor = (pantry: Pantry, req: Record<string, number>) =>
  Object.entries(req).filter(([id, q]) => (pantry[id] ?? 0) < q).map(([id, q]) => ({ id, need: q, have: pantry[id] ?? 0 }));

export function addPantry(pantry: Pantry, delta: Record<string, number>): Pantry {
  const out = { ...pantry };
  for (const [id, q] of Object.entries(delta)) {
    const v = (out[id] ?? 0) + q;
    if (v > 0) out[id] = v;
    else delete out[id];
  }
  return out;
}

/** Đọc số mẻ đã nấu theo món */
export function parseMastery(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
    const q = Math.floor(Number(n));
    if (q > 0) out[k] = q;
  }
  return out;
}

/** Sao hiển thị trên biển hiệu (0–5) theo độ nổi tiếng */
export const starsOf = (popularity: number) => Math.max(0, Math.min(5, Math.round(popularity / 20)));

/* ───────── Mẫu bố cục & cất kho ───────── */

/**
 * Cất mọi đồ trên sàn vào kho, trừ cửa và các bếp trong `keep` (bếp đang nấu không cất được).
 */
export function storeAll(cur: { layout: readonly PlacedItem[]; inventory: readonly InventoryItem[] }, keep: ReadonlySet<string> = new Set()) {
  const stay = cur.layout.filter((i) => FURNITURE[i.itemId]?.kind === "door" || keep.has(i.uid));
  const moved = cur.layout.filter((i) => !stay.includes(i)).map((i) => ({ uid: i.uid, itemId: i.itemId }));
  return { layout: stay.map((i) => ({ ...i })), inventory: [...cur.inventory.map((i) => ({ ...i })), ...moved] };
}

/**
 * Áp một mẫu bố cục bằng đồ đang có (sàn + kho): mỗi chỗ trong mẫu lấy một món cùng loại (ưu tiên đúng uid cũ),
 * chỗ không đủ đồ thì bỏ trống, đồ dư cất kho. Cửa luôn giữ lại một cái.
 */
export function applyPreset(cur: { layout: readonly PlacedItem[]; inventory: readonly InventoryItem[] }, preset: readonly PlacedItem[], gridSize: number) {
  const pool = new Map<string, string[]>();
  for (const i of [...cur.layout, ...cur.inventory]) pool.set(i.itemId, [...(pool.get(i.itemId) ?? []), i.uid]);
  const used = new Set<string>();
  const layout: PlacedItem[] = [];
  for (const p of growLayout(preset, gridSize)) {
    const list = pool.get(p.itemId) ?? [];
    const uid = list.includes(p.uid) && !used.has(p.uid) ? p.uid : list.find((u) => !used.has(u));
    if (!uid) continue;
    used.add(uid);
    layout.push({ ...p, uid });
  }
  if (!layout.some((i) => FURNITURE[i.itemId]?.kind === "door")) {
    const door = cur.layout.find((i) => FURNITURE[i.itemId]?.kind === "door");
    if (door && !used.has(door.uid)) {
      used.add(door.uid);
      layout.push({ ...door });
    }
  }
  const inventory = [...cur.layout, ...cur.inventory].filter((i) => !used.has(i.uid)).map((i) => ({ uid: i.uid, itemId: i.itemId }));
  return { layout, inventory };
}
