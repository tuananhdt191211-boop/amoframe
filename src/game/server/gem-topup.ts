import { paymentTransaction, type PaymentTx } from "@/lib/payment-transaction";
import "server-only";
import { randomBytes } from "node:crypto";
import { toDataURL } from "qrcode";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getSettings, supportZalo } from "@/lib/settings";
import { bankName, vietQrPayload } from "@/lib/vietqr";
import { INGREDIENTS } from "../data/ingredients";
import { parsePantry, vnDayKey, vnWeekKey } from "../engine/rules";

export type GemPackKind = "gems" | "weekly_bundle" | "vip_week" | "vip_month";

export interface GemPack {
  id: string;
  name: string;
  kind: GemPackKind;
  amount: number;
  gems: number;
  bonus: number;
  coinsBonus?: number;
  rareIngQty?: number;
  vipDays?: number;
  dailyGems?: number;
  weeklyLimit?: number;
  badge?: string;
  description?: string;
  enabled: boolean;
}

export interface GemOrder {
  code: string;
  userId: string;
  userName: string;
  userEmail: string;
  restaurantId: string;
  restaurantName: string;
  packId: string;
  packName: string;
  packKind: GemPackKind;
  amount: number;
  gems: number;
  coinsBonus: number;
  rareIngQty: number;
  vipDays: number;
  vipPlan?: "week" | "month";
  isFirstTopUp?: boolean;
  weekKey: string;
  status: "PENDING" | "PAID" | "CANCELLED";
  createdAt: string;
  paidAt?: string;
  paidAmount?: number;
  bankRef?: string;
  note?: string;
}

export interface WeeklyProgress {
  boughtPackIds: string[];
  spentVnd: number;
  claimedMilestones: number[];
}

export interface UserGamePerks {
  firstTopUpDone: boolean;
  vipPoints: number;
  vipUntil: string | null;
  vipPlan: "week" | "month" | null;
  vipClaimedDate: string | null;
  weekly: Record<string, WeeklyProgress>;
}

export interface WeeklyTheme {
  id: string;
  title: string;
  subtitle: string;
  extraGemsPct: number;
  extraCoinsBonus: number;
  extraRareIngQty: number;
}

export interface WeeklyMilestone {
  targetVnd: number;
  label: string;
  gems: number;
  coins: number;
  rareIngQty: number;
}

export interface VipTierDef {
  tier: number;
  minPoints: number;
  dailyBonusGems: number;
  dailyBonusCoins: number;
  perkLabel: string;
}

const PACKS_KEY = "GAME_GEM_PACKS";
const ORDER_PREFIX = "GAME_GEM_ORDER:";
const BANKREF_PREFIX = "GAME_GEM_BANKREF:";
const PERKS_PREFIX = "GAME_PERKS:";

export const WEEKLY_THEMES: readonly WeeklyTheme[] = [
  {
    id: "ingredients",
    title: "Tuần Lễ Nguyên Liệu Hiếm",
    subtitle: "Mọi đơn nạp trong tuần tặng thêm +5 nguyên liệu cao cấp",
    extraGemsPct: 0,
    extraCoinsBonus: 0,
    extraRareIngQty: 5,
  },
  {
    id: "gold",
    title: "Tuần Lễ Khai Trương Vàng",
    subtitle: "Mọi đơn nạp trong tuần tặng thêm +8.000 vàng mở rộng quán",
    extraGemsPct: 0,
    extraCoinsBonus: 8000,
    extraRareIngQty: 0,
  },
  {
    id: "boost",
    title: "Tuần Lễ Tăng Tốc Đầu Bếp",
    subtitle: "Tặng thêm +15% Kim Cương cho mọi đơn nạp trong tuần",
    extraGemsPct: 15,
    extraCoinsBonus: 0,
    extraRareIngQty: 0,
  },
  {
    id: "feast",
    title: "Tuần Lễ Đại Tiệc 5 Sao",
    subtitle: "Tặng thêm +25% Kim Cương + 3 nguyên liệu hiếm cho mọi đơn nạp",
    extraGemsPct: 25,
    extraCoinsBonus: 0,
    extraRareIngQty: 3,
  },
];

