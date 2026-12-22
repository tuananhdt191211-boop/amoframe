import "server-only";
import { db } from "./db";

/** Giá, cọc trên lịch hẹn đi theo hợp đồng: thống kê doanh thu ở Lịch làm việc khớp với hợp đồng */
export async function syncBooking(contractId: string) {
  const c = await db.studioContract.findUnique({
    where: { id: contractId },
    select: { bookingId: true, totalVnd: true, status: true, payments: { orderBy: { sortOrder: "asc" }, select: { amountVnd: true, paidAt: true } } },
  });
  if (!c?.bookingId || c.status === "CANCELLED") return;
  const first = c.payments[0];
  await db.studioBooking.update({
    where: { id: c.bookingId },
    data: { priceVnd: c.totalVnd, depositVnd: first?.amountVnd ?? null, depositPaid: !!first?.paidAt },
  });
}

/** Đợt thanh toán của Studio `profile` đã nhận / chưa nhận tiền; false = không phải của Studio này */
export async function setPaymentPaidFor(profile: { id: string }, paymentId: string, paid: boolean) {
  const p = await db.studioPayment.findFirst({ where: { id: paymentId, contract: { profileId: profile.id } }, select: { id: true, contractId: true } });
  if (!p) return false;
  await db.studioPayment.update({ where: { id: p.id }, data: { paidAt: paid ? new Date() : null } });
  await syncBooking(p.contractId);
  return true;
}
