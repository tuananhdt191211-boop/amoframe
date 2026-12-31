import { paymentTransaction, type PaymentTx } from "@/lib/payment-transaction";
import "server-only";
import { randomInt } from "node:crypto";
import { currentStudioPrices } from "./plan-prices";
import { applyStudioPlan } from "./studio-plans";

/*
 * Đơn mua / gia hạn gói dung lượng Studio (src/lib/studio-plans.ts), cùng hạ tầng với nâng gói thiệp:
 * VietQR về tài khoản của trang, webhook SePay hoặc admin xác nhận tay. Mã đơn tiền tố WDP (thiệp WDL, ảnh gốc WDS, game WDG).
 */

export const STUDIO_PLAN_ORDER_PREFIX = "WDP";
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_RE = new RegExp(`${STUDIO_PLAN_ORDER_PREFIX}[${ALPHABET}]{6}`);

export function newStudioPlanCode() {
  let s = STUDIO_PLAN_ORDER_PREFIX;
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

export function findStudioPlanCode(text: string) {
  const up = text.toUpperCase();
  return up.match(CODE_RE)?.[0] ?? up.replace(/[^A-Z0-9]/g, "").match(CODE_RE)?.[0] ?? null;
}

/**
 * Ghi nhận tiền về. Cộng dồn chuyển khoản nhiều lần; đủ tiền thì PAID và mở / gia hạn gói trong cùng giao dịch.
 * Cập nhật có điều kiện status = PENDING nên hai webhook đồng thời không cộng hạn hai lần; khóa dòng hồ sơ
 * để hai đơn khác nhau trả cùng lúc không ghi đè hạn của nhau.
 */
export async function recordStudioPlanPayment(orderId: string, o: { amount: number; bankRef?: string; note?: string; force?: boolean; tx?: PaymentTx }): Promise<{ paid: boolean }> {
  const prices = await currentStudioPrices();
  return paymentTransaction(o.tx, async (tx) => {
    if (!o.tx) await tx.$queryRaw`SELECT 1 FROM "StudioPlanOrder" WHERE "id" = ${orderId} FOR UPDATE`;
    const order = await tx.studioPlanOrder.findUnique({ where: { id: orderId } });
    if (!order || order.status !== "PENDING") return { paid: order?.status === "PAID" };

    const received = o.force ? Math.max(order.amount, order.paidAmount ?? 0) : (order.paidAmount ?? 0) + Math.max(0, o.amount);
    const paid = o.force || received >= order.amount;
    const note = [order.note, o.note].filter(Boolean).join(" · ").slice(0, 500) || null;
    const { count } = await tx.studioPlanOrder.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: { paidAmount: received, ...(o.bankRef && { bankRef: o.bankRef }), note, ...(paid && { status: "PAID", paidAt: new Date() }) },
    });
    if (!count || !paid) return { paid: false };

    await tx.$executeRaw`SELECT 1 FROM "CreatorProfile" WHERE "id" = ${order.profileId} FOR UPDATE`;
    const cur = await tx.creatorProfile.findUniqueOrThrow({ where: { id: order.profileId }, select: { studioPlan: true, studioPlanUntil: true } });
    await tx.creatorProfile.update({ where: { id: order.profileId }, data: applyStudioPlan(cur, order, prices) });
    return { paid: true };
  });
}
