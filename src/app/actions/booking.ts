"use server";

import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { pushBookingRequest } from "@/lib/push-events";
import { linkBookingClient } from "@/lib/studio-clients";
import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { saveBookingFor, setBookingStatusFor, setDepositPaidFor, text, TIME_RE } from "@/lib/booking-save";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { clientIp, hit } from "@/lib/rate-limit";
import { addDays, BOOKING_LIMITS, bookingTag, dayKey, dayStart, dayState, formatDay, isDayKey, loadByDay } from "@/lib/booking";
import { isCreatorRole, studioProfileTag } from "@/lib/studio-tags";
import { formToObject, invalid, type FormState } from "@/lib/validation";
import { both, stateIn } from "@/lib/site-messages";
import { getSiteLang } from "@/lib/site-lang-server";

/**
 * Lịch làm việc của Studio. Server action là endpoint công khai nên mỗi hàm tự kiểm tra quyền:
 * thợ chỉ đụng tới lịch của Studio mình; khách chỉ gửi được yêu cầu (REQUEST) tới Studio đang nhận lịch.
 */

async function myCreatorProfile() {
  const user = await requireUser();
  const profile = await db.creatorProfile.findUnique({ where: { userId: user.id }, select: { id: true, role: true, username: true } });
  if (!profile || !isCreatorRole(profile.role)) redirect("/dashboard/studio");
  return profile;
}

function invalidate(profile: { id: string; username: string }) {
  updateTag(bookingTag(profile.id));
  updateTag(studioProfileTag(profile.username));
}

/** Thêm / sửa một lịch hoặc khoảng bận riêng */
export async function saveBooking(_prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await saveBookingIn(_prev, formData));
}

async function saveBookingIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const profile = await myCreatorProfile();
  const res = await saveBookingFor(profile, formToObject(formData));
  if ("error" in res) return res.error;
  invalidate(profile);
  // `da-luu` = id lịch vừa lưu: trang Lịch hiện nút "Thêm vào lịch điện thoại" cho đúng lịch đó
  const day = dayKey(res.startAt);
  redirect(`/dashboard/studio/calendar?thang=${day.slice(0, 7)}&ngay=${day}&da-luu=${res.savedId}#chi-tiet`);
}

/** Đổi trạng thái: xác nhận (kiểm tra trùng), xong, hủy (kèm lý do), mở lại */
export async function setBookingStatus(
  id: string,
  status: "CONFIRMED" | "DONE" | "CANCELLED",
  opts: { force?: boolean; reason?: string } = {},
): Promise<{ ok: boolean; message?: string; conflict?: boolean }> {
  return stateIn(await getSiteLang(), await setBookingStatusIn(id, status, opts));
}

async function setBookingStatusIn(
  id: string,
  status: "CONFIRMED" | "DONE" | "CANCELLED",
  opts: { force?: boolean; reason?: string } = {},
): Promise<{ ok: boolean; message?: string; conflict?: boolean }> {
  const profile = await myCreatorProfile();
  const res = await setBookingStatusFor(profile, id, status, opts);
  if (!res.ok) return res;
  invalidate(profile);
  refresh();
  return res;
}

/** Bấm một lần: đánh dấu đã / chưa nhận cọc */
export async function setDepositPaid(id: string, paid: boolean) {
  await setDepositPaidFor(await myCreatorProfile(), id, paid);
  refresh();
}

export async function deleteBooking(id: string) {
  const profile = await myCreatorProfile();
  await db.studioBooking.deleteMany({ where: { id, profileId: profile.id } });
  invalidate(profile);
  refresh();
}

/** Bật/tắt nhận đặt lịch qua trang Studio, sức chứa mỗi ngày, lưu ý cho khách */
export async function saveBookingSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await saveBookingSettingsIn(_prev, formData));
}

async function saveBookingSettingsIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const profile = await myCreatorProfile();
  const raw = formToObject(formData);
  const [min, max] = BOOKING_LIMITS.capacity;
  const parsed = z
    .object({
      bookingEnabled: z.enum(["", "on"]).optional(),
      dailyCapacity: z.coerce.number().int().min(min, `Ít nhất ${min}`).max(max, `Tối đa ${max}`),
      bookingNote: text(300),
    })
    .safeParse(raw);
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw);
  const d = parsed.data;
  await db.creatorProfile.update({
    where: { id: profile.id },
    data: { bookingEnabled: d.bookingEnabled === "on", dailyCapacity: d.dailyCapacity, bookingNote: d.bookingNote || null },
  });
  invalidate(profile);
  return { ok: true, message: d.bookingEnabled === "on" ? "Đã lưu. Khách đặt lịch được ở trang Studio của bạn." : "Đã lưu. Đang tắt nhận đặt lịch.", values: raw };
}

// ============ Khách gửi yêu cầu đặt lịch (trang Studio công khai, không cần đăng nhập) ============

