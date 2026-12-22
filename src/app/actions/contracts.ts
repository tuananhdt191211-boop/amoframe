"use server";

import { randomBytes } from "node:crypto";
import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { isDayKey, dayStart, parseMoney } from "@/lib/booking";
import { CONTRACT_LIMITS, totalOf, type ContractItem } from "@/lib/contracts";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { pushContractSigned } from "@/lib/push-events";
import { linkContractClient } from "@/lib/studio-clients";
import { clientIp, hitShared } from "@/lib/rate-limit";
import { isCreatorRole, studioProfileTag } from "@/lib/studio-tags";
import { formToObject, invalid, type FormState } from "@/lib/validation";
import { isBankBin } from "@/lib/vietqr";
import { both, stateIn } from "@/lib/site-messages";
import { getSiteLang } from "@/lib/site-lang-server";

/**
 * Hợp đồng & thanh toán của Studio. Server action là endpoint công khai nên mỗi hàm tự kiểm tra quyền:
 * thợ chỉ đụng tới hợp đồng / gói / đợt thanh toán của Studio mình; khách chỉ ký được qua khóa trong link.
 */

async function myProfile() {
  const user = await requireUser();
  const profile = await db.creatorProfile.findUnique({ where: { userId: user.id }, select: { id: true, role: true, username: true } });
  if (!profile || !isCreatorRole(profile.role)) redirect("/dashboard/studio");
  return profile;
}

const text = (max: number) => z.string().trim().max(max, `Tối đa ${max} ký tự`);
const money = (label: string) => (v: string | undefined) => {
  const n = parseMoney(v);
  if (n == null) return { n: 0 };
  if (Number.isNaN(n)) return { err: `${label}: không hiểu số tiền, gõ kiểu 8000000, 8tr hoặc 800k` };
  if (n > CONTRACT_LIMITS.maxTotal) return { err: `${label}: số tiền quá lớn` };
  return { n };
};

/* ───────── Gói dịch vụ ───────── */

export async function savePackage(_prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await savePackageIn(_prev, formData));
}

async function savePackageIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const profile = await myProfile();
  const raw = formToObject(formData);
  const parsed = z.object({ name: text(120).min(1, "Nhập tên gói"), details: text(1500) }).safeParse({ name: raw.name ?? "", details: raw.details ?? "" });
  const price = money("Giá")(raw.priceVnd);
  const errors = parsed.success ? {} : z.flattenError(parsed.error).fieldErrors;
  if (price.err) Object.assign(errors, { priceVnd: [price.err] });
  if (!parsed.success || price.err) return invalid(errors, raw);
  const id = raw.id?.trim();
  // showPublic: hiện trong bảng giá trên trang Studio công khai
  const data = { name: parsed.data.name, details: parsed.data.details || null, priceVnd: price.n ?? 0, showPublic: raw.showPublic === "on" };
  if (id) {
    const r = await db.studioPackage.updateMany({ where: { id, profileId: profile.id }, data });
    if (!r.count) return { message: "Không tìm thấy gói này." };
  } else {
    const count = await db.studioPackage.count({ where: { profileId: profile.id } });
    if (count >= CONTRACT_LIMITS.packages) return { message: `Tối đa ${CONTRACT_LIMITS.packages} gói.` };
    await db.studioPackage.create({ data: { ...data, profileId: profile.id, sortOrder: count } });
  }
  updateTag(studioProfileTag(profile.username));
  refresh();
  return { ok: true, message: "Đã lưu gói." };
}

export async function deletePackage(id: string) {
  const profile = await myProfile();
  await db.studioPackage.deleteMany({ where: { id, profileId: profile.id } });
  updateTag(studioProfileTag(profile.username));
  refresh();
}

/* ───────── Cài đặt: tài khoản nhận tiền, thông tin in trên hợp đồng, điều khoản mặc định ───────── */

export async function saveContractSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await saveContractSettingsIn(_prev, formData));
}