export const WEEKLY_MILESTONES: readonly WeeklyMilestone[] = [
  { targetVnd: 50_000, label: "50K", gems: 30, coins: 5_000, rareIngQty: 0 },
  { targetVnd: 150_000, label: "150K", gems: 100, coins: 15_000, rareIngQty: 10 },
  { targetVnd: 300_000, label: "300K", gems: 250, coins: 35_000, rareIngQty: 20 },
  { targetVnd: 500_000, label: "500K", gems: 500, coins: 80_000, rareIngQty: 35 },
];

export const VIP_TIERS: readonly VipTierDef[] = [
  { tier: 0, minPoints: 0, dailyBonusGems: 0, dailyBonusCoins: 0, perkLabel: "Thành viên mới" },
  { tier: 1, minPoints: 20, dailyBonusGems: 3, dailyBonusCoins: 500, perkLabel: "+3 💎 & +500 vàng/ngày khi có thẻ VIP" },
  { tier: 2, minPoints: 50, dailyBonusGems: 5, dailyBonusCoins: 1000, perkLabel: "+5 💎 & +1.000 vàng/ngày" },
  { tier: 3, minPoints: 100, dailyBonusGems: 8, dailyBonusCoins: 2000, perkLabel: "+8 💎 & +2.000 vàng/ngày · Khung VIP Đồng" },
  { tier: 4, minPoints: 200, dailyBonusGems: 12, dailyBonusCoins: 3500, perkLabel: "+12 💎 & +3.500 vàng/ngày" },
  { tier: 5, minPoints: 350, dailyBonusGems: 16, dailyBonusCoins: 5000, perkLabel: "+16 💎 & +5.000 vàng/ngày · Khung VIP Bạc" },
  { tier: 6, minPoints: 600, dailyBonusGems: 22, dailyBonusCoins: 7500, perkLabel: "+22 💎 & +7.500 vàng/ngày" },
  { tier: 7, minPoints: 1000, dailyBonusGems: 28, dailyBonusCoins: 10000, perkLabel: "+28 💎 & +10.000 vàng/ngày · Khung VIP Vàng" },
  { tier: 8, minPoints: 1500, dailyBonusGems: 35, dailyBonusCoins: 15000, perkLabel: "+35 💎 & +15.000 vàng/ngày" },
  { tier: 9, minPoints: 2200, dailyBonusGems: 45, dailyBonusCoins: 20000, perkLabel: "+45 💎 & +20.000 vàng/ngày" },
  { tier: 10, minPoints: 3000, dailyBonusGems: 60, dailyBonusCoins: 30000, perkLabel: "+60 💎 & +30.000 vàng/ngày · Vương Miện Ẩm Thực" },
];

