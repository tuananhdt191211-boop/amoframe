"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { dayKey, isDayKey, parseMoney } from "@/lib/booking";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { both, stateIn } from "@/lib/site-messages";
import { getSiteLang } from "@/lib/site-lang-server";
import { LEDGER_LIMITS, bookingDue, isCategory, isClientSource, isLedgerKind, phoneKey } from "@/lib/studio-finance-rules";
import { isCreatorRole } from "@/lib/studio-tags";
import { formToObject, invalid, type FormState } from "@/lib/validation";

/**
 * Quản lý khách hàng + Thu chi & công nợ của Studio. Server action là endpoint công khai nên mỗi hàm
 * tự kiểm tra: thợ chỉ đụng tới khách, album, lịch, khoản tiền của Studio mình.
 */

async function myProfile() {
  const user = await requireUser();
  const profile = await db.creatorProfile.findUnique({ where: { userId: user.id }, select: { id: true, role: true } });
  if (!profile || !isCreatorRole(profile.role)) redirect("/dashboard/studio");
  return profile;
}

const line = (v: unknown, max: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);
const text = (v: unknown, max: number) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);

/* ───────── Khách hàng ───────── */

export async function saveClient(_prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await saveClientIn(formData));
}

async function saveClientIn(formData: FormData): Promise<FormState> {
  const profile = await myProfile();
  const raw = formToObject(formData);
  const name = line(raw.name, 120);
  const phone = line(raw.phone, 30);
  const email = line(raw.email, 160);
  const errors: Record<string, string[]> = {};
  if (name.length < 2) errors.name = ["Nhập tên khách"];
  if (phone && !/^[0-9 +().-]{8,20}$/.test(phone)) errors.phone = ["Số điện thoại không hợp lệ"];
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = ["Email không hợp lệ"];
  if (Object.keys(errors).length) return invalid(errors, raw);
  const data = {
    name,
    phone: phone || null,
    phoneKey: phoneKey(phone),
    email: email || null,
    address: line(raw.address, 300) || null,
    source: isClientSource(raw.source) ? raw.source : null,
    note: text(raw.note, 3000) || null,
  };
  const id = raw.id?.trim();
  // Một số điện thoại là một khách: trùng số thì báo để thợ gộp thay vì tạo hai hồ sơ
  if (data.phoneKey) {
    const same = await db.studioClient.findFirst({ where: { profileId: profile.id, phoneKey: data.phoneKey, ...(id && { id: { not: id } }) }, select: { name: true } });
    if (same) return invalid({ phone: [both(`Số này đã có ở khách “${same.name}”. Mở hồ sơ đó hoặc gộp hai khách.`, `This number already belongs to “${same.name}”. Open that record or merge the two.`)] }, raw);
  }
  if (id) {
    const r = await db.studioClient.updateMany({ where: { id, profileId: profile.id }, data });
    if (!r.count) return { message: "Không tìm thấy khách này" };
    refresh();
    return { ok: true, message: "Đã lưu" };
  }
  const created = await db.studioClient.create({ data: { ...data, profileId: profile.id }, select: { id: true } });
  redirect(`/dashboard/studio/clients/${created.id}`);
}

/**
 * Xóa khách chưa có lịch / hợp đồng (album, đánh giá, khoản tiền vẫn giữ, chỉ bỏ gắn khách).
 * Khách đã có lịch / hợp đồng thì không xóa: trang Khách hàng sẽ gom lại từ chính các lịch đó; trùng người thì gộp.
 */
export async function deleteClient(id: string) {
  const profile = await myProfile();
  await db.studioClient.deleteMany({ where: { id, profileId: profile.id, bookings: { none: {} }, contracts: { none: {} } } });
  redirect("/dashboard/studio/clients");
}

/** Gộp khách trùng: mọi thứ của `id` chuyển sang `intoId`, thông tin còn thiếu được bổ sung, rồi xóa `id` */
export async function mergeClient(id: string, formData: FormData) {
  const profile = await myProfile();
  const intoId = String(formData.get("intoId") ?? "");
  if (!intoId || intoId === id) return;
  const [from, into] = await Promise.all([
    db.studioClient.findFirst({ where: { id, profileId: profile.id } }),
    db.studioClient.findFirst({ where: { id: intoId, profileId: profile.id } }),
  ]);
  if (!from || !into) return;
  const move = { where: { clientId: from.id }, data: { clientId: into.id } };
  await db.$transaction([
    db.studioBooking.updateMany(move),
    db.studioContract.updateMany(move),
    db.studioAlbum.updateMany(move),
    db.studioReview.updateMany(move),
    db.studioLedger.updateMany(move),
    // Xóa trước rồi mới chép số sang: số điện thoại là duy nhất trong Studio
    db.studioClient.delete({ where: { id: from.id } }),
    db.studioClient.update({
      where: { id: into.id },
      data: {
        phone: into.phone ?? from.phone,
        phoneKey: into.phoneKey ?? from.phoneKey,
        email: into.email ?? from.email,
        address: into.address ?? from.address,
        source: into.source ?? from.source,
        note: [into.note, from.note].filter(Boolean).join("\n\n").slice(0, 3000) || null,
      },
    }),
  ]);
  redirect(`/dashboard/studio/clients/${into.id}`);
}