async function saveContractSettingsIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const profile = await myProfile();
  const raw = formToObject(formData);
  const parsed = z
    .object({
      bankBin: z.union([z.literal(""), z.string().refine(isBankBin, "Chọn ngân hàng trong danh sách")]),
      bankAccountNo: z.union([z.literal(""), z.string().trim().regex(/^[0-9]{4,20}$/, "Số tài khoản chỉ gồm 4–20 chữ số")]),
      bankAccountName: text(60),
      contractPhone: z.union([z.literal(""), z.string().trim().regex(/^[0-9 +().-]{8,20}$/, "Số điện thoại không hợp lệ")]),
      contractAddress: text(200),
      contractTerms: text(CONTRACT_LIMITS.terms),
    })
    .safeParse(Object.fromEntries(["bankBin", "bankAccountNo", "bankAccountName", "contractPhone", "contractAddress", "contractTerms"].map((k) => [k, raw[k] ?? ""])));
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw);
  const d = parsed.data;
  if (!!d.bankBin !== !!d.bankAccountNo) {
    return invalid({ [d.bankBin ? "bankAccountNo" : "bankBin"]: ["Cần cả ngân hàng và số tài khoản (hoặc để trống cả hai)"] }, raw);
  }
  // Tên chủ tài khoản: chữ in hoa không dấu như trên app ngân hàng
  const holder = d.bankAccountName.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "D").toUpperCase();
  await db.creatorProfile.update({
    where: { id: profile.id },
    data: {
      bankBin: d.bankBin || null,
      bankAccountNo: d.bankAccountNo || null,
      bankAccountName: holder || null,
      contractPhone: d.contractPhone || null,
      contractAddress: d.contractAddress || null,
      contractTerms: d.contractTerms || null,
    },
  });
  refresh();
  return { ok: true, message: "Đã lưu cài đặt." };
}

/* ───────── Hợp đồng ───────── */

const itemSchema = z.object({
  name: text(160).min(1, "Hạng mục cần có tên"),
  details: text(600).optional(),
  qty: z.coerce.number().int("Số lượng là số nguyên").min(1, "Số lượng ít nhất 1").max(999),
  priceVnd: z.coerce.number().int().min(0).max(CONTRACT_LIMITS.maxTotal, "Đơn giá quá lớn"),
});
const paymentSchema = z.object({
  id: z.string().max(40).optional(),
  label: text(120).min(1, "Mỗi đợt cần có tên"),
  amountVnd: z.coerce.number().int().min(0).max(CONTRACT_LIMITS.maxTotal),
  dueDate: z.union([z.literal(""), z.string().refine(isDayKey, "Ngày hạn không hợp lệ")]).optional(),
});

const contractSchema = z.object({
  title: text(160).min(1, "Nhập tên hợp đồng"),
  clientName: text(100).min(1, "Nhập tên khách"),
  clientPhone: z.union([z.literal(""), z.string().trim().regex(/^[0-9 +().-]{8,20}$/, "Số điện thoại không hợp lệ")]),
  clientEmail: z.union([z.literal(""), z.email("Email không hợp lệ").max(120)]),
  clientAddress: text(CONTRACT_LIMITS.text),
  workDateText: text(120),
  location: text(CONTRACT_LIMITS.text),
  terms: text(CONTRACT_LIMITS.terms).min(1, "Nhập điều khoản"),
});

function parseJson<T>(raw: string | undefined, schema: z.ZodType<T>, max: number, label: string): { data?: T[]; error?: string } {
  let arr: unknown;
  try {
    arr = JSON.parse(raw || "[]");
  } catch {
    return { error: `${label}: dữ liệu hỏng, tải lại trang` };
  }
  if (!Array.isArray(arr)) return { error: `${label}: dữ liệu hỏng` };
  if (arr.length > max) return { error: `${label}: tối đa ${max} dòng` };
  const out: T[] = [];
  for (const [i, row] of arr.entries()) {
    const r = schema.safeParse(row);
    if (!r.success) return { error: `${label} dòng ${i + 1}: ${r.error.issues[0]?.message ?? "không hợp lệ"}` };
    out.push(r.data);
  }
  return { data: out };
}

/** Giá, cọc trên lịch hẹn đi theo hợp đồng: thống kê doanh thu ở Lịch làm việc khớp với hợp đồng */
async function syncBooking(contractId: string) {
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

/** Số hợp đồng theo năm: "2026-001", "2026-002"… (thử lại nếu hai hợp đồng tạo cùng lúc) */
async function nextNumber(profileId: string) {
  const year = new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric" });
  const last = await db.studioContract.findFirst({ where: { profileId, number: { startsWith: `${year}-` } }, orderBy: { number: "desc" }, select: { number: true } });
  const n = last ? Number(last.number.slice(5)) + 1 : 1;
  return `${year}-${String(n).padStart(3, "0")}`;
}

/** Thêm / sửa hợp đồng. Sửa nội dung hợp đồng đã ký thì chữ ký bị gỡ: khách phải ký lại bản mới */
export async function saveContract(_prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await saveContractIn(_prev, formData));
}