const requestSchema = z.object({
  date: z.string().refine(isDayKey, "Chọn ngày trên lịch"),
  time: z.union([z.literal(""), z.string().regex(TIME_RE, "Giờ không hợp lệ")]),
  service: text(80),
  name: z.string().trim().min(2, "Nhập tên của bạn").max(80, "Tên tối đa 80 ký tự"),
  phone: z.string().trim().regex(/^[0-9 +().-]{8,20}$/, "Số điện thoại không hợp lệ"),
  location: text(200),
  note: text(BOOKING_LIMITS.text),
});

export async function requestBooking(username: string, _prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await requestBookingIn(username, _prev, formData));
}

async function requestBookingIn(username: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  // Bẫy bot: ô ẩn người thật không điền
  if (raw.website) return { ok: true, message: "Đã gửi yêu cầu." };
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw);
  const d = parsed.data;

  const profile = await db.creatorProfile.findFirst({
    where: { username: String(username), isPublic: true, bookingEnabled: true, user: { blockedAt: null } },
    select: { id: true, role: true, username: true, dailyCapacity: true },
  });
  if (!profile || !isCreatorRole(profile.role)) return { message: "Studio này hiện không nhận đặt lịch qua web." };

  const today = dayKey(new Date());
  if (d.date < today) return invalid({ date: ["Ngày này đã qua"] }, raw);
  if (d.date > addDays(today, BOOKING_LIMITS.aheadDays)) return invalid({ date: ["Ngày quá xa, hãy liên hệ trực tiếp"] }, raw);

  const ip = await clientIp();
  if (!hit(`booking-req:${ip}`, 5, 60 * 60_000)) return { ...invalid({}, raw), message: "Bạn gửi nhiều yêu cầu quá, thử lại sau ít phút." };
  const phone = d.phone.replace(/[^\d+]/g, "");
  const pending = await db.studioBooking.count({ where: { profileId: profile.id, status: "REQUEST", clientPhone: phone } });
  if (pending >= 3) return { ...invalid({}, raw), message: "Bạn đã có 3 yêu cầu đang chờ Studio trả lời. Hãy chờ phản hồi hoặc nhắn Zalo cho Studio." };

  // Ngày đã kín thì không nhận yêu cầu
  const dayRows = await db.studioBooking.findMany({
    where: { profileId: profile.id, OR: [{ status: "CONFIRMED" }, { isBlock: true }], startAt: { lt: dayStart(addDays(d.date, 1)) }, endAt: { gt: dayStart(d.date) } },
    select: { startAt: true, endAt: true, status: true, isBlock: true },
  });
  if (dayState(loadByDay(dayRows).get(d.date), profile.dailyCapacity) === "full") return invalid({ date: ["Ngày này đã kín lịch, hãy chọn ngày khác"] }, raw);

  const allDay = !d.time;
  const startAt = allDay ? dayStart(d.date) : new Date(`${d.date}T${d.time}:00+07:00`);
  const endAt = allDay ? dayStart(addDays(d.date, 1)) : new Date(startAt.getTime() + 2 * 3600_000);
  const created = await db.studioBooking.create({
    data: {
      profileId: profile.id,
      status: "REQUEST",
      fromGuest: true,
      title: `${d.service || "Đặt lịch"} · ${d.name}`.slice(0, BOOKING_LIMITS.title),
      service: d.service || null,
      clientName: d.name,
      clientPhone: phone,
      location: d.location || null,
      clientNote: d.note || null,
      startAt,
      endAt,
      allDay,
    },
    select: { id: true },
  });
  after(() => pushBookingRequest(created.id));
  after(() => linkBookingClient(created.id));
  return {
    ok: true,
    message: both(
      `Đã gửi yêu cầu cho ${formatDay(d.date)}. Studio sẽ gọi hoặc nhắn Zalo cho bạn để xác nhận.`,
      `Request sent for ${formatDay(d.date, "en")}. The Studio will call or message you on Zalo to confirm.`,
    ),
  };
}

/**
 * Link đăng ký lịch (Lịch iPhone / Google Lịch tự cập nhật): `on` tạo khóa nếu chưa có, `reset` đổi khóa
 * (link cũ ngừng chạy, phải đăng ký lại), `off` tắt hẳn. Trả về khóa hiện tại.
 */
export async function setCalendarFeed(mode: "on" | "reset" | "off"): Promise<{ token: string | null }> {
  const profile = await myCreatorProfile();
  const current = await db.creatorProfile.findUnique({ where: { id: profile.id }, select: { calendarToken: true } });
  if (mode === "on" && current?.calendarToken) return { token: current.calendarToken };
  const token = mode === "off" ? null : randomBytes(24).toString("base64url");
  await db.creatorProfile.update({ where: { id: profile.id }, data: { calendarToken: token } });
  return { token };
}
