"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { deleteContractFor, saveContractFor, saveContractSettingsFor, savePackageFor, setContractCancelledFor } from "@/lib/contract-save";
import { CONTRACT_LIMITS } from "@/lib/contracts";
import { setPaymentPaidFor } from "@/lib/contract-payments";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { pushContractSigned } from "@/lib/push-events";
import { clientIp, hitShared } from "@/lib/rate-limit";
import { isCreatorRole, studioProfileTag } from "@/lib/studio-tags";
import { formToObject, type FormState } from "@/lib/validation";
import { stateIn } from "@/lib/site-messages";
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

/* ───────── Gói dịch vụ ───────── */

export async function savePackage(_prev: FormState, formData: FormData): Promise<FormState> {
  const profile = await myProfile();
  const state = await savePackageFor(profile, formToObject(formData));
  if (state?.ok) {
    updateTag(studioProfileTag(profile.username));
    refresh();
  }
  return stateIn(await getSiteLang(), state);
}

export async function deletePackage(id: string) {
  const profile = await myProfile();
  await db.studioPackage.deleteMany({ where: { id, profileId: profile.id } });
  updateTag(studioProfileTag(profile.username));
  refresh();
}

/* ───────── Cài đặt: tài khoản nhận tiền, thông tin in trên hợp đồng, điều khoản mặc định ───────── */

export async function saveContractSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const state = await saveContractSettingsFor(await myProfile(), formToObject(formData));
  if (state?.ok) refresh();
  return stateIn(await getSiteLang(), state);
}

/* ───────── Hợp đồng ───────── */

/** Thêm / sửa hợp đồng. Sửa nội dung hợp đồng đã ký thì chữ ký bị gỡ: khách phải ký lại bản mới */
export async function saveContract(_prev: FormState, formData: FormData): Promise<FormState> {
  const r = await saveContractFor(await myProfile(), formToObject(formData));
  if ("state" in r) return stateIn(await getSiteLang(), r.state);
  redirect(`/dashboard/studio/contracts/${r.contractId}${r.existed ? "" : `?da-luu=${r.resign ? "ky-lai" : "1"}`}`);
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
  if (!(await setPaymentPaidFor(await myProfile(), paymentId, paid))) return;
  refresh();
}

export async function setContractCancelled(id: string, cancelled: boolean) {
  if (!(await setContractCancelledFor(await myProfile(), id, cancelled))) throw new Error("Không tìm thấy hợp đồng");
  refresh();
}

export async function deleteContract(id: string) {
  if (!(await deleteContractFor(await myProfile(), id))) throw new Error("Không tìm thấy hợp đồng");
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