/** Gắn / bỏ gắn album đã giao cho khách */
export async function setAlbumClient(clientId: string, formData: FormData) {
  const profile = await myProfile();
  const albumId = String(formData.get("albumId") ?? "");
  const detach = formData.get("detach") === "1";
  const client = await db.studioClient.findFirst({ where: { id: clientId, profileId: profile.id }, select: { id: true } });
  if (!client || !albumId) return;
  await db.studioAlbum.updateMany({
    where: { id: albumId, profileId: profile.id, ...(detach && { clientId: client.id }) },
    data: { clientId: detach ? null : client.id },
  });
  refresh();
}

/* ───────── Thu chi ───────── */

export async function saveLedger(_prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await saveLedgerIn(formData));
}

async function saveLedgerIn(formData: FormData): Promise<FormState> {
  const profile = await myProfile();
  const raw = formToObject(formData);
  const errors: Record<string, string[]> = {};
  const kind = isLedgerKind(raw.kind) ? raw.kind : null;
  if (!kind) errors.kind = ["Chọn thu hoặc chi"];
  const amount = parseMoney(raw.amountVnd);
  if (amount == null || Number.isNaN(amount) || amount <= 0) errors.amountVnd = ["Nhập số tiền, gõ kiểu 500000, 500k hoặc 2tr"];
  else if (amount > LEDGER_LIMITS.maxAmount) errors.amountVnd = ["Số tiền quá lớn"];
  if (kind && !isCategory(kind, raw.category)) errors.category = ["Chọn hạng mục"];
  if (!isDayKey(raw.day)) errors.day = ["Chọn ngày"];
  if (Object.keys(errors).length) return invalid(errors, raw);

  const clientId = raw.clientId?.trim() || null;
  if (clientId && !(await db.studioClient.count({ where: { id: clientId, profileId: profile.id } }))) return invalid({ clientId: ["Không tìm thấy khách"] }, raw);
  await db.studioLedger.create({
    data: { profileId: profile.id, kind: kind!, amountVnd: amount!, category: raw.category, day: raw.day, note: text(raw.note, LEDGER_LIMITS.note) || null, clientId },
  });
  refresh();
  return { ok: true, message: kind === "in" ? "Đã ghi khoản thu" : "Đã ghi khoản chi" };
}

export async function deleteLedger(id: string) {
  const profile = await myProfile();
  await db.studioLedger.deleteMany({ where: { id, profileId: profile.id } });
  refresh();
}

/** Lịch chưa có hợp đồng: bấm "Đã thu đủ" ghi một khoản thu bằng đúng phần còn nợ (hôm nay, gắn lịch + khách) */
export async function collectBooking(bookingId: string): Promise<{ ok: boolean; message?: string }> {
  const lang = await getSiteLang();
  const profile = await myProfile();
  const b = await db.studioBooking.findFirst({
    where: { id: bookingId, profileId: profile.id, isBlock: false },
    select: { id: true, title: true, status: true, priceVnd: true, depositVnd: true, depositPaid: true, clientId: true, contract: { select: { id: true } }, ledger: { where: { kind: "in" }, select: { amountVnd: true } } },
  });
  if (!b) return stateIn(lang, { ok: false, message: "Không tìm thấy lịch này." });
  const due = bookingDue({ ...b, hasContract: !!b.contract }, b.ledger.reduce((s, l) => s + l.amountVnd, 0));
  if (!due) return stateIn(lang, { ok: false, message: "Lịch này không còn nợ" });
  await db.studioLedger.create({
    data: { profileId: profile.id, kind: "in", amountVnd: due, category: "show", day: dayKey(new Date()), note: `Thu đủ · ${b.title}`.slice(0, LEDGER_LIMITS.note), clientId: b.clientId, bookingId: b.id },
  });
  refresh();
  return stateIn(lang, { ok: true, message: both(`Đã ghi thu ${due.toLocaleString("vi-VN")}đ`, `Recorded ${due.toLocaleString("vi-VN")}đ received`) });
}