export const DEFAULT_GEM_PACKS: GemPack[] = [
  // Goi Uu dai tuan (reset thu 2)
  {
    id: "weekly_starter",
    name: "Gói Khởi Động Tuần",
    kind: "weekly_bundle",
    amount: 29_000,
    gems: 180,
    bonus: 40,
    coinsBonus: 15_000,
    rareIngQty: 12,
    weeklyLimit: 1,
    badge: "1 lần/tuần",
    description: "Siêu hời đầu tuần: 220 💎 + 15.000 vàng + 12 nguyên liệu hiếm",
    enabled: true,
  },
  {
    id: "weekly_chef",
    name: "Rương Đầu Bếp Tuần",
    kind: "weekly_bundle",
    amount: 79_000,
    gems: 500,
    bonus: 150,
    coinsBonus: 50_000,
    rareIngQty: 30,
    weeklyLimit: 1,
    badge: "Hot tuần",
    description: "650 💎 + 50.000 vàng + 30 nguyên liệu hiếm cao cấp",
    enabled: true,
  },
  // Goi The VIP
  {
    id: "vip_week",
    name: "Thẻ VIP Tuần (7 ngày)",
    kind: "vip_week",
    amount: 39_000,
    gems: 120,
    bonus: 0,
    coinsBonus: 10_000,
    vipDays: 7,
    dailyGems: 25,
    badge: "Tổng 295 💎",
    description: "Nhận ngay 120 💎 + 10.000 vàng, nhận thêm 25 💎 mỗi ngày trong 7 ngày",
    enabled: true,
  },
  {
    id: "vip_month",
    name: "Thẻ VIP Tháng (30 ngày)",
    kind: "vip_month",
    amount: 119_000,
    gems: 400,
    bonus: 0,
    coinsBonus: 35_000,
    vipDays: 30,
    dailyGems: 35,
    badge: "Tổng 1.450 💎",
    description: "Nhận ngay 400 💎 + 35.000 vàng, nhận thêm 35 💎 mỗi ngày trong 30 ngày + Điểm VIP x1.5",
    enabled: true,
  },
  // Goi Kim Cuong thuong (ap dung x2 Lan dau)
  { id: "pack_10k", name: "Gói Khởi Đầu", kind: "gems", amount: 10_000, gems: 50, bonus: 0, enabled: true },
  { id: "pack_20k", name: "Gói Phổ Biến", kind: "gems", amount: 20_000, gems: 100, bonus: 10, badge: "Phổ biến", enabled: true },
  { id: "pack_50k", name: "Gói Đầu Bếp", kind: "gems", amount: 50_000, gems: 250, bonus: 40, enabled: true },
  { id: "pack_100k", name: "Gói Nhà Hàng", kind: "gems", amount: 100_000, gems: 500, bonus: 100, badge: "Tiết kiệm", enabled: true },
  { id: "pack_200k", name: "Gói Đại Gia", kind: "gems", amount: 200_000, gems: 1000, bonus: 250, enabled: true },
  { id: "pack_500k", name: "Gói Hoàng Gia", kind: "gems", amount: 500_000, gems: 2500, bonus: 750, badge: "Siêu hời", enabled: true },
];

export function getWeeklyTheme(now = new Date()): WeeklyTheme {
  const wk = vnWeekKey(now);
  const m = wk.match(/(\d+)$/);
  const num = m ? parseInt(m[1], 10) : 1;
  return WEEKLY_THEMES[Math.abs(num - 1) % WEEKLY_THEMES.length];
}

/** Thời điểm kết thúc tuần hiện tại (23:59:59 Chủ Nhật giờ Việt Nam) dạng epoch ms */
export function currentWeekEndsAt(now = new Date()): number {
  const vnNow = new Date(now.getTime() + 7 * 3600_000);
  const dow = vnNow.getUTCDay(); // 0 = CN, 1 = T2 ... 6 = T7
  const daysToNextMon = dow === 0 ? 1 : 8 - dow;
  const nextMonVnUtc = Date.UTC(
    vnNow.getUTCFullYear(),
    vnNow.getUTCMonth(),
    vnNow.getUTCDate() + daysToNextMon,
    0,
    0,
    0,
  );
  return nextMonVnUtc - 7 * 3600_000;
}

export function vipTierForPoints(points: number): VipTierDef {
  let cur = VIP_TIERS[0];
  for (const t of VIP_TIERS) {
    if (points >= t.minPoints) cur = t;
  }
  return cur;
}

export function findGameGemOrderCode(text: string): string | null {
  const m = text.toUpperCase().match(/\bWDG[A-Z0-9]{6,10}\b/);
  return m ? m[0] : null;
}

function makeOrderCode(): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = randomBytes(7);
  let out = "WDG";
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function emptyPerks(): UserGamePerks {
  return {
    firstTopUpDone: false,
    vipPoints: 0,
    vipUntil: null,
    vipPlan: null,
    vipClaimedDate: null,
    weekly: {},
  };
}

