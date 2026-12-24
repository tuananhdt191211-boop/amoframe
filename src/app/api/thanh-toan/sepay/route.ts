import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { letterTag } from "@/lib/letter-cards";
import { findLetterOrderCode, recordLetterPayment } from "@/lib/letter-orders";
import { findOrderCode, paymentAccount, recordPayment, sepayKey } from "@/lib/payments";
import { weddingTag } from "@/lib/public-data";
import { findStudioPlanCode, recordStudioPlanPayment } from "@/lib/studio-plan-orders";
import { findStudioOrderCode, recordStudioPayment } from "@/lib/studio-payments";
import { findGameGemOrderCode, recordGameGemPayment } from "@/game/server/gem-topup";

/*
 * Webhook của SePay (sepay.vn): mỗi khi tài khoản nhận tiền có biến động, SePay POST giao dịch tới đây.
 * Cấu hình trên SePay: URL https://<tên miền>/api/thanh-toan/sepay, kiểu chứng thực "API Key",
 * khóa trùng "Khóa API SePay" admin nhập ở /admin/settings. SePay gửi header "Authorization: Apikey <khóa>".
 * Trả {success: true} để SePay không gửi lại; trả lỗi (4xx/5xx) thì SePay thử lại sau.
 */

type SepayTxn = {
  id?: number | string;
  accountNumber?: string;
  code?: string | null;
  content?: string;
  description?: string;
  transferType?: "in" | "out";
  transferAmount?: number;
  referenceCode?: string;
};

async function authorized(req: Request) {
  const key = await sepayKey();
  if (!key) return false;
  const got = req.headers.get("authorization")?.replace(/^apikey\s+/i, "").trim() ?? "";
  const a = Buffer.from(got);
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

const ok = (message: string) => Response.json({ success: true, message });

export async function POST(req: Request) {
  if (!(await authorized(req))) return Response.json({ success: false, message: "Unauthorized" }, { status: 401 });

  let txn: SepayTxn;
  try {
    txn = (await req.json()) as SepayTxn;
  } catch {
    return Response.json({ success: false, message: "Bad JSON" }, { status: 400 });
  }

  // Chỉ quan tâm tiền vào, đúng tài khoản nhận của trang
  if (txn.transferType !== "in") return ok("bỏ qua: không phải tiền vào");
  const account = await paymentAccount();
  if (account && txn.accountNumber && txn.accountNumber !== account.account) return ok("bỏ qua: tài khoản khác");
  const amount = Math.round(Number(txn.transferAmount) || 0);
  if (amount <= 0) return ok("bỏ qua: số tiền 0");

  const bankRef = txn.id != null ? `sepay:${txn.id}` : undefined;
  if (bankRef && (await db.order.findUnique({ where: { bankRef }, select: { id: true } }))) return ok("đã ghi nhận trước đó");

  const text = `${txn.code ?? ""} ${txn.content ?? ""} ${txn.description ?? ""}`;
  const code = findOrderCode(text);
  if (!code) {
    // Đơn mở khóa tải bản gốc của Creator Studio (mã WDS…)
    const studioCode = findStudioOrderCode(text);
    if (!studioCode) {
      // Đơn gói dung lượng Studio (mã WDP…)
      const planCode = findStudioPlanCode(text);
      if (planCode) {
        if (bankRef && (await db.studioPlanOrder.findUnique({ where: { bankRef }, select: { id: true } }))) return ok("đã ghi nhận trước đó");
        const planOrder = await db.studioPlanOrder.findUnique({ where: { code: planCode }, select: { id: true, status: true } });
        if (!planOrder) return ok("bỏ qua: không tìm thấy đơn");
        if (planOrder.status === "PAID") return ok("đơn đã thanh toán");
        const r = await recordStudioPlanPayment(planOrder.id, {
          amount,
          bankRef,
          note: `SePay ${amount.toLocaleString("vi-VN")}đ${txn.referenceCode ? ` (${txn.referenceCode})` : ""}`,
        });
        return ok(r.paid ? "đã mở gói Studio" : "đã ghi nhận, chưa đủ tiền");
      }
      // Đơn mở link thư tay (mã WDT…)
      const letterCode = findLetterOrderCode(text);
      if (letterCode) {
        if (bankRef && (await db.letterOrder.findUnique({ where: { bankRef }, select: { id: true } }))) return ok("đã ghi nhận trước đó");
        const letterOrder = await db.letterOrder.findUnique({ where: { code: letterCode }, select: { id: true, status: true } });
        if (!letterOrder) return ok("bỏ qua: không tìm thấy đơn");
        if (letterOrder.status === "PAID") return ok("đơn đã thanh toán");
        const r = await recordLetterPayment(letterOrder.id, {
          amount,
          bankRef,
          note: `SePay ${amount.toLocaleString("vi-VN")}đ${txn.referenceCode ? ` (${txn.referenceCode})` : ""}`,
        });
        if (r.slug) revalidateTag(letterTag(r.slug), { expire: 0 });
        return ok(r.paid ? "đã mở link thư tay" : "đã ghi nhận, chưa đủ tiền");
      }
      // Đơn nạp Kim Cương cho mini game /restaurant (mã WDG…)
      const gemCode = findGameGemOrderCode(text);
      if (!gemCode) return ok("bỏ qua: không có mã đơn");
      const r = await recordGameGemPayment(gemCode, {
        amount,
        bankRef,
        note: `SePay ${amount.toLocaleString("vi-VN")}đ${txn.referenceCode ? ` (${txn.referenceCode})` : ""}`,
      });
      return ok(r.message);
    }
    if (bankRef && (await db.studioOrder.findUnique({ where: { bankRef }, select: { id: true } }))) return ok("đã ghi nhận trước đó");
    const studioOrder = await db.studioOrder.findUnique({ where: { code: studioCode }, select: { id: true, status: true } });
    if (!studioOrder) return ok("bỏ qua: không tìm thấy đơn");
    if (studioOrder.status === "PAID") return ok("đơn đã thanh toán");
    const r = await recordStudioPayment(studioOrder.id, {
      amount,
      bankRef,
      note: `SePay ${amount.toLocaleString("vi-VN")}đ${txn.referenceCode ? ` (${txn.referenceCode})` : ""}`,
    });
    return ok(r.paid ? "đã mở khóa tải bản gốc" : "đã ghi nhận, chưa đủ tiền");
  }
  const order = await db.order.findUnique({ where: { code }, select: { id: true, status: true } });
  if (!order) return ok("bỏ qua: không tìm thấy đơn");
  if (order.status === "PAID") return ok("đơn đã thanh toán");

  const { paid, slug } = await recordPayment(order.id, {
    amount,
    bankRef,
    note: `SePay ${amount.toLocaleString("vi-VN")}đ${txn.referenceCode ? ` (${txn.referenceCode})` : ""}`,
  });
  if (slug) revalidateTag(weddingTag(slug), { expire: 0 });
  return ok(paid ? "đã nâng gói" : "đã ghi nhận, chưa đủ tiền");
}