async function saveContractIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const profile = await myProfile();
  const raw = formToObject(formData);
  const parsed = contractSchema.safeParse(Object.fromEntries(Object.keys(contractSchema.shape).map((k) => [k, raw[k] ?? ""])));
  const errors: Record<string, string[]> = parsed.success ? {} : (z.flattenError(parsed.error).fieldErrors as Record<string, string[]>);
  const items = parseJson<ContractItem>(raw.items, itemSchema as z.ZodType<ContractItem>, CONTRACT_LIMITS.items, "Hạng mục");
  const payments = parseJson<z.infer<typeof paymentSchema>>(raw.payments, paymentSchema, CONTRACT_LIMITS.payments, "Đợt thanh toán");
  const discount = money("Giảm giá")(raw.discountVnd);
  if (items.error) errors.items = [items.error];
  else if (!items.data?.length) errors.items = ["Thêm ít nhất một hạng mục (hoặc chọn một gói)"];
  if (payments.error) errors.payments = [payments.error];
  else if (!payments.data?.length) errors.payments = ["Thêm ít nhất một đợt thanh toán"];
  if (discount.err) errors.discountVnd = [discount.err];
  if (!parsed.success || Object.keys(errors).length) return invalid(errors, raw);

  const total = totalOf(items.data!, discount.n ?? 0);
  if (total <= 0) return invalid({ items: ["Tổng tiền phải lớn hơn 0"] }, raw);
  if (total > CONTRACT_LIMITS.maxTotal) return invalid({ items: ["Tổng tiền quá lớn"] }, raw);
  const sum = payments.data!.reduce((s, p) => s + p.amountVnd, 0);
  if (sum !== total) return invalid(
      {
        payments: [
          both(
            `Tổng các đợt (${sum.toLocaleString("vi-VN")}đ) phải bằng tổng hợp đồng (${total.toLocaleString("vi-VN")}đ)`,
            `The installments (${sum.toLocaleString("vi-VN")}đ) must add up to the contract total (${total.toLocaleString("vi-VN")}đ)`,
          ),
        ],
      },
      raw,
    );

  const d = parsed.data!;
  const content = {
    title: d.title,
    clientName: d.clientName,
    clientPhone: d.clientPhone || null,
    clientEmail: d.clientEmail || null,
    clientAddress: d.clientAddress || null,
    workDateText: d.workDateText || null,
    location: d.location || null,
    items: items.data! as unknown as Prisma.InputJsonValue,
    discountVnd: discount.n ?? 0,
    totalVnd: total,
    terms: d.terms,
  };
  const plan = payments.data!.map((p, i) => ({ id: p.id, label: p.label, amountVnd: p.amountVnd, dueDate: p.dueDate ? dayStart(p.dueDate) : null, sortOrder: i }));

  const id = raw.id?.trim() || null;
  let contractId: string;
  let resign = false;
  if (id) {
    const existing = await db.studioContract.findFirst({
      where: { id, profileId: profile.id },
      select: { id: true, status: true, title: true, clientName: true, clientPhone: true, clientEmail: true, clientAddress: true, workDateText: true, location: true, items: true, discountVnd: true, totalVnd: true, terms: true, payments: { select: { id: true, label: true, amountVnd: true, dueDate: true } } },
    });
    if (!existing) return { message: "Không tìm thấy hợp đồng này." };
    if (existing.status === "CANCELLED") return { message: "Hợp đồng đã hủy. Mở lại trước khi sửa." };
    const key = (o: typeof content, ps: { label: string; amountVnd: number; dueDate: Date | null }[]) =>
      JSON.stringify([o.title, o.clientName, o.clientPhone, o.clientEmail, o.clientAddress, o.workDateText, o.location, o.items, o.discountVnd, o.totalVnd, o.terms, ps.map((p) => [p.label, p.amountVnd, p.dueDate?.getTime() ?? null])]);
    resign = existing.status === "SIGNED" && key(existing as unknown as typeof content, existing.payments) !== key(content, plan);
    const keepIds = new Set(existing.payments.map((p) => p.id));
    await db.$transaction([
      db.studioContract.update({
        where: { id: existing.id },
        data: { ...content, ...(resign && { status: "SENT", signedAt: null, signedName: null, signature: null, signedIp: null }) },
      }),
      db.studioPayment.deleteMany({ where: { contractId: existing.id, id: { notIn: plan.flatMap((p) => (p.id && keepIds.has(p.id) ? [p.id] : [])) } } }),
      ...plan.map((p) =>
        p.id && keepIds.has(p.id)
          ? db.studioPayment.update({ where: { id: p.id }, data: { label: p.label, amountVnd: p.amountVnd, dueDate: p.dueDate, sortOrder: p.sortOrder } })
          : db.studioPayment.create({ data: { contractId: existing.id, label: p.label, amountVnd: p.amountVnd, dueDate: p.dueDate, sortOrder: p.sortOrder } }),
      ),
    ]);
    contractId = existing.id;
  } else {
    const bookingId = raw.bookingId?.trim() || null;
    if (bookingId) {
      const b = await db.studioBooking.findFirst({ where: { id: bookingId, profileId: profile.id, isBlock: false }, select: { id: true, contract: { select: { id: true } } } });
      if (!b) return { message: "Không tìm thấy lịch hẹn này." };
      if (b.contract) redirect(`/dashboard/studio/contracts/${b.contract.id}`);
    }
    let created: { id: string } | null = null;
    for (let attempt = 0; attempt < 3 && !created; attempt++) {
      try {
        created = await db.studioContract.create({
          data: {
            ...content,
            profileId: profile.id,
            bookingId,
            token: randomBytes(18).toString("base64url"),
            number: await nextNumber(profile.id),
            payments: { create: plan.map(({ label, amountVnd, dueDate, sortOrder }) => ({ label, amountVnd, dueDate, sortOrder })) },
          },
          select: { id: true },
        });
      } catch (e) {
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") || attempt === 2) throw e;
      }
    }
    contractId = created!.id;
  }
  await syncBooking(contractId);
  await linkContractClient(contractId);
  redirect(`/dashboard/studio/contracts/${contractId}?da-luu=${resign ? "ky-lai" : "1"}`);
}

