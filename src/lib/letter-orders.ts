import { paymentTransaction, type PaymentTx } from "@/lib/payment-transaction";
import "server-only";
import { randomInt } from "node:crypto";

/*
 * Đơn mở link gửi của một lá thư tay, cùng hạ tầng với nâng gói thiệp: VietQR về tài khoản của trang,
 * webhook SePay hoặc admin xác nhận tay. Mã đơn tiền tố WDT (thiệp WDL, ảnh gốc WDS, gói Studio WDP, game WDG).
 */

export const LETTER_ORDER_PREFIX = "WDT";
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_RE = new RegExp(`${LETTER_ORDER_PREFIX}[${ALPHABET}]{6}`);

export function newLetterOrderCode() {
  let s = LETTER_ORDER_PREFIX;
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

export function findLetterOrderCode(text: string) {
  const up = text.toUpperCase();
  return up.match(CODE_RE)?.[0] ?? up.replace(/[^A-Z0-9]/g, "").match(CODE_RE)?.[0] ?? null;
}

/**
 * Ghi nhận tiền về. Cộng dồn chuyển khoản nhiều lần; đủ tiền thì PAID và mở link lá thư trong cùng giao dịch.
 * Cập nhật có điều kiện status = PENDING nên hai webhook đồng thời không ghi hai lần. Trả slug để bên gọi làm mới cache.
 */
export async function recordLetterPayment(orderId: string, o: { amount: number; bankRef?: string; note?: string; force?: boolean; tx?: PaymentTx }): Promise<{ paid: boolean; slug: string | null }> {
  return paymentTransaction(o.tx, async (tx) => {
    if (!o.tx) await tx.$queryRaw`SELECT 1 FROM "LetterOrder" WHERE "id" = ${orderId} FOR UPDATE`;
    const order = await tx.letterOrder.findUnique({ where: { id: orderId }, include: { letter: { select: { id: true, slug: true, paidAt: true } } } });
    if (!order || order.status !== "PENDING") return { paid: order?.status === "PAID", slug: null };

    const received = o.force ? Math.max(order.amount, order.paidAmount ?? 0) : (order.paidAmount ?? 0) + Math.max(0, o.amount);
    const paid = o.force || received >= order.amount;
    const note = [order.note, o.note].filter(Boolean).join(" · ").slice(0, 500) || null;
    const { count } = await tx.letterOrder.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: { paidAmount: received, ...(o.bankRef && { bankRef: o.bankRef }), note, ...(paid && { status: "PAID", paidAt: new Date() }) },
    });
    if (!count || !paid) return { paid: false, slug: null };
    // Thư đã bị xóa sau khi tạo đơn: tiền vẫn được ghi, admin hoàn lại nếu khách yêu cầu
    if (!order.letter) return { paid: true, slug: null };
    if (!order.letter.paidAt) await tx.letterCard.update({ where: { id: order.letter.id }, data: { paidAt: new Date() } });
    return { paid: true, slug: order.letter.slug };
  });
}
