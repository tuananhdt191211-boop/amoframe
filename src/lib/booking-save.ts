import "server-only";
import { z } from "zod";
import { addDays, BOOKING_LIMITS, dayKey, dayStart, formatDay, isDayKey, parseMoney, rangeLabel } from "./booking";
import { db } from "./db";
import { both } from "./site-messages";
import { linkBookingClient } from "./studio-clients";
import { isEmail } from "./appointment-rules";
import { invalid, type FormState } from "./validation";

/**
 * Lưu và đổi trạng thái lịch của Studio, dùng chung cho server action của web (src/app/actions/booking.ts) và API của app
 * (src/app/api/app/bookings). Nơi gọi tự kiểm tra quyền và làm mới cache (updateTag / revalidateTag).
 */

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const money = z.union([z.literal(""), z.coerce.number().int("Nhập số tiền, không có dấu chấm").min(0).max(BOOKING_LIMITS.maxPrice, "Số tiền quá lớn")]);
export const text = (max: number) => z.string().trim().max(max, `Tối đa ${max} ký tự`);

const bookingSchema = z.object({
  isBlock: z.enum(["", "on"]).optional(),
  title: text(BOOKING_LIMITS.title),
  service: text(80),
  clientName: text(80),
  clientPhone: z.union([z.literal(""), z.string().trim().regex(/^[0-9 +().-]{8,20}$/, "Số điện thoại không hợp lệ")]),
  clientEmail: z.union([z.literal(""), z.string().trim().max(120).refine(isEmail, "Email không hợp lệ")]),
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

/** Thêm / sửa một lịch của Studio `profile` (đã kiểm tra quyền). Trả lỗi dạng FormState, hoặc id lịch vừa lưu */
export async function saveBookingFor(profile: { id: string }, input: Record<string, string>): Promise<{ error: FormState } | { savedId: string; startAt: Date }> {
  // Ô không hiện trên form (lịch một ngày không có "Đến ngày", Bận riêng không có ô khách / tiền) = rỗng
  const raw = { ...Object.fromEntries(Object.keys(bookingSchema.shape).map((k) => [k, ""])), ...input };
  // Tiền gõ tắt: "8tr", "800k", "8.000.000"
  const price = parseMoney(raw.priceVnd);
  const deposit = parseMoney(raw.depositVnd);
  const moneyErrors: Record<string, string[]> = {};
  if (Number.isNaN(price)) moneyErrors.priceVnd = ["Không hiểu số tiền, gõ kiểu 8000000, 8tr hoặc 800k"];
  if (Number.isNaN(deposit)) moneyErrors.depositVnd = ["Không hiểu số tiền, gõ kiểu 2000000, 2tr hoặc 500k"];
  if (Object.keys(moneyErrors).length) return { error: invalid(moneyErrors, raw) };
  const parsed = bookingSchema.safeParse({ ...raw, priceVnd: price == null ? "" : String(price), depositVnd: deposit == null ? "" : String(deposit) });
  if (!parsed.success) return { error: invalid(z.flattenError(parsed.error).fieldErrors, raw) };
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
  if (Object.keys(errors).length) return { error: invalid(errors, raw) };

  const id = raw.id?.trim() || null;
  const existing = id ? await db.studioBooking.findFirst({ where: { id, profileId: profile.id }, select: { id: true, status: true, depositPaidAt: true } }) : null;
  if (id && !existing) return { error: { message: "Không tìm thấy lịch này." } };

  // Lịch mới của thợ là đã xác nhận; sửa thì giữ trạng thái (yêu cầu của khách vẫn chờ xác nhận)
  const status = existing?.status ?? "CONFIRMED";
  if ((isBlock || status === "CONFIRMED") && raw.force !== "on") {
    const conflicts = await findConflicts(profile.id, startAt, endAt, existing?.id);
    if (conflicts.length) return { error: { ...invalid({}, raw), message: conflictMessage(conflicts), values: { ...raw, conflict: "1" } } };
  }

  const data = {
    isBlock,
    title: d.title || (isBlock ? "Bận" : `Lịch với ${d.clientName}`),
    service: isBlock ? null : d.service || null,
    clientName: isBlock ? null : d.clientName || null,
    clientPhone: isBlock ? null : d.clientPhone || null,
    // Chỉ form web có ô email: app không gửi thì giữ email cũ
    clientEmail: isBlock ? null : "clientEmail" in input ? d.clientEmail.toLowerCase() || null : undefined,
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
  return { savedId, startAt };
}

/** Đổi trạng thái một lịch của Studio `profile`: xác nhận thì kiểm tra trùng trước */
export async function setBookingStatusFor(
  profile: { id: string },
  id: string,
  status: "CONFIRMED" | "DONE" | "CANCELLED",
  opts: { force?: boolean; reason?: string } = {},
): Promise<{ ok: boolean; message?: string; conflict?: boolean }> {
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
  return { ok: true };
}

/** Đánh dấu đã / chưa nhận cọc */
export async function setDepositPaidFor(profile: { id: string }, id: string, paid: boolean) {
  await db.studioBooking.updateMany({ where: { id, profileId: profile.id, isBlock: false }, data: { depositPaid: paid, depositPaidAt: paid ? new Date() : null } });
}