async function ownContract(id: string) {
  const profile = await myProfile();
  const c = await db.studioContract.findFirst({ where: { id, profileId: profile.id }, select: { id: true, status: true } });
  if (!c) throw new Error("Không tìm thấy hợp đồng");
  return c;
}

/** Thợ đã gửi link cho khách (bấm chép link / gửi Zalo): nháp → chờ ký */
export async function markContractSent(id: string) {
  const c = await ownContract(id);
  if (c.status === "DRAFT") await db.studioContract.update({ where: { id: c.id }, data: { status: "SENT", sentAt: new Date() } });
  refresh();
}

/** Bấm một lần: đợt này đã nhận / chưa nhận tiền */
export async function setPaymentPaid(paymentId: string, paid: boolean) {
  const profile = await myProfile();
  const p = await db.studioPayment.findFirst({ where: { id: paymentId, contract: { profileId: profile.id } }, select: { id: true, contractId: true } });
  if (!p) return;
  await db.studioPayment.update({ where: { id: p.id }, data: { paidAt: paid ? new Date() : null } });
  await syncBooking(p.contractId);
  refresh();
}

export async function setContractCancelled(id: string, cancelled: boolean) {
  const c = await ownContract(id);
  await db.studioContract.update({
    where: { id: c.id },
    data: cancelled ? { status: "CANCELLED", cancelledAt: new Date() } : { status: "SENT", cancelledAt: null },
  });
  refresh();
}

export async function deleteContract(id: string) {
  const c = await ownContract(id);
  await db.studioContract.delete({ where: { id: c.id } });
  redirect("/dashboard/studio/contracts");
}

/* ───────── Khách ký online ───────── */

const SIGNATURE_RE = /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/;

export async function signContract(token: string, _prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await signContractIn(token, _prev, formData));
}

async function signContractIn(token: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  const ip = await clientIp();
  if (!(await hitShared(`contract-sign:${ip}`, 10, 60 * 60_000))) return { message: "Bạn thử quá nhiều lần, vui lòng đợi một lúc." };
  const name = (raw.signedName ?? "").trim().replace(/\s+/g, " ");
  const errors: Record<string, string[]> = {};
  if (name.length < 2 || name.length > 100) errors.signedName = ["Nhập họ tên đầy đủ của bạn"];
  if (raw.agree !== "on") errors.agree = ["Bạn cần đồng ý với nội dung hợp đồng"];
  const sig = raw.signature ?? "";
  if (!SIGNATURE_RE.test(sig)) errors.signature = ["Ký tên vào khung bên trên"];
  else if (sig.length > CONTRACT_LIMITS.signatureBytes) errors.signature = ["Chữ ký quá lớn, bấm Ký lại và ký gọn hơn"];
  if (Object.keys(errors).length) return { errors, values: { signedName: name }, message: "Vui lòng kiểm tra lại." };

  // Chỉ ký khi chưa ký và chưa hủy (cập nhật có điều kiện: hai lần bấm cùng lúc không ghi đè nhau)
  const r = await db.studioContract.updateMany({
    where: { token, status: { in: ["DRAFT", "SENT"] } },
    data: { status: "SIGNED", signedName: name, signedAt: new Date(), signature: sig, signedIp: ip },
  });
  if (!r.count) return { message: "Hợp đồng này đã được ký hoặc đã hủy. Tải lại trang để xem." };
  const c = await db.studioContract.findUnique({ where: { token }, select: { id: true } });
  if (c) after(() => pushContractSigned(c.id));
  refresh();
  return { ok: true };
}
