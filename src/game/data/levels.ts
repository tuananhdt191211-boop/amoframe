import type { LevelDef } from "./types";

const BASE_LEVELS: readonly LevelDef[] = [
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

/** Sinh bang cap tu 1 den 150 (cap 1-15 giu nguyen moc goc, cap 16-150 tang muot theo ham bac hai) */
function buildLevels(): readonly LevelDef[] {
  const out: LevelDef[] = [...BASE_LEVELS];
  let totalExp = out[out.length - 1].exp;
  for (let lv = 16; lv <= 150; lv++) {
    const k = lv - 15;
    const rawStep = 16000 + k * 1800 + k * k * 60;
    const step = Math.round(rawStep / 500) * 500;
    totalExp += step;
    const maxStaff = Math.min(24, 10 + Math.floor(k / 10));
    const maxMenu = lv >= 40 ? 12 : lv >= 25 ? 11 : 10;
    out.push({
      level: lv,
      exp: totalExp,
      gridSize: 16,
      maxStaff,
      maxMenu,
    });
  }
  return out;
}

/** Bảng cấp 1 → 150: tổng EXP cần, cạnh sàn tham chiếu, số nhân viên tối đa, số món tối đa trong thực đơn. */
export const LEVELS: readonly LevelDef[] = buildLevels();

export const MAX_LEVEL = LEVELS[LEVELS.length - 1].level;

export const levelDef = (level: number): LevelDef => LEVELS[Math.min(Math.max(Math.floor(level), 1), MAX_LEVEL) - 1];

export function levelForExp(exp: number): number {
  let lo = 0;
  let hi = LEVELS.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (exp >= LEVELS[mid].exp) lo = mid;
    else hi = mid - 1;
  }
  return LEVELS[lo].level;
}

/** Tiến độ trong cấp hiện tại: { into, need } (need = 0 ở cấp cuối 150) */
export function levelProgress(exp: number) {
  const lv = levelForExp(exp);
  const cur = levelDef(lv);
  const next = LEVELS[lv];
  if (!next) return { level: lv, into: 0, need: 0 };
  return { level: lv, into: exp - cur.exp, need: next.exp - cur.exp };
}

/** Danh hiệu quán theo 5 chặng cấp (1 → 150) */
export function rankTitleOf(level: number): string {
  if (level >= 121) return "Huyền Thoại Ẩm Thực";
  if (level >= 81) return "Chuỗi Ẩm Thực 5 Sao";
  if (level >= 41) return "Nhà Hàng Danh Tiếng";
  if (level >= 16) return "Quán Quen Đắt Khách";
  return "Quán Nhỏ Phố Mình";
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
 * Mở rộng sàn 8 → 10 → 12 → 14 → 16: bắt buộc mua bằng Vàng (đạt earlyLevel) hoặc mở ngay bằng Kim Cương.
 */
export interface ExpansionDef {
  size: number;
  level: number;
  earlyLevel: number;
  friends: number;
  coins: number;
  gems: number;
}
export const EXPANSIONS: readonly ExpansionDef[] = [
  { size: 10, level: 3, earlyLevel: 2, friends: 1, coins: 1500, gems: 30 },
  { size: 12, level: 5, earlyLevel: 4, friends: 3, coins: 4000, gems: 80 },
  { size: 14, level: 7, earlyLevel: 6, friends: 6, coins: 9000, gems: 180 },
  { size: 16, level: 9, earlyLevel: 8, friends: 10, coins: 16000, gems: 320 },
];

export function nextExpansion(gridSize: number): ExpansionDef | null {
  return EXPANSIONS.find((e) => e.size > gridSize) ?? null;
}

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