function normalizePerks(raw: unknown): UserGamePerks {
  if (!raw || typeof raw !== "object") return emptyPerks();
  const o = raw as Record<string, unknown>;
  const weekly: Record<string, WeeklyProgress> = {};
  if (o.weekly && typeof o.weekly === "object") {
    for (const [k, v] of Object.entries(o.weekly as Record<string, unknown>)) {
      if (!v || typeof v !== "object") continue;
      const w = v as Record<string, unknown>;
      weekly[k] = {
        boughtPackIds: Array.isArray(w.boughtPackIds) ? w.boughtPackIds.map(String) : [],
        spentVnd: Math.max(0, Math.round(Number(w.spentVnd) || 0)),
        claimedMilestones: Array.isArray(w.claimedMilestones) ? w.claimedMilestones.map((n) => Number(n) || 0) : [],
      };
    }
  }
  return {
    firstTopUpDone: Boolean(o.firstTopUpDone),
    vipPoints: Math.max(0, Math.round(Number(o.vipPoints) || 0)),
    vipUntil: typeof o.vipUntil === "string" ? o.vipUntil : null,
    vipPlan: o.vipPlan === "week" || o.vipPlan === "month" ? o.vipPlan : null,
    vipClaimedDate: typeof o.vipClaimedDate === "string" ? o.vipClaimedDate : null,
    weekly,
  };
}

export async function getUserPerks(userId: string, client: Prisma.TransactionClient | typeof db = db): Promise<UserGamePerks> {
  const row = await client.setting.findUnique({ where: { key: PERKS_PREFIX + userId } });
  if (!row) return emptyPerks();
  try {
    return normalizePerks(JSON.parse(row.value));
  } catch {
    return emptyPerks();
  }
}

export async function saveUserPerks(
  userId: string,
  perks: UserGamePerks,
  client: Prisma.TransactionClient | typeof db = db,
): Promise<UserGamePerks> {
  // Giu toi da 8 tuan gan nhat de JSON luon gon
  const keys = Object.keys(perks.weekly).sort().slice(-8);
  const trimmedWeekly: Record<string, WeeklyProgress> = {};
  for (const k of keys) trimmedWeekly[k] = perks.weekly[k];
  const clean: UserGamePerks = { ...perks, weekly: trimmedWeekly };
  await client.setting.upsert({
    where: { key: PERKS_PREFIX + userId },
    create: { key: PERKS_PREFIX + userId, value: JSON.stringify(clean) },
    update: { value: JSON.stringify(clean) },
  });
  return clean;
}

function getRareIngredientIds(): string[] {
  const entries = Object.entries(INGREDIENTS).map(([id, def]) => {
    const d = def as unknown as { price?: number; rare?: boolean };
    return { id, price: Number(d.price) || 0, rare: Boolean(d.rare) };
  });
  const flagged = entries.filter((e) => e.rare).map((e) => e.id);
  if (flagged.length >= 6) return flagged;
  return entries
    .sort((a, b) => b.price - a.price)
    .slice(0, 12)
    .map((e) => e.id);
}

function addRareIngredients(currentJson: unknown, totalQty: number): Record<string, number> {
  const pantry = { ...parsePantry(currentJson) };
  if (totalQty <= 0) return pantry;
  const rareIds = getRareIngredientIds();
  if (rareIds.length === 0) return pantry;
  for (let i = 0; i < totalQty; i++) {
    const id = rareIds[i % rareIds.length];
    pantry[id] = (pantry[id] ?? 0) + 1;
  }
  return pantry;
}

