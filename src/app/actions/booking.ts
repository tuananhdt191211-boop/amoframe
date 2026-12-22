"use server";

import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { pushBookingRequest } from "@/lib/push-events";
import { linkBookingClient } from "@/lib/studio-clients";
import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { clientIp, hit } from "@/lib/rate-limit";
import { addDays, BOOKING_LIMITS, parseMoney, bookingTag, dayKey, dayStart, dayState, formatDay, isDayKey, loadByDay, rangeLabel } from "@/lib/booking";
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

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const money = z.union([z.literal(""), z.coerce.number().int("Nhập số tiền, không có dấu chấm").min(0).max(BOOKING_LIMITS.maxPrice, "Số tiền quá lớn")]);
const text = (max: number) => z.string().trim().max(max, `Tối đa ${max} ký tự`);

const bookingSchema = z.object({
  isBlock: z.enum(["", "on"]).optional(),
  title: text(BOOKING_LIMITS.title),
  service: text(80),
  clientName: text(80),
  clientPhone: z.union([z.literal(""), z.string().trim().regex(/^[0-9 +().-]{8,20}$/, "Số điện thoại không hợp lệ")]),
  location: text(200),
  startDate: z.string().refine(isDayKey, "Chọn ngày bắt đầu"),
  endDate: z.union([z.literal(""), z.string().refine(isDayKey, "Ngày kết thúc không hợp lệ")]),
  allDay: z.enum(["", "on"]).optional(),
  startTime: z.union([z.literal(""), z.string().regex(TIME_RE, "Giờ không hợp lệ")]),
  endTime: z.union([z.literal(""), z.string().regex(TIME_RE, "Giờ không hợp lệ")]),
  priceVnd: money,
  depositVnd: money,
  depositPaid: z.enum(["", "on"]).optional(),
  note: text(BOOKING_LIMITS.text),
});

/** Ngày + giờ (giờ VN) → khoảng [start, end). Cả ngày: từ 00:00 ngày đầu tới 00:00 sau ngày cuối */
function toRange(d: { startDate: string; endDate: string; allDay: boolean; startTime: string; endTime: string }) {
  const endDate = d.endDate || d.startDate;
  if (d.allDay) return { startAt: dayStart(d.startDate), endAt: dayStart(addDays(endDate, 1)) };
  const startAt = new Date(`${d.startDate}T${d.startTime || "08:00"}:00+07:00`);
  const endAt = d.endTime ? new Date(`${endDate}T${d.endTime}:00+07:00`) : new Date(startAt.getTime() + 2 * 3600_000);
  return { startAt, endAt };
}

/** Lịch đang chiếm (đã xác nhận hoặc khoảng bận) đè lên khoảng này */
async function findConflicts(profileId: string, startAt: Date, endAt: Date, exceptId?: string) {
  return db.studioBooking.findMany({
    where: {
      profileId,
      ...(exceptId && { id: { not: exceptId } }),
      OR: [{ status: "CONFIRMED" }, { isBlock: true }],
      startAt: { lt: endAt },
      endAt: { gt: startAt },
    },
    select: { id: true, title: true, isBlock: true, startAt: true, endAt: true, allDay: true },
    orderBy: { startAt: "asc" },
    take: 3,
  });
}

