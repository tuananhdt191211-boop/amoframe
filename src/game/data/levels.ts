import type { LevelDef } from "./types";

/** Bảng cấp: tổng EXP cần, cạnh sàn (8 → 10 → 12 → 14 → 16), số nhân viên tối đa, số món tối đa trong thực đơn. */
export const LEVELS: readonly LevelDef[] = [
  { level: 1, exp: 0, gridSize: 8, maxStaff: 3, maxMenu: 4 },
  { level: 2, exp: 120, gridSize: 8, maxStaff: 3, maxMenu: 4 },
  { level: 3, exp: 350, gridSize: 10, maxStaff: 4, maxMenu: 5 },
  { level: 4, exp: 750, gridSize: 10, maxStaff: 4, maxMenu: 5 },
  { level: 5, exp: 1400, gridSize: 12, maxStaff: 5, maxMenu: 5 },
  { level: 6, exp: 2400, gridSize: 12, maxStaff: 5, maxMenu: 6 },
  { level: 7, exp: 3900, gridSize: 14, maxStaff: 6, maxMenu: 6 },
  { level: 8, exp: 6000, gridSize: 14, maxStaff: 6, maxMenu: 6 },
  { level: 9, exp: 9000, gridSize: 16, maxStaff: 7, maxMenu: 7 },
  { level: 10, exp: 13000, gridSize: 16, maxStaff: 7, maxMenu: 7 },
  { level: 11, exp: 18000, gridSize: 16, maxStaff: 8, maxMenu: 7 },
  { level: 12, exp: 25000, gridSize: 16, maxStaff: 8, maxMenu: 8 },
  { level: 13, exp: 34000, gridSize: 16, maxStaff: 9, maxMenu: 9 },
  { level: 14, exp: 46000, gridSize: 16, maxStaff: 9, maxMenu: 9 },
  { level: 15, exp: 62000, gridSize: 16, maxStaff: 10, maxMenu: 10 },
];

export const MAX_LEVEL = LEVELS[LEVELS.length - 1].level;

export const levelDef = (level: number): LevelDef => LEVELS[Math.min(Math.max(level, 1), MAX_LEVEL) - 1];

export function levelForExp(exp: number): number {
  let lv = 1;
  for (const l of LEVELS) if (exp >= l.exp) lv = l.level;
  return lv;
}

/** Tiến độ trong cấp hiện tại: { into, need } (need = 0 ở cấp cuối) */
export function levelProgress(exp: number) {
  const lv = levelForExp(exp);
  const cur = levelDef(lv);
  const next = LEVELS[lv];
  if (!next) return { level: lv, into: 0, need: 0 };
  return { level: lv, into: exp - cur.exp, need: next.exp - cur.exp };
}

/** Giá thuê theo vai, tiền cho ăn, phần thưởng ghé quán */
export const STAFF_HIRE_COST = { CHEF: 150, WAITER: 120, CLEANER: 100, ENTERTAINER: 180 } as const;
export const STAFF_ROLE_LABEL = { CHEF: "Đầu bếp", WAITER: "Phục vụ", CLEANER: "Tạp vụ", ENTERTAINER: "Hoạt náo viên" } as const;
export const FEED_COST = 25;
export const VISIT_REWARD = {
  CLEAN: { visitor: 35, host: 25 },
  SWEEP: { visitor: 20, host: 0 },
  EAT: { visitor: 0, host: 0 },
} as const;
export const OFFLINE_MAX_HOURS = 8;
export const QUIZ_PER_DAY = 3;
export const MAX_OPEN_TRADES = 5;
export const MAX_FRIENDS = 100;

/**
 * Mở rộng sàn 8 → 10 → 12 → 14 → 16: tự mở khi đạt `level`; mở sớm từ `earlyLevel`
 * nếu có đủ `friends` bạn, hoặc trả `coins` vàng.
 */
export interface ExpansionDef {
  size: number;
  level: number;
  earlyLevel: number;
  friends: number;
  coins: number;
}
export const EXPANSIONS: readonly ExpansionDef[] = [
  { size: 10, level: 3, earlyLevel: 2, friends: 1, coins: 1500 },
  { size: 12, level: 5, earlyLevel: 4, friends: 3, coins: 4000 },
  { size: 14, level: 7, earlyLevel: 6, friends: 6, coins: 9000 },
  { size: 16, level: 9, earlyLevel: 8, friends: 10, coins: 16000 },
];
const _nextExpansion = (gridSize: number) => EXPANSIONS.find((e) => e.size > gridSize) ?? null;

/** Món đặc biệt trong ngày */
export const DISH_OF_DAY = { coins: 1.8, exp: 1.5 } as const;
/** Khách VIP: ~12 phút một lần; phục vụ kịp x3 vàng, +5 nổi tiếng, 1 nguyên liệu hiếm; bỏ về -8 */
export const VIP = { everySec: 720, minGapSec: 540, coins: 3, popularity: 5, angry: 8 } as const;
/** Khách cặp đôi: +20% tiền tip mỗi suất */
export const GROUP_TIP = 0.2;
/** Đuổi chuột: +10 vàng, 25% rơi 1 nguyên liệu thường */
export const PEST = { coins: 10, dropChance: 0.25 } as const;
/** Nhân vật của bạn được thuê: bạn nhận 15% doanh thu cơ bản của quán thuê */
export const HIRE_SHARE = 0.15;
/** Sạp nguyên liệu ngày: 4 món (3 thường, 1 hiếm), mỗi loại tối đa 3 phần / ngày */
export const STALL = { perType: 3, commonDiscount: 0.8, rarePrice: 45 } as const;
export const MAX_PRESETS = 3;
export const GUESTBOOK = { maxLength: 120, perDay: 3, keep: 40 } as const;


/** Luôn kèm giá Kim Cương (gems) cho mỗi mốc mở rộng sàn */
export function nextExpansion(gridSize: number) {
  const ex = _nextExpansion(gridSize);
  if (!ex) return ex;
  const existingGems = "gems" in ex && typeof (ex as { gems?: number }).gems === "number"
    ? (ex as { gems: number }).gems
    : null;
  const gems = existingGems ?? Math.max(20, Math.round(ex.coins / 50));
  return { ...ex, gems };
}