function sanitizePacks(input: unknown): GemPack[] {
  if (!Array.isArray(input)) return DEFAULT_GEM_PACKS;
  const out: GemPack[] = [];
  const seen = new Set<string>();
  const validKinds: GemPackKind[] = ["gems", "weekly_bundle", "vip_week", "vip_month"];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const o = raw as Record<string, unknown>;
    const id = String(o.id ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
    const name = String(o.name ?? "").trim().slice(0, 48);
    const kind: GemPackKind = validKinds.includes(o.kind as GemPackKind) ? (o.kind as GemPackKind) : "gems";
    const amount = Math.max(1000, Math.min(50_000_000, Math.round(Number(o.amount) || 0)));
    const gems = Math.max(1, Math.min(1_000_000, Math.round(Number(o.gems) || 0)));
    const bonus = Math.max(0, Math.min(1_000_000, Math.round(Number(o.bonus) || 0)));
    const coinsBonus = Math.max(0, Math.min(50_000_000, Math.round(Number(o.coinsBonus) || 0)));
    const rareIngQty = Math.max(0, Math.min(500, Math.round(Number(o.rareIngQty) || 0)));
    const defaultVipDays = kind === "vip_month" ? 30 : kind === "vip_week" ? 7 : 0;
    const vipDays = Math.max(0, Math.min(365, Math.round(Number(o.vipDays ?? defaultVipDays) || 0)));
    const defaultDailyGems = kind === "vip_month" ? 35 : kind === "vip_week" ? 25 : 0;
    const dailyGems = Math.max(0, Math.min(5000, Math.round(Number(o.dailyGems ?? defaultDailyGems) || 0)));
    const weeklyLimit =
      kind === "weekly_bundle"
        ? Math.max(1, Math.min(20, Math.round(Number(o.weeklyLimit ?? 1) || 1)))
        : 0;
    const badge = typeof o.badge === "string" ? o.badge.trim().slice(0, 24) : "";
    const description = typeof o.description === "string" ? o.description.trim().slice(0, 140) : "";
    const enabled = o.enabled !== false;
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      name,
      kind,
      amount,
      gems,
      bonus,
      ...(coinsBonus > 0 ? { coinsBonus } : {}),
      ...(rareIngQty > 0 ? { rareIngQty } : {}),
      ...(vipDays > 0 ? { vipDays } : {}),
      ...(dailyGems > 0 ? { dailyGems } : {}),
      ...(weeklyLimit > 0 ? { weeklyLimit } : {}),
      ...(badge ? { badge } : {}),
      ...(description ? { description } : {}),
      enabled,
    });
  }
  return out.length > 0 ? out : DEFAULT_GEM_PACKS;
}

export async function getGemPacks(): Promise<GemPack[]> {
  const row = await db.setting.findUnique({ where: { key: PACKS_KEY } });
  if (!row) return DEFAULT_GEM_PACKS;
  try {
    const parsed = sanitizePacks(JSON.parse(row.value));
    // Tu dong bo sung cac goi Uu dai tuan & VIP mac dinh neu DB cu chua co
    const hasSpecial = parsed.some((p) => p.kind !== "gems");
    if (!hasSpecial) {
      const defaultsSpecial = DEFAULT_GEM_PACKS.filter((p) => p.kind !== "gems");
      return [...defaultsSpecial, ...parsed];
    }
    return parsed;
  } catch {
    return DEFAULT_GEM_PACKS;
  }
}

export async function saveGemPacks(packs: unknown): Promise<GemPack[]> {
  const clean = sanitizePacks(packs);
  await db.setting.upsert({
    where: { key: PACKS_KEY },
    create: { key: PACKS_KEY, value: JSON.stringify(clean) },
    update: { value: JSON.stringify(clean) },
  });
  return clean;
}

export async function getPaymentBankInfo() {
  const s = await getSettings();
  const zalo = await supportZalo();
  if (!s.PAYMENT_BANK_BIN || !s.PAYMENT_ACCOUNT_NO) {
    return { bank: null, zaloUrl: zalo?.url ?? null };
  }
  return {
    bank: {
      bin: s.PAYMENT_BANK_BIN,
      bankName: bankName(s.PAYMENT_BANK_BIN),
      accountNo: s.PAYMENT_ACCOUNT_NO,
      accountName: s.PAYMENT_ACCOUNT_NAME || "",
    },
    zaloUrl: zalo?.url ?? null,
  };
}

export async function buildOrderQr(code: string, amount: number) {
  const { bank, zaloUrl } = await getPaymentBankInfo();
  if (!bank) return { qrDataUrl: null, bank: null, zaloUrl };
  const payload = vietQrPayload(bank.bin, bank.accountNo, code, amount);
  const qrDataUrl = await toDataURL(payload, { width: 260, margin: 1 });
  return { qrDataUrl, bank, zaloUrl };
}

export async function getGemOrder(code: string): Promise<GemOrder | null> {
  const row = await db.setting.findUnique({ where: { key: ORDER_PREFIX + code.toUpperCase() } });
  if (!row) return null;
  try {
    return JSON.parse(row.value) as GemOrder;
  } catch {
    return null;
  }
}

