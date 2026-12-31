import { paymentTransaction, type PaymentTx } from "@/lib/payment-transaction";
import "server-only";
import { randomInt } from "node:crypto";
import { db } from "./db";
import { getCurrentUser } from "./dal";
import { hasPermission } from "./permissions";
import { readVisitorId } from "./studio-access";

/*
 * Khách mua quyền tải bản gốc của một album Studio (StudioAlbum.unlockPriceVnd), cùng hạ tầng với nâng gói thiệp:
 * VietQR về tài khoản nhận tiền của trang (paymentAccount), đối soát bằng webhook SePay /api/thanh-toan/sepay.
 * Mã đơn tiền tố WDS (đơn thiệp là WDL) nên webhook phân biệt được hai loại.
 * Quyền tải gắn với cookie `vid` của trình duyệt đã trả tiền.
 */

export const STUDIO_ORDER_PREFIX = "WDS";
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_RE = new RegExp(`${STUDIO_ORDER_PREFIX}[${ALPHABET}]{6}`);

/** Giá mở khóa tối thiểu / tối đa chủ studio được đặt */
export const UNLOCK_PRICE = { MIN: 10_000, MAX: 50_000_000 };

export function newStudioOrderCode() {
  let s = STUDIO_ORDER_PREFIX;
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

export function findStudioOrderCode(text: string) {
  const up = text.toUpperCase();
  return up.match(CODE_RE)?.[0] ?? up.replace(/[^A-Z0-9]/g, "").match(CODE_RE)?.[0] ?? null;
}

/** Trình duyệt hiện tại đã trả tiền mở khóa album này chưa. Đọc cookie: chỉ gọi trong request / Suspense. */
export async function hasPaidUnlock(albumId: string) {
  const vid = await readVisitorId();
  if (!vid) return false;
  const paid = await db.studioOrder.findFirst({ where: { albumId, visitorId: vid, status: "PAID" }, select: { id: true } });
  return !!paid;
}

/** Ai được tải bản gốc: chủ album, admin (studio:edit_any), album cho tải miễn phí, hoặc trình duyệt đã trả tiền mở khóa */
export async function canDownloadOriginal(album: { id: string; allowDownload: boolean; profile: { userId: string } }) {
  if (album.allowDownload) return true;
  const user = await getCurrentUser();
  if (user?.id === album.profile.userId || hasPermission(user, "studio:edit_any")) return true;
  return hasPaidUnlock(album.id);
}

/**
 * Ghi nhận tiền về cho đơn mở khóa. Cộng dồn chuyển khoản nhiều lần; đủ tiền thì PAID.
 * Cập nhật có điều kiện status = PENDING nên hai webhook đồng thời không ghi nhận hai lần.
 * Trả về albumId khi đơn vừa chuyển sang PAID.
 */
export async function recordStudioPayment(
  orderId: string,
  o: { amount: number; bankRef?: string; note?: string; force?: boolean; tx?: PaymentTx },
): Promise<{ paid: boolean; albumId: string | null }> {
  return paymentTransaction(o.tx, async (tx) => {
    if (!o.tx) await tx.$queryRaw`SELECT 1 FROM "StudioOrder" WHERE "id" = ${orderId} FOR UPDATE`;
    const order = await tx.studioOrder.findUnique({ where: { id: orderId } });
    if (!order || order.status !== "PENDING") return { paid: order?.status === "PAID", albumId: null };

    const received = o.force ? Math.max(order.amount, order.paidAmount ?? 0) : (order.paidAmount ?? 0) + Math.max(0, o.amount);
    const paid = o.force || received >= order.amount;
    const note = [order.note, o.note].filter(Boolean).join(" · ").slice(0, 500) || null;
    const { count } = await tx.studioOrder.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: {
        paidAmount: received,
        ...(o.bankRef && { bankRef: o.bankRef }),
        note,
        ...(paid && { status: "PAID", paidAt: new Date() }),
      },
    });
    return { paid: !!count && paid, albumId: count && paid ? order.albumId : null };
  });
}