function conflictMessage(list: Awaited<ReturnType<typeof findConflicts>>) {
  const items = list.map((c) => `${c.isBlock ? "Bận" : "“" + c.title + "”"} (${formatDay(dayKey(c.startAt))}, ${rangeLabel(c)})`).join("; ");
  const itemsEn = list.map((c) => `${c.isBlock ? "Busy" : "“" + c.title + "”"} (${formatDay(dayKey(c.startAt), "en")}, ${rangeLabel(c, "en")})`).join("; ");
  return both(
    `Trùng lịch với ${items}. Nếu bạn vẫn nhận được (có ê-kíp khác), tích “Vẫn lưu dù trùng lịch”.`,
    `This overlaps with ${itemsEn}. If you can still take it (another crew), tick “Save even if it overlaps”.`,
  );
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
  // Ô không hiện trên form (lịch một ngày không có "Đến ngày", Bận riêng không có ô khách / tiền) = rỗng
  const raw = { ...Object.fromEntries(Object.keys(bookingSchema.shape).map((k) => [k, ""])), ...formToObject(formData) };
  // Tiền gõ tắt: "8tr", "800k", "8.000.000"
  const price = parseMoney(raw.priceVnd);
  const deposit = parseMoney(raw.depositVnd);
  const moneyErrors: Record<string, string[]> = {};
  if (Number.isNaN(price)) moneyErrors.priceVnd = ["Không hiểu số tiền, gõ kiểu 8000000, 8tr hoặc 800k"];
  if (Number.isNaN(deposit)) moneyErrors.depositVnd = ["Không hiểu số tiền, gõ kiểu 2000000, 2tr hoặc 500k"];
  if (Object.keys(moneyErrors).length) return invalid(moneyErrors, raw);
  const parsed = bookingSchema.safeParse({ ...raw, priceVnd: price == null ? "" : String(price), depositVnd: deposit == null ? "" : String(deposit) });
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw);
  const d = parsed.data;
  const isBlock = d.isBlock === "on";
  const allDay = d.allDay === "on";

  const errors: Record<string, string[]> = {};
  if (!isBlock && !d.title && !d.clientName) errors.title = ["Nhập tên lịch hoặc tên khách"];
  if (!allDay && !d.startTime) errors.startTime = ["Chọn giờ bắt đầu (hoặc tích Cả ngày)"];
  if (!allDay && d.endDate && d.endDate !== d.startDate && !d.endTime) errors.endTime = ["Lịch qua nhiều ngày: chọn giờ kết thúc"];
  const { startAt, endAt } = toRange({ ...d, allDay });
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime()) || endAt <= startAt) errors.endTime = ["Giờ kết thúc phải sau giờ bắt đầu"];
  else if (endAt.getTime() - startAt.getTime() > 60 * 86_400_000) errors.endDate = ["Một lịch dài tối đa 60 ngày"];
  if (d.priceVnd !== "" && d.depositVnd !== "" && d.depositVnd > d.priceVnd) errors.depositVnd = ["Tiền cọc không lớn hơn giá"];
  if (Object.keys(errors).length) return invalid(errors, raw);

  const id = raw.id?.trim() || null;
  const existing = id ? await db.studioBooking.findFirst({ where: { id, profileId: profile.id }, select: { id: true, status: true, depositPaidAt: true } }) : null;
  if (id && !existing) return { message: "Không tìm thấy lịch này." };

  // Lịch mới của thợ là đã xác nhận; sửa thì giữ trạng thái (yêu cầu của khách vẫn chờ xác nhận)
  const status = existing?.status ?? "CONFIRMED";
  if ((isBlock || status === "CONFIRMED") && raw.force !== "on") {
    const conflicts = await findConflicts(profile.id, startAt, endAt, existing?.id);
    if (conflicts.length) return { ...invalid({}, raw), message: conflictMessage(conflicts), values: { ...raw, conflict: "1" } };
  }

  const data = {
    isBlock,
    title: d.title || (isBlock ? "Bận" : `Lịch với ${d.clientName}`),
    service: isBlock ? null : d.service || null,
    clientName: isBlock ? null : d.clientName || null,
    clientPhone: isBlock ? null : d.clientPhone || null,
    location: isBlock ? null : d.location || null,
    startAt,
    endAt,
    allDay,
    priceVnd: isBlock || d.priceVnd === "" ? null : d.priceVnd,
    depositVnd: isBlock || d.depositVnd === "" ? null : d.depositVnd,
    depositPaid: !isBlock && d.depositPaid === "on",
    // Ngày nhận cọc (Thu chi Studio tính vào tháng đó): giữ ngày cũ nếu đã nhận từ trước
    depositPaidAt: !isBlock && d.depositPaid === "on" ? (existing?.depositPaidAt ?? new Date()) : null,
    note: d.note || null,
  };
  if (existing) await db.studioBooking.update({ where: { id: existing.id }, data });
  const savedId = existing?.id ?? (await db.studioBooking.create({ data: { ...data, profileId: profile.id, status }, select: { id: true } })).id;
  // Gắn vào khách cùng số điện thoại (Quản lý khách hàng), chưa có thì tạo
  await linkBookingClient(savedId);
  invalidate(profile);
  // `da-luu` = id lịch vừa lưu: trang Lịch hiện nút "Thêm vào lịch điện thoại" cho đúng lịch đó
  redirect(`/dashboard/studio/calendar?thang=${dayKey(startAt).slice(0, 7)}&ngay=${dayKey(startAt)}&da-luu=${savedId}#chi-tiet`);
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
  const b = await db.studioBooking.findFirst({ where: { id, profileId: profile.id, isBlock: false }, select: { id: true, startAt: true, endAt: true } });
  if (!b) return { ok: false, message: "Không tìm thấy lịch này." };
  if (status === "CONFIRMED" && !opts.force) {
    const conflicts = await findConflicts(profile.id, b.startAt, b.endAt, b.id);
    if (conflicts.length) return { ok: false, conflict: true, message: conflictMessage(conflicts).replace(/ Nếu bạn.*$/, "") };
  }
  await db.studioBooking.update({
    where: { id: b.id },
    data: { status, cancelReason: status === "CANCELLED" ? String(opts.reason ?? "").trim().slice(0, 300) || null : null },
  });
  invalidate(profile);
  refresh();
  return { ok: true };
}

/** Bấm một lần: đánh dấu đã / chưa nhận cọc */
export async function setDepositPaid(id: string, paid: boolean) {
  const profile = await myCreatorProfile();
  await db.studioBooking.updateMany({ where: { id, profileId: profile.id, isBlock: false }, data: { depositPaid: paid, depositPaidAt: paid ? new Date() : null } });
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