export async function listGemOrders(opts?: { userId?: string; limit?: number }): Promise<GemOrder[]> {
  const rows = await db.setting.findMany({ where: { key: { startsWith: ORDER_PREFIX } } });
  const list: GemOrder[] = [];
  for (const row of rows) {
    try {
      const o = JSON.parse(row.value) as GemOrder;
      if (opts?.userId && o.userId !== opts.userId) continue;
      list.push(o);
    } catch {
      // Bo qua ban ghi loi
    }
  }
  list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  return list.slice(0, opts?.limit ?? 30);
}

export async function createGemOrder(params: {
  userId: string;
  userName: string;
  userEmail: string;
  restaurantId: string;
  restaurantName: string;
  pack: GemPack;
}): Promise<GemOrder> {
  const now = new Date();
  const weekKey = vnWeekKey(now);
  const theme = getWeeklyTheme(now);
  const perks = await getUserPerks(params.userId);
  const wkProg = perks.weekly[weekKey] ?? { boughtPackIds: [], spentVnd: 0, claimedMilestones: [] };

  if (params.pack.kind === "weekly_bundle") {
    const limit = params.pack.weeklyLimit ?? 1;
    const boughtCount = wkProg.boughtPackIds.filter((id) => id === params.pack.id).length;
    if (boughtCount >= limit) {
      throw new Error("Bạn đã mua hết lượt gói ưu đãi tuần này (làm mới vào Thứ 2 tuần sau)");
    }
  }

  const isFirstTopUp = params.pack.kind === "gems" && !perks.firstTopUpDone;
  const baseGems = params.pack.gems + (params.pack.bonus || 0);
  const firstBonusGems = isFirstTopUp ? params.pack.gems : 0;
  const themeBonusGems = theme.extraGemsPct > 0 ? Math.round((params.pack.gems * theme.extraGemsPct) / 100) : 0;
  const totalGems = baseGems + firstBonusGems + themeBonusGems;
  const coinsBonus = (params.pack.coinsBonus || 0) + theme.extraCoinsBonus;
  const rareIngQty = (params.pack.rareIngQty || 0) + theme.extraRareIngQty;
  const vipDays = params.pack.vipDays || (params.pack.kind === "vip_month" ? 30 : params.pack.kind === "vip_week" ? 7 : 0);
  const vipPlan =
    params.pack.kind === "vip_month" ? "month" : params.pack.kind === "vip_week" ? "week" : undefined;

  for (let i = 0; i < 6; i++) {
    const code = makeOrderCode();
    const key = ORDER_PREFIX + code;
    const exists = await db.setting.findUnique({ where: { key }, select: { key: true } });
    if (exists) continue;
    const order: GemOrder = {
      code,
      userId: params.userId,
      userName: params.userName,
      userEmail: params.userEmail,
      restaurantId: params.restaurantId,
      restaurantName: params.restaurantName,
      packId: params.pack.id,
      packName: params.pack.name,
      packKind: params.pack.kind,
      amount: params.pack.amount,
      gems: totalGems,
      coinsBonus,
      rareIngQty,
      vipDays,
      ...(vipPlan ? { vipPlan } : {}),
      ...(isFirstTopUp ? { isFirstTopUp: true } : {}),
      weekKey,
      status: "PENDING",
      createdAt: now.toISOString(),
    };
    await db.setting.create({ data: { key, value: JSON.stringify(order) } });
    return order;
  }
  throw new Error("Không thể tạo mã đơn nạp, vui lòng thử lại");
}

