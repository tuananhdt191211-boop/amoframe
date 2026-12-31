import { paymentTransaction, type PaymentTx } from "@/lib/payment-transaction";
import "server-only";
import { randomInt } from "node:crypto";
import { PLANS } from "./plans";
import { getSettings } from "./settings";
import { bankName, isBankBin } from "./vietqr";

/*
 * Thanh toán nâng gói bằng chuyển khoản ngân hàng (VietQR).
 * Mỗi đơn có một mã (VD WDL7K3QPM) khách ghi trong nội dung chuyển khoản. Tiền về thì:
 *  - tự động: SePay đọc biến động số dư và gọi webhook /api/thanh-toan/sepay, tìm mã trong nội dung;
 *  - thủ công: admin xem sao kê rồi bấm xác nhận ở /admin/orders.
 * Cả hai đều đi qua recordPayment.
 */

export const ORDER_PREFIX = "WDL";
// Bỏ các ký tự dễ nhầm (0/O, 1/I/L) vì khách có thể gõ tay mã vào nội dung chuyển khoản
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_RE = new RegExp(`${ORDER_PREFIX}[${ALPHABET}]{6}`);

/** Đơn chờ quá lâu thì tạo mã mới (giá có thể đã đổi) */
export const ORDER_TTL_MS = 3 * 24 * 60 * 60 * 1000;

/** Đơn tạo sau mốc này còn hạn */
export function orderCutoff() {
  return new Date(Date.now() - ORDER_TTL_MS);
}

export function isOrderExpired(createdAt: Date) {
  return createdAt < orderCutoff();
}

export function newOrderCode() {
  let s = ORDER_PREFIX;
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

/** Tìm mã đơn trong nội dung chuyển khoản. Ngân hàng hay chèn thêm chữ, dấu cách, dấu gạch vào nội dung. */
export function findOrderCode(text: string) {
  const up = text.toUpperCase();
  return up.match(CODE_RE)?.[0] ?? up.replace(/[^A-Z0-9]/g, "").match(CODE_RE)?.[0] ?? null;
}

export type PaymentAccount = { bin: string; bank: string; account: string; holder: string };

/** Tài khoản nhận tiền của chủ trang (admin nhập ở /admin/settings). Chưa cấu hình thì trả null: tạm dừng nhận thanh toán. */
export async function paymentAccount(): Promise<PaymentAccount | null> {
  const s = await getSettings();
  const bin = s.PAYMENT_BANK_BIN;
  const account = s.PAYMENT_ACCOUNT_NO;
  const holder = s.PAYMENT_ACCOUNT_NAME;
  if (!isBankBin(bin) || !/^\d{4,20}$/.test(account) || !holder) return null;
  return { bin, bank: bankName(bin), account, holder: holder.toUpperCase() };
}

/** Khóa API webhook SePay; rỗng nghĩa là chưa bật tự động đối soát */
export async function sepayKey() {
  return (await getSettings()).SEPAY_API_KEY;
}

/**
 * Ghi nhận tiền về cho một đơn. Cộng dồn nếu khách chuyển làm nhiều lần; đủ tiền thì đơn thành PAID và
 * đám cưới được nâng gói (không bao giờ hạ gói). Trả về slug của thiệp nếu gói vừa đổi, để bên gọi làm mới cache.
 * `force`: admin xác nhận tay, coi như đã đủ tiền.
 */
export async function recordPayment(
  orderId: string,
  o: { amount: number; bankRef?: string; note?: string; force?: boolean; tx?: PaymentTx },
): Promise<{ paid: boolean; slug: string | null }> {
  return paymentTransaction(o.tx, async (tx) => {
    if (!o.tx) await tx.$queryRaw`SELECT 1 FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { wedding: { select: { id: true, slug: true, plan: true } } },
    });
    if (!order || order.status !== "PENDING") return { paid: order?.status === "PAID", slug: null };

    const received = o.force ? Math.max(order.amount, order.paidAmount ?? 0) : (order.paidAmount ?? 0) + Math.max(0, o.amount);
    const paid = o.force || received >= order.amount;
    const note = [order.note, o.note].filter(Boolean).join(" · ").slice(0, 500) || null;
    // Điều kiện status = PENDING chặn hai webhook đồng thời cùng ghi nhận
    const { count } = await tx.order.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: {
        paidAmount: received,
        ...(o.bankRef && { bankRef: o.bankRef }),
        note,
        ...(paid && { status: "PAID", paidAt: new Date() }),
      },
    });
    if (!count || !paid) return { paid: false, slug: null };

    const lower = (Object.keys(PLANS) as (keyof typeof PLANS)[]).filter((plan) => PLANS[plan].rank < PLANS[order.plan].rank);
    const upgrade = await tx.wedding.updateMany({ where: { id: order.wedding.id, plan: { in: lower } }, data: { plan: order.plan } });
    if (upgrade.count) {
      return { paid: true, slug: order.wedding.slug };
    }
    return { paid: true, slug: null };
  });
}
