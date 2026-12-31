import type { PaymentTx } from "@/lib/payment-transaction";
import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { letterTag } from "@/lib/letter-cards";
import { findLetterOrderCode, recordLetterPayment } from "@/lib/letter-orders";
import { findOrderCode, isOrderExpired, paymentAccount, recordPayment, sepayKey } from "@/lib/payments";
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
  const got =
    req.headers
      .get("authorization")
      ?.replace(/^apikey\s+/i, "")
      .trim() ?? "";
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

  if (!txn || typeof txn !== "object" || Array.isArray(txn)) return Response.json({ success: false }, { status: 400 });
  if (txn.transferType !== "in") return ok("bỏ qua: không phải tiền vào");
  const account = await paymentAccount();
  if (!account) return Response.json({ success: false, message: "Chưa cấu hình tài khoản" }, { status: 503 });
  const id = String(txn.id ?? "").trim();
  const amount = Number(txn.transferAmount);
  if (
    !txn.accountNumber ||
    (typeof txn.id === "number" && !Number.isSafeInteger(txn.id)) ||
    !["string", "number"].includes(typeof txn.id) ||
    !/^[a-zA-Z0-9_-]{1,80}$/.test(id) ||
    !["string", "number"].includes(typeof txn.transferAmount) ||
    !Number.isSafeInteger(amount) ||
    amount > 2147483647
  ) {
    return Response.json({ success: false, message: "Giao dịch không hợp lệ" }, { status: 400 });
  }
  if (txn.accountNumber !== account.account) return ok("bỏ qua: tài khoản khác");
  if (amount <= 0) return ok("bỏ qua: số tiền 0");
  const bankRef = "sepay:" + id;
  const text = [txn.code, txn.content, txn.description].filter((v) => typeof v === "string").join(" ");
  const compact = text.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const codes = new Set(compact.match(/WD[LPST][ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}/g));
  const gems = text.toUpperCase().match(/\bWDG[A-Z0-9]{6,10}\b/g) ?? [];
  for (const gem of gems) if (findGameGemOrderCode(gem)) codes.add(gem);
  const code = codes.size === 1 ? Array.from(codes)[0] : null;

  const result = await db.$transaction(async (tx) => {
    // Ghi mã duy nhất và cấp quyền trong cùng giao dịch.
    const claim = await tx.bankReceipt.createMany({ data: [{ bankRef, code, amount }], skipDuplicates: true });
    if (!claim.count) return { message: "đã ghi nhận trước đó" };
    const result: Outcome = code
      ? await apply(tx, code, bankRef, amount)
      : { message: codes.size ? "nhiều mã đơn" : "bỏ qua: không có mã đơn", issue: codes.size ? "Nhiều mã đơn" : "Thiếu mã đơn" };
    if (result.issue) await tx.bankReceipt.update({ where: { bankRef }, data: { issue: result.issue } });
    return result;
  });
  if ("tag" in result && result.tag) revalidateTag(result.tag, { expire: 0 });
  return ok(result.message);
}

type Outcome = { message: string; issue?: string; tag?: string };
async function apply(tx: PaymentTx, code: string, bankRef: string, amount: number): Promise<Outcome> {
  const info = { tx, amount, bankRef, note: `SePay ${amount.toLocaleString("vi-VN")}đ (${bankRef})` };
  if (code.startsWith("WDG")) {
    const r = await recordGameGemPayment(code, info);
    return {
      message: r.message,
      issue: !r.order || r.order.bankRef !== bankRef ? "Kiểm tra đơn Gems" : (r.order.paidAmount ?? 0) > r.order.amount ? "Chuyển dư" : undefined,
    };
  }

  // Khóa trước khi đọc để số còn thiếu và trạng thái cùng phản ánh lần chuyển gần nhất.
  const select = { id: true, status: true, amount: true, paidAmount: true, createdAt: true, bankRef: true };
  const where = { code };
  async function read() {
    if (findOrderCode(code)) {
      await tx.$queryRaw`SELECT 1 FROM "Order" WHERE code = ${code} FOR UPDATE`;
      return tx.order.findUnique({ where, select });
    }
    if (findStudioPlanCode(code)) {
      await tx.$queryRaw`SELECT 1 FROM "StudioPlanOrder" WHERE code = ${code} FOR UPDATE`;
      return tx.studioPlanOrder.findUnique({ where, select });
    }
    if (findStudioOrderCode(code)) {
      await tx.$queryRaw`SELECT 1 FROM "StudioOrder" WHERE code = ${code} FOR UPDATE`;
      return tx.studioOrder.findUnique({ where, select });
    }
    if (findLetterOrderCode(code)) {
      await tx.$queryRaw`SELECT 1 FROM "LetterOrder" WHERE code = ${code} FOR UPDATE`;
      return tx.letterOrder.findUnique({ where, select });
    }
  }
  const order = await read();
  if (!order) return { message: "bỏ qua: không tìm thấy đơn", issue: "Không tìm thấy đơn" };
  if (order.bankRef === bankRef) return { message: "đã ghi nhận trước đó" };
  if (order.status === "PAID") return { message: "đơn đã thanh toán", issue: "Chuyển thêm sau thanh toán" };
  if (order.status !== "PENDING") return { message: "đơn đã hủy", issue: "Đơn đã hủy" };
  if (isOrderExpired(order.createdAt)) return { message: "đơn hết hạn", issue: "Đơn hết hạn" };
  const total = (order.paidAmount ?? 0) + amount;
  if (total > 2147483647) return { message: "cần đối soát", issue: "Vượt giới hạn ghi nhận" };
  const issue = total > order.amount ? `Dư ${(total - order.amount).toLocaleString("vi-VN")}đ` : undefined;
  const partial = "đã ghi nhận, chưa đủ tiền";
  if (findOrderCode(code)) {
    const r = await recordPayment(order.id, info);
    return {
      message: r.paid ? "đã nâng gói" : partial,
      tag: r.slug ? weddingTag(r.slug) : undefined,
      issue: r.paid && !r.slug ? "Gói đã được mở trước đó" : issue,
    };
  }
  if (findLetterOrderCode(code)) {
    const r = await recordLetterPayment(order.id, info);
    return {
      message: r.paid ? "đã mở link thư tay" : partial,
      tag: r.slug ? letterTag(r.slug) : undefined,
      issue: r.paid && !r.slug ? "Thư đã xóa" : issue,
    };
  }
  if (findStudioPlanCode(code)) {
    const r = await recordStudioPlanPayment(order.id, info);
    return { message: r.paid ? "đã mở gói Studio" : partial, issue };
  }
  const r = await recordStudioPayment(order.id, info);
  return { message: r.paid ? "đã mở khóa tải bản gốc" : partial, issue };
}