/** Ghi nhận thanh toán (SePay hoặc Admin duyệt) và cộng trọn bộ Gems + Vàng + Nguyên liệu + VIP + Tích lũy tuần */
export async function recordGameGemPayment(
  code: string,
  info: { amount: number; bankRef?: string; note?: string; forceApprove?: boolean; tx?: PaymentTx },
): Promise<{ paid: boolean; order: GemOrder | null; message: string }> {
  const normalizedCode = code.toUpperCase();
  const orderKey = ORDER_PREFIX + normalizedCode;

  return paymentTransaction(info.tx, async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Setting" WHERE "key" = ${orderKey} FOR UPDATE`;
    if (info.bankRef) {
      const seen = await tx.setting.findUnique({ where: { key: BANKREF_PREFIX + info.bankRef }, select: { key: true } });
      if (seen) return { paid: false, order: null, message: "đã ghi nhận trước đó" };
    }

    const row = await tx.setting.findUnique({ where: { key: orderKey } });
    if (!row) return { paid: false, order: null, message: "bỏ qua: không tìm thấy đơn nạp Gems" };

    const order = JSON.parse(row.value) as GemOrder;
    if (order.status === "PAID") return { paid: true, order, message: "đơn nạp Gems đã thanh toán" };
    if (order.status === "CANCELLED" && !info.forceApprove) {
      return { paid: false, order, message: "đơn nạp Gems đã bị hủy" };
    }

    const totalReceived = (order.paidAmount ?? 0) + Math.max(0, Math.round(info.amount));
    const enough = info.forceApprove || totalReceived >= order.amount;

    const now = new Date();
    const updated: GemOrder = {
      ...order,
      paidAmount: info.forceApprove ? Math.max(order.amount, totalReceived) : totalReceived,
      bankRef: info.bankRef ?? order.bankRef,
      note: info.note ? (order.note ? `${order.note}; ${info.note}` : info.note) : order.note,
      status: enough ? "PAID" : "PENDING",
      ...(enough ? { paidAt: now.toISOString() } : {}),
    };

    if (info.bankRef) {
      await tx.setting.create({ data: { key: BANKREF_PREFIX + info.bankRef, value: normalizedCode } });
    }

    await tx.setting.update({
      where: { key: orderKey },
      data: { value: JSON.stringify(updated) },
    });

    if (enough) {
      const rest = await tx.gameRestaurant.findUnique({
        where: { id: order.restaurantId },
        select: { id: true, ingredients: true },
      });
      if (rest) {
        const rareQty = order.rareIngQty || 0;
        const coinsBonus = order.coinsBonus || 0;
        await tx.gameRestaurant.update({
          where: { id: rest.id },
          data: {
            gems: { increment: order.gems },
            ...(coinsBonus > 0 ? { coins: { increment: coinsBonus } } : {}),
            ...(rareQty > 0
              ? { ingredients: addRareIngredients(rest.ingredients, rareQty) as Prisma.InputJsonValue }
              : {}),
          },
        });
      }

      // Cap nhat dac quyen VIP & tien do tich luy tuan
      const perks = await getUserPerks(order.userId, tx);
      const wk = order.weekKey || vnWeekKey(now);
      const wkProg = perks.weekly[wk] ?? { boughtPackIds: [], spentVnd: 0, claimedMilestones: [] };
      const vipMultiplier = order.packKind === "vip_month" ? 1.5 : 1;
      const gainedVipPts = Math.max(1, Math.round((order.amount / 1000) * vipMultiplier));

      let nextVipUntil = perks.vipUntil;
      let nextVipPlan = perks.vipPlan;
      if ((order.vipDays || 0) > 0) {
        const baseMs =
          perks.vipUntil && new Date(perks.vipUntil).getTime() > now.getTime()
            ? new Date(perks.vipUntil).getTime()
            : now.getTime();
        nextVipUntil = new Date(baseMs + order.vipDays * 86_400_000).toISOString();
        if (order.vipPlan === "month" || !nextVipPlan) {
          nextVipPlan = order.vipPlan ?? "week";
        }
      }

      const nextPerks: UserGamePerks = {
        ...perks,
        firstTopUpDone: perks.firstTopUpDone || order.packKind === "gems" || Boolean(order.isFirstTopUp),
        vipPoints: perks.vipPoints + gainedVipPts,
        vipUntil: nextVipUntil,
        vipPlan: nextVipPlan,
        weekly: {
          ...perks.weekly,
          [wk]: {
            boughtPackIds: [...wkProg.boughtPackIds, order.packId],
            spentVnd: wkProg.spentVnd + order.amount,
            claimedMilestones: wkProg.claimedMilestones,
          },
        },
      };
      await saveUserPerks(order.userId, nextPerks, tx);

      return { paid: true, order: updated, message: `đã cộng ${order.gems} Kim Cương` };
    }

    return { paid: false, order: updated, message: "đã ghi nhận, chưa đủ tiền" };
  });
}

