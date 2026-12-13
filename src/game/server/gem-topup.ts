import "server-only";
import { randomBytes } from "node:crypto";
import { toDataURL } from "qrcode";
import { db } from "@/lib/db";
import { getSettings, supportZalo } from "@/lib/settings";
import { bankName, vietQrPayload } from "@/lib/vietqr";

export interface GemPack {
  id: string;
  name: string;
  amount: number;
  gems: number;
  bonus: number;
  badge?: string;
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
  amount: number;
  gems: number;
  status: "PENDING" | "PAID" | "CANCELLED";
  createdAt: string;
  paidAt?: string;
  paidAmount?: number;
  bankRef?: string;
  note?: string;
}

const PACKS_KEY = "GAME_GEM_PACKS";
const ORDER_PREFIX = "GAME_GEM_ORDER:";
const BANKREF_PREFIX = "GAME_GEM_BANKREF:";

export const DEFAULT_GEM_PACKS: GemPack[] = [
  { id: "pack_10k", name: "Gói Khởi Đầu", amount: 10_000, gems: 50, bonus: 0, enabled: true },
  { id: "pack_20k", name: "Gói Phổ Biến", amount: 20_000, gems: 100, bonus: 10, badge: "Phổ biến", enabled: true },
  { id: "pack_50k", name: "Gói Đầu Bếp", amount: 50_000, gems: 250, bonus: 40, enabled: true },
  { id: "pack_100k", name: "Gói Nhà Hàng", amount: 100_000, gems: 500, bonus: 100, badge: "Tiết kiệm", enabled: true },
  { id: "pack_200k", name: "Gói Đại Gia", amount: 200_000, gems: 1000, bonus: 250, enabled: true },
  { id: "pack_500k", name: "Gói Hoàng Gia", amount: 500_000, gems: 2500, bonus: 750, badge: "Siêu hời", enabled: true },
];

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

function sanitizePacks(input: unknown): GemPack[] {
  if (!Array.isArray(input)) return DEFAULT_GEM_PACKS;
  const out: GemPack[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const o = raw as Record<string, unknown>;
    const id = String(o.id ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
    const name = String(o.name ?? "").trim().slice(0, 40);
    const amount = Math.max(1000, Math.min(50_000_000, Math.round(Number(o.amount) || 0)));
    const gems = Math.max(1, Math.min(1_000_000, Math.round(Number(o.gems) || 0)));
    const bonus = Math.max(0, Math.min(1_000_000, Math.round(Number(o.bonus) || 0)));
    const badge = typeof o.badge === "string" ? o.badge.trim().slice(0, 20) : "";
    const enabled = o.enabled !== false;
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name, amount, gems, bonus, ...(badge ? { badge } : {}), enabled });
  }
  return out.length > 0 ? out : DEFAULT_GEM_PACKS;
}

export async function getGemPacks(): Promise<GemPack[]> {
  const row = await db.setting.findUnique({ where: { key: PACKS_KEY } });
  if (!row) return DEFAULT_GEM_PACKS;
  try {
    return sanitizePacks(JSON.parse(row.value));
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
  const totalGems = params.pack.gems + (params.pack.bonus || 0);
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
      amount: params.pack.amount,
      gems: totalGems,
      status: "PENDING",
      createdAt: new Date().toISOString(),
    };
    await db.setting.create({ data: { key, value: JSON.stringify(order) } });
    return order;
  }
  throw new Error("Không thể tạo mã đơn nạp, vui lòng thử lại");
}

/** Ghi nhận thanh toán (từ webhook SePay hoặc Admin bấm duyệt thủ công) và cộng Gems nguyên tử */
export async function recordGameGemPayment(
  code: string,
  info: { amount: number; bankRef?: string; note?: string; forceApprove?: boolean },
): Promise<{ paid: boolean; order: GemOrder | null; message: string }> {
  const normalizedCode = code.toUpperCase();
  const orderKey = ORDER_PREFIX + normalizedCode;

  return db.$transaction(async (tx) => {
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

    const updated: GemOrder = {
      ...order,
      paidAmount: info.forceApprove ? Math.max(order.amount, totalReceived) : totalReceived,
      bankRef: info.bankRef ?? order.bankRef,
      note: info.note ? (order.note ? `${order.note}; ${info.note}` : info.note) : order.note,
      status: enough ? "PAID" : "PENDING",
      ...(enough ? { paidAt: new Date().toISOString() } : {}),
    };

    if (info.bankRef) {
      await tx.setting.create({ data: { key: BANKREF_PREFIX + info.bankRef, value: normalizedCode } });
    }

    await tx.setting.update({
      where: { key: orderKey },
      data: { value: JSON.stringify(updated) },
    });

    if (enough) {
      await tx.gameRestaurant.update({
        where: { id: order.restaurantId },
        data: { gems: { increment: order.gems } },
      });
      return { paid: true, order: updated, message: `đã cộng ${order.gems} Kim Cương` };
    }

    return { paid: false, order: updated, message: "đã ghi nhận, chưa đủ tiền" };
  });
}

export async function cancelGameGemOrder(code: string, note?: string): Promise<GemOrder | null> {
  const orderKey = ORDER_PREFIX + code.toUpperCase();
  const row = await db.setting.findUnique({ where: { key: orderKey } });
  if (!row) return null;
  const order = JSON.parse(row.value) as GemOrder;
  if (order.status === "PAID") return order;
  const updated: GemOrder = {
    ...order,
    status: "CANCELLED",
    note: note || order.note || "Admin hủy đơn",
  };
  await db.setting.update({ where: { key: orderKey }, data: { value: JSON.stringify(updated) } });
  return updated;
}