export async function cancelGameGemOrder(code: string, note?: string): Promise<GemOrder | null> {
  const orderKey = ORDER_PREFIX + code.toUpperCase();
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Setting" WHERE "key" = ${orderKey} FOR UPDATE`;
    const row = await tx.setting.findUnique({ where: { key: orderKey } });
    if (!row) return null;
    const order = JSON.parse(row.value) as GemOrder;
    if (order.status === "PAID") return order;
    const updated: GemOrder = {
      ...order,
      status: "CANCELLED",
      note: note || order.note || "Admin hủy đơn",
    };
    await tx.setting.update({ where: { key: orderKey }, data: { value: JSON.stringify(updated) } });
    return updated;
  });
}

/** Nhận quà Kim Cương hàng ngày của Thẻ VIP */
export async function claimVipDailyReward(userId: string, restaurantId: string) {
  const now = new Date();
  const today = vnDayKey(now);
  return db.$transaction(async (tx) => {
    const perks = await getUserPerks(userId, tx);
    if (!perks.vipUntil || new Date(perks.vipUntil).getTime() <= now.getTime()) {
      throw new Error("Bạn chưa có Thẻ VIP đang hoạt động");
    }
    if (perks.vipClaimedDate === today) {
      throw new Error("Hôm nay bạn đã nhận quà Thẻ VIP rồi, quay lại vào ngày mai nhé");
    }
    const baseDailyGems = perks.vipPlan === "month" ? 35 : 25;
    const tier = vipTierForPoints(perks.vipPoints);
    const totalGems = baseDailyGems + tier.dailyBonusGems;
    const totalCoins = 1000 + tier.dailyBonusCoins;

    await tx.gameRestaurant.update({
      where: { id: restaurantId },
      data: {
        gems: { increment: totalGems },
        coins: { increment: totalCoins },
      },
    });
    const nextPerks = await saveUserPerks(userId, { ...perks, vipClaimedDate: today }, tx);
    return { totalGems, totalCoins, perks: nextPerks };
  });
}

/** Nhận thưởng mốc tích lũy nạp tuần */
export async function claimWeeklyMilestone(userId: string, restaurantId: string, targetVnd: number) {
  const milestone = WEEKLY_MILESTONES.find((m) => m.targetVnd === targetVnd);
  if (!milestone) throw new Error("Mốc tích lũy tuần không hợp lệ");
  const now = new Date();
  const weekKey = vnWeekKey(now);

  return db.$transaction(async (tx) => {
    const perks = await getUserPerks(userId, tx);
    const wkProg = perks.weekly[weekKey] ?? { boughtPackIds: [], spentVnd: 0, claimedMilestones: [] };
    if (wkProg.spentVnd < milestone.targetVnd) {
      throw new Error(`Chưa đạt mốc nạp ${milestone.targetVnd.toLocaleString("vi-VN")}đ trong tuần này`);
    }
    if (wkProg.claimedMilestones.includes(milestone.targetVnd)) {
      throw new Error("Bạn đã nhận phần thưởng mốc này trong tuần rồi");
    }

    const rest = await tx.gameRestaurant.findUnique({
      where: { id: restaurantId },
      select: { id: true, ingredients: true },
    });
    if (!rest) throw new Error("Không tìm thấy quán");

    await tx.gameRestaurant.update({
      where: { id: rest.id },
      data: {
        gems: { increment: milestone.gems },
        coins: { increment: milestone.coins },
        ...(milestone.rareIngQty > 0
          ? { ingredients: addRareIngredients(rest.ingredients, milestone.rareIngQty) as Prisma.InputJsonValue }
          : {}),
      },
    });

    const nextPerks = await saveUserPerks(
      userId,
      {
        ...perks,
        weekly: {
          ...perks.weekly,
          [weekKey]: {
            ...wkProg,
            claimedMilestones: [...wkProg.claimedMilestones, milestone.targetVnd],
          },
        },
      },
      tx,
    );
    return { milestone, perks: nextPerks };
  });
}
