"use server";

import { HOME_MUSIC_KEY } from "@/lib/home-playlist";
import { resolveHomeTracks } from "@/lib/home-music";
import { resolve4 } from "node:dns/promises";
import { isIP } from "node:net";
import { isHostname } from "@/lib/custom-domain";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { refresh, updateTag } from "next/cache";
import type { Plan, Role } from "@/generated/prisma/enums";
import { MAX_AI_FALLBACKS, aiTest, validAiBaseUrl } from "@/lib/ai";
import { logAdminAction, requirePermission } from "@/lib/dal";
import { type AdminPermission, hasPermission, isAdminPermission } from "@/lib/permissions";
import { db } from "@/lib/db";
import { upgradeAdminWeddings } from "@/lib/grant-plan";
import { JamendoError, searchJamendoTracks } from "@/lib/jamendo";
import { EmailError, emailLayout, isEmailFrom, sendEmail } from "@/lib/email";
import { SITE_NAME } from "@/lib/site";
import { MOMENTS_TAG } from "@/lib/moments";
import { letterTrackTag } from "@/lib/letter-cards";
import { DEFAULT_LETTER_PRICE, letterPriceError } from "@/lib/letter-price";
import { slugsUsingTrack } from "@/lib/music";
import { bookSlugsUsingTrack, bookTag } from "@/lib/photobooks";
import { recordPayment } from "@/lib/payments";
import { getSettings, saveSettings } from "@/lib/settings";
import { isBankBin } from "@/lib/vietqr";
import { PLAN_PRICES_TAG, currentPlanPrices, currentLetterPrice, currentStudioPrices } from "@/lib/plan-prices";
import { DEFAULT_STUDIO_PRICES, studioPriceErrors } from "@/lib/studio-plans";
import { DEFAULT_PLAN_PRICES, PLANS, formatVnd, planPriceErrors, upgradePrice } from "@/lib/plans";
import { weddingTag } from "@/lib/public-data";
import { deleteFile } from "@/lib/storage";
import { formToObject, invalid, trackSchema, type FormState } from "@/lib/validation";
import { VENDOR_TAG } from "@/lib/vendors";

/*
 * Thao tác của admin. Mỗi hàm tự gọi requirePermission(<quyền>): server action là endpoint công khai,
 * không được dựa vào việc trang /admin đã kiểm tra quyền. Thao tác thay đổi dữ liệu ghi nhật ký (logAdminAction).
 */

/** Khóa / mở khóa tài khoản thường (không khóa được admin, kể cả chính mình). */
export async function setUserBlocked(userId: string, blocked: boolean) {
  const actor = await requirePermission("user:manage");
  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!user || user.role === "ADMIN") return;
  // Chỉ Admin khóa được nhân viên
  if (user.role === "STAFF" && actor.role !== "ADMIN") return;
  await db.user.update({ where: { id: userId }, data: { blockedAt: blocked ? new Date() : null } });
  await logAdminAction({ actorId: actor.id, action: blocked ? "USER_BLOCK" : "USER_UNBLOCK", targetType: "USER", targetId: userId });
  // Ảnh công khai của người bị khóa cũng không hiện nữa (lọc trong lib/moments)
  updateTag(MOMENTS_TAG);
  // Trang Dịch vụ cưới của người bị khóa cũng ẩn (lọc trong lib/vendors-public)
  updateTag(VENDOR_TAG);
  refresh();
}

/**
 * Đổi gói của một đám cưới. Nâng gói thủ công (VD khách đã chuyển khoản ngoài hệ thống) thì ghi một
 * Order đã thanh toán (phần chênh lệch giá) để thống kê doanh thu khớp.
 */
export async function setWeddingPlan(weddingId: string, plan: Plan, rawNote = "") {
  const admin = await requirePermission("order:confirm");
  const wedding = await db.wedding.findUnique({ where: { id: weddingId }, select: { slug: true, ownerId: true, plan: true } });
  if (!wedding || wedding.plan === plan) return;
  const note = String(rawNote).trim().slice(0, 200);

  const prices = await currentPlanPrices();
  await db.$transaction(async (tx) => {
    await tx.wedding.update({ where: { id: weddingId }, data: { plan } });
    if (PLANS[plan].rank > PLANS[wedding.plan].rank) {
      await tx.order.create({
        data: {
          code: `AD${randomBytes(4).toString("hex").toUpperCase()}`,
          userId: wedding.ownerId,
          weddingId,
          plan,
          amount: upgradePrice(prices, wedding.plan, plan),
          status: "PAID",
          paidAt: new Date(),
          note: `Nâng cấp thủ công bởi ${admin.email}${note ? `: ${note}` : ""}`,
        },
      });
    }
  });
  await logAdminAction({ actorId: admin.id, action: "WEDDING_PLAN", targetType: "WEDDING", targetId: weddingId, note: note || null, metadata: { from: wedding.plan, to: plan } });
  updateTag(weddingTag(wedding.slug));
  refresh();
}

/**
 * Admin xác nhận đã nhận tiền cho một đơn (đối chiếu sao kê, VD webhook chưa cấu hình hoặc khách ghi sai nội dung).
 * Đơn chuyển PAID và thiệp được nâng gói, dù số tiền ghi nhận tự động còn thiếu.
 */
export async function confirmOrder(orderId: string, rawNote = "") {
  const admin = await requirePermission("order:confirm");
  const order = await db.order.findUnique({ where: { id: orderId }, select: { amount: true, paidAmount: true } });
  if (!order) return;
  const note = String(rawNote).trim().slice(0, 200);
  const { slug } = await recordPayment(orderId, {
    amount: Math.max(0, order.amount - (order.paidAmount ?? 0)),
    force: true,
    note: `Xác nhận tay bởi ${admin.email}${note ? `: ${note}` : ""}`,
  });
  await logAdminAction({ actorId: admin.id, action: "ORDER_CONFIRM", targetType: "ORDER", targetId: orderId, note: note || null });
  if (slug) updateTag(weddingTag(slug));
  refresh();
}

/** Hủy một đơn đang chờ (khách bỏ ngang, tạo nhầm). Đơn đã thanh toán không hủy được. */
export async function cancelOrder(orderId: string) {
  const actor = await requirePermission("order:confirm");
  const { count } = await db.order.updateMany({ where: { id: orderId, status: "PENDING" }, data: { status: "CANCELLED" } });
  if (count) await logAdminAction({ actorId: actor.id, action: "ORDER_CANCEL", targetType: "ORDER", targetId: orderId });
  refresh();
}

/** Ẩn thiệp vi phạm (trang công khai trả 404) hoặc hiện lại. */
export async function setWeddingHidden(weddingId: string, hidden: boolean) {
  const actor = await requirePermission("wedding:hide");
  const wedding = await db.wedding.update({
    where: { id: weddingId },
    data: { hiddenAt: hidden ? new Date() : null },
    select: { slug: true },
  });
  await logAdminAction({ actorId: actor.id, action: hidden ? "WEDDING_HIDE" : "WEDDING_UNHIDE", targetType: "WEDDING", targetId: weddingId });
  updateTag(weddingTag(wedding.slug));
  updateTag(MOMENTS_TAG);
  refresh();
}

/** Duyệt hoặc từ chối ảnh xin công khai. */
export async function moderatePhoto(photoId: string, approve: boolean) {
  const actor = await requirePermission("media:moderate");
  await db.photo.update({
    where: { id: photoId },
    data: approve ? { shareStatus: "APPROVED", sharedAt: new Date() } : { shareStatus: "REJECTED" },
  });
  if (!approve) await db.photoReport.updateMany({ where: { photoId, resolvedAt: null }, data: { resolvedAt: new Date() } });
  await logAdminAction({ actorId: actor.id, action: approve ? "PHOTO_APPROVE" : "PHOTO_REJECT", targetType: "PHOTO", targetId: photoId });
  updateTag(MOMENTS_TAG);
  refresh();
}

/* ---------------- Kho nhạc chung ---------------- */

async function libraryTrack(trackId: string) {
  return db.track.findFirst({ where: { id: trackId, weddingId: null, ownerId: null } });
}

/** Sửa tên bài / ca sĩ / nhóm của bài trong kho */
export async function updateLibraryTrack(trackId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("music:manage");
  const raw = formToObject(formData);
  const parsed = trackSchema.safeParse(raw);
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw);
  if (!(await libraryTrack(trackId))) return { message: "Không tìm thấy bài" };
  await db.track.update({ where: { id: trackId }, data: parsed.data });
  for (const slug of await slugsUsingTrack(trackId)) updateTag(weddingTag(slug));
  for (const slug of await bookSlugsUsingTrack(trackId)) updateTag(bookTag(slug));
  updateTag(letterTrackTag(trackId));
  updateTag(HOME_MUSIC_KEY);
  refresh();
  return { ok: true, message: "Đã lưu", values: raw };
}

/** Xóa bài khỏi kho: bài cũng biến mất khỏi danh sách phát của mọi thiệp đang dùng */
export async function deleteLibraryTrack(trackId: string) {
  const actor = await requirePermission("music:manage");
  const track = await libraryTrack(trackId);
  if (!track) return;
  const [slugs, books] = await Promise.all([slugsUsingTrack(trackId), bookSlugsUsingTrack(trackId)]);
  await db.track.delete({ where: { id: trackId } });
  await logAdminAction({ actorId: actor.id, action: "TRACK_DELETE", targetType: "TRACK", targetId: trackId, note: track.title });
  // Bài Jamendo không có file trên kho lưu trữ
  if (track.storageKey) await deleteFile(track.storageKey);
  for (const slug of slugs) updateTag(weddingTag(slug));
  for (const slug of books) updateTag(bookTag(slug));
  updateTag(letterTrackTag(trackId));
  updateTag(HOME_MUSIC_KEY);
  refresh();
}

/** Xử lý báo cáo: gỡ ảnh (từ chối) hoặc bỏ qua báo cáo. Đóng mọi báo cáo của ảnh đó. */
export async function resolveReports(photoId: string, removePhoto: boolean) {
  const actor = await requirePermission("media:moderate");
  if (removePhoto) await db.photo.update({ where: { id: photoId }, data: { shareStatus: "REJECTED" } });
  await db.photoReport.updateMany({ where: { photoId, resolvedAt: null }, data: { resolvedAt: new Date() } });
  await logAdminAction({ actorId: actor.id, action: removePhoto ? "PHOTO_REPORT_REMOVE" : "PHOTO_REPORT_DISMISS", targetType: "PHOTO", targetId: photoId });
  updateTag(MOMENTS_TAG);
  refresh();
}

/** Quyền sửa cài đặt; trả về người thao tác. Nhật ký chỉ ghi tên khóa, không ghi giá trị bí mật */
async function requireSettings() {
  return requirePermission("settings:manage");
}

async function logSettings(actorId: string, keys: string[]) {
  await logAdminAction({ actorId, action: "SETTINGS_UPDATE", targetType: "SETTINGS", targetId: "settings", metadata: { keys } });
}

/** Bỏ dấu tiếng Việt, viết hoa: tên chủ tài khoản như ngân hàng in trên thẻ */
function bankHolderName(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "D")
    .toUpperCase()
    .replace(/[^A-Z ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const settingsSchema = z.object({
  PAYMENT_BANK_BIN: z.string().refine((v) => !v || isBankBin(v), "Chọn ngân hàng trong danh sách"),
  PAYMENT_ACCOUNT_NO: z.string().regex(/^(\d{4,20})?$/, "Số tài khoản chỉ gồm 4–20 chữ số"),
  PAYMENT_ACCOUNT_NAME: z.string().max(60, "Tên quá dài"),
  SUPPORT_ZALO: z.string().regex(/^(0\d{8,10})?$/, "Số Zalo dạng 09xxxxxxxx"),
  SEPAY_API_KEY: z.string().regex(/^([A-Za-z0-9_-]{16,128})?$/, "Khóa gồm 16–128 chữ, số, - hoặc _"),
});

const loginSettingsSchema = z.object({
  GOOGLE_CLIENT_ID: z.string().regex(/^([\w.-]+\.apps\.googleusercontent\.com)?$/, "Client ID dạng ….apps.googleusercontent.com"),
  GOOGLE_CLIENT_SECRET: z.string().regex(/^([\w-]{10,100})?$/, "Client secret không hợp lệ"),
  FACEBOOK_APP_ID: z.string().regex(/^(\d{5,25})?$/, "App ID chỉ gồm chữ số"),
  FACEBOOK_APP_SECRET: z.string().regex(/^([a-f0-9]{32})?$/i, "App secret gồm 32 ký tự 0-9, a-f"),
  SUPPORT_EMAIL: z.union([z.literal(""), z.email("Email không hợp lệ")]),
  BUSINESS_NAME: z.string().max(120, "Tên quá dài"),
  BUSINESS_ADDRESS: z.string().max(200, "Địa chỉ quá dài"),
  BUSINESS_TAX_ID: z.string().regex(/^(\d{10}(-\d{3})?|\d{12})?$/, "Mã số thuế gồm 10 hoặc 13 số (10-3), hoặc số CCCD 12 số"),
});

/** Admin lưu khóa đăng nhập bằng Google / Facebook (src/lib/oauth.ts). Mỗi nhà cung cấp: đủ cả hai ô hoặc để trống cả hai (tắt). */
export async function updateLoginSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireSettings();
  const raw = formToObject(formData);
  const clean = {
    GOOGLE_CLIENT_ID: (raw.GOOGLE_CLIENT_ID ?? "").trim(),
    GOOGLE_CLIENT_SECRET: (raw.GOOGLE_CLIENT_SECRET ?? "").trim(),
    FACEBOOK_APP_ID: (raw.FACEBOOK_APP_ID ?? "").trim(),
    FACEBOOK_APP_SECRET: (raw.FACEBOOK_APP_SECRET ?? "").trim(),
    SUPPORT_EMAIL: (raw.SUPPORT_EMAIL ?? "").trim().toLowerCase(),
    BUSINESS_NAME: (raw.BUSINESS_NAME ?? "").replace(/\s+/g, " ").trim(),
    BUSINESS_ADDRESS: (raw.BUSINESS_ADDRESS ?? "").replace(/\s+/g, " ").trim(),
    BUSINESS_TAX_ID: (raw.BUSINESS_TAX_ID ?? "").replace(/\s+/g, ""),
  };
  const parsed = loginSettingsSchema.safeParse(clean);
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw);
  const d = parsed.data;
  const errors: Record<string, string[]> = {};
  if (!!d.GOOGLE_CLIENT_ID !== !!d.GOOGLE_CLIENT_SECRET) errors[d.GOOGLE_CLIENT_ID ? "GOOGLE_CLIENT_SECRET" : "GOOGLE_CLIENT_ID"] = ["Nhập đủ cả hai ô Google"];
  if (!!d.FACEBOOK_APP_ID !== !!d.FACEBOOK_APP_SECRET) errors[d.FACEBOOK_APP_ID ? "FACEBOOK_APP_SECRET" : "FACEBOOK_APP_ID"] = ["Nhập đủ cả hai ô Facebook"];
  if (Object.keys(errors).length) return invalid(errors, raw);
  await saveSettings(d);
  await logSettings(actor.id, Object.keys(d));
  refresh();
  const on = [d.GOOGLE_CLIENT_ID && "Google", d.FACEBOOK_APP_ID && "Facebook"].filter(Boolean).join(" và ");
  return { ok: true, message: on ? `Đã lưu. Khách đăng nhập được bằng ${on}.` : "Đã lưu. Đăng nhập bằng Google/Facebook đang tắt.", values: d };
}

/** Admin lưu cài đặt thanh toán (tài khoản nhận tiền, khóa SePay, Zalo hỗ trợ). Có hiệu lực ngay, không cần khởi động lại. */
export async function updatePaymentSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireSettings();
  const raw = formToObject(formData);
  const clean = {
    PAYMENT_BANK_BIN: (raw.PAYMENT_BANK_BIN ?? "").trim(),
    PAYMENT_ACCOUNT_NO: (raw.PAYMENT_ACCOUNT_NO ?? "").replace(/[\s.-]/g, ""),
    PAYMENT_ACCOUNT_NAME: bankHolderName(raw.PAYMENT_ACCOUNT_NAME ?? ""),
    SUPPORT_ZALO: (raw.SUPPORT_ZALO ?? "").replace(/[\s.+-]/g, "").replace(/^84/, "0"),
    SEPAY_API_KEY: (raw.SEPAY_API_KEY ?? "").trim(),
  };
  const parsed = settingsSchema.safeParse(clean);
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw);
  const d = parsed.data;
  // Tài khoản nhận tiền: hoặc đủ cả ba ô, hoặc để trống cả ba (tạm dừng nhận thanh toán)
  const filled = [d.PAYMENT_BANK_BIN, d.PAYMENT_ACCOUNT_NO, d.PAYMENT_ACCOUNT_NAME].filter(Boolean).length;
  if (filled > 0 && filled < 3) {
    return invalid(
      {
        ...(!d.PAYMENT_BANK_BIN && { PAYMENT_BANK_BIN: ["Chọn ngân hàng"] }),
        ...(!d.PAYMENT_ACCOUNT_NO && { PAYMENT_ACCOUNT_NO: ["Nhập số tài khoản"] }),
        ...(!d.PAYMENT_ACCOUNT_NAME && { PAYMENT_ACCOUNT_NAME: ["Nhập tên chủ tài khoản"] }),
      },
      raw,
    );
  }
  await saveSettings(d);
  await logSettings(actor.id, Object.keys(d));
  refresh();
  return { ok: true, message: "Đã lưu. Khách thanh toán được ngay với thông tin này.", values: d };
}

/** "99.000đ", "99,000" hay "99000" đều đọc được; ô trống = giá gốc; có chữ khác thì báo lỗi chứ không đoán */
const priceReader = (raw: Record<string, string>) => (key: string, fallback: number) => {
  const s = (raw[key] ?? "").replace(/[\s.,đ₫]/gi, "");
  return s === "" ? fallback : /^\d+$/.test(s) ? Number(s) : NaN;
};

/**
 * Admin đổi giá gói Premium / VIP. Đơn đã tạo giữ số tiền cũ; đơn tạo sau đó theo giá mới.
 * Ô để trống = quay về giá gốc.
 */
export async function updatePlanPrices(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireSettings();
  const raw = formToObject(formData);
  const read = priceReader(raw);
  const next = { PREMIUM: read("PRICE_PREMIUM", DEFAULT_PLAN_PRICES.PREMIUM), VIP: read("PRICE_VIP", DEFAULT_PLAN_PRICES.VIP) };
  const errors = planPriceErrors(next);
  if (Object.keys(errors).length) {
    return invalid({ ...(errors.PREMIUM && { PRICE_PREMIUM: [errors.PREMIUM] }), ...(errors.VIP && { PRICE_VIP: [errors.VIP] }) }, raw);
  }
  const old = await currentPlanPrices();
  const values = { PRICE_PREMIUM: String(next.PREMIUM), PRICE_VIP: String(next.VIP) };
  if (old.PREMIUM === next.PREMIUM && old.VIP === next.VIP) return { ok: true, message: "Giá không đổi.", values };
  await saveSettings(values);
  await logAdminAction({
    actorId: actor.id,
    action: "PLAN_PRICE",
    targetType: "SETTINGS",
    targetId: "plan-prices",
    note: `Premium ${formatVnd(old.PREMIUM)} → ${formatVnd(next.PREMIUM)}, VIP ${formatVnd(old.VIP)} → ${formatVnd(next.VIP)}`,
    metadata: { from: { PREMIUM: old.PREMIUM, VIP: old.VIP }, to: next },
  });
  updateTag(PLAN_PRICES_TAG);
  refresh();
  return { ok: true, message: "Đã lưu. Khách thấy giá mới ngay.", values };
}

/** Admin đổi giá tháng của gói dung lượng Studio. Gói đang chạy và đơn đã tạo không đổi. */
export async function updateStudioPrices(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireSettings();
  const raw = formToObject(formData);
  const read = priceReader(raw);
  const next = { PRO: read("STUDIO_PRICE_PRO", DEFAULT_STUDIO_PRICES.PRO), MAX: read("STUDIO_PRICE_MAX", DEFAULT_STUDIO_PRICES.MAX) };
  const errors = studioPriceErrors(next);
  if (Object.keys(errors).length) {
    return invalid({ ...(errors.PRO && { STUDIO_PRICE_PRO: [errors.PRO] }), ...(errors.MAX && { STUDIO_PRICE_MAX: [errors.MAX] }) }, raw);
  }
  const old = await currentStudioPrices();
  const values = { STUDIO_PRICE_PRO: String(next.PRO), STUDIO_PRICE_MAX: String(next.MAX) };
  if (old.PRO === next.PRO && old.MAX === next.MAX) return { ok: true, message: "Giá không đổi.", values };
  await saveSettings(values);
  await logAdminAction({
    actorId: actor.id,
    action: "PLAN_PRICE",
    targetType: "SETTINGS",
    targetId: "studio-prices",
    note: `Studio Pro ${formatVnd(old.PRO)} → ${formatVnd(next.PRO)}, Studio Max ${formatVnd(old.MAX)} → ${formatVnd(next.MAX)} (mỗi tháng)`,
    metadata: { from: old, to: next },
  });
  updateTag(PLAN_PRICES_TAG);
  refresh();
  return { ok: true, message: "Đã lưu. Khách thấy giá mới ngay.", values };
}

/** Admin đổi giá một lá thư tay (0 = miễn phí). Thư đã mở link và đơn đã tạo không đổi. */
export async function updateLetterPrice(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireSettings();
  const raw = formToObject(formData);
  const next = priceReader(raw)("PRICE_LETTER", DEFAULT_LETTER_PRICE);
  const error = letterPriceError(next);
  if (error) return invalid({ PRICE_LETTER: [error] }, raw);
  const old = await currentLetterPrice();
  const values = { PRICE_LETTER: String(next) };
  if (old === next) return { ok: true, message: "Giá không đổi.", values };
  await saveSettings(values);
  await logAdminAction({ actorId: actor.id, action: "PLAN_PRICE", targetType: "SETTINGS", targetId: "letter-price", note: `Thư tay ${formatVnd(old)} → ${formatVnd(next)} (mỗi lá)`, metadata: { from: old, to: next } });
  updateTag(PLAN_PRICES_TAG);
  refresh();
  return { ok: true, message: "Đã lưu. Khách thấy giá mới ngay.", values };
}

/** Admin lưu khóa Google Maps (Places API) cho trang Dịch vụ cưới; trống = tắt phần Google */
export async function updateMapsSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireSettings();
  const key = String(formData.get("GOOGLE_MAPS_API_KEY") ?? "").trim();
  if (key && !/^[A-Za-z0-9_-]{30,60}$/.test(key)) {
    return invalid({ GOOGLE_MAPS_API_KEY: ["Khóa không hợp lệ (thường bắt đầu bằng AIza…)"] }, { GOOGLE_MAPS_API_KEY: key });
  }
  await saveSettings({ GOOGLE_MAPS_API_KEY: key });
  await logSettings(actor.id, ["GOOGLE_MAPS_API_KEY"]);
  updateTag(VENDOR_TAG);
  refresh();
  return {
    ok: true,
    message: key ? "Đã lưu. Trang Dịch vụ cưới hiện sao đánh giá và gợi ý từ Google Maps." : "Đã lưu. Phần Google Maps đang tắt.",
    values: { GOOGLE_MAPS_API_KEY: key },
  };
}

/** Admin lưu Client ID Jamendo (kho nhạc trực tuyến); trống = ẩn phần tìm nhạc Jamendo. Lưu xong thử tìm 1 bài để báo khóa sai ngay. */
export async function updateJamendoSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireSettings();
  const id = String(formData.get("JAMENDO_CLIENT_ID") ?? "").trim();
  if (id && !/^[A-Za-z0-9]{4,64}$/.test(id)) {
    return invalid({ JAMENDO_CLIENT_ID: ["Client ID không hợp lệ (chuỗi chữ và số, vd 1a2b3c4d)"] }, { JAMENDO_CLIENT_ID: id });
  }
  await saveSettings({ JAMENDO_CLIENT_ID: id });
  await logSettings(actor.id, ["JAMENDO_CLIENT_ID"]);
  refresh();
  if (!id) return { ok: true, message: "Đã lưu. Phần tìm nhạc Jamendo đang tắt.", values: { JAMENDO_CLIENT_ID: id } };
  try {
    await searchJamendoTracks({ tag: "wedding", limit: 1 });
    return { ok: true, message: "Đã lưu và kết nối Jamendo thành công. Tab Kho nhạc Jamendo đã hiện ở form thiệp và trang Kho nhạc.", values: { JAMENDO_CLIENT_ID: id } };
  } catch (err) {
    const why = err instanceof JamendoError ? err.message : "không gọi được Jamendo";
    return { ok: false, message: `Đã lưu, nhưng thử kết nối thất bại: ${why}.`, values: { JAMENDO_CLIENT_ID: id } };
  }
}

/** Admin cấu hình gửi email (Resend) cho quên mật khẩu; lưu xong gửi thử một email tới chính admin */
export async function updateEmailSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireSettings();
  const values = {
    RESEND_API_KEY: String(formData.get("RESEND_API_KEY") ?? "").trim(),
    EMAIL_FROM: String(formData.get("EMAIL_FROM") ?? "").trim(),
  };
  const errors: Record<string, string[]> = {};
  if (values.RESEND_API_KEY && !/^re_[A-Za-z0-9_]{10,}$/.test(values.RESEND_API_KEY)) errors.RESEND_API_KEY = ["API key Resend bắt đầu bằng re_"];
  if (values.EMAIL_FROM && !isEmailFrom(values.EMAIL_FROM)) errors.EMAIL_FROM = ["Dạng: Amoframe <no-reply@ten-mien-cua-ban.vn>"];
  if (values.RESEND_API_KEY && !values.EMAIL_FROM) errors.EMAIL_FROM = ["Cần nhập địa chỉ gửi"];
  if (Object.keys(errors).length) return invalid(errors, values);
  await saveSettings(values);
  await logSettings(actor.id, Object.keys(values));
  refresh();
  if (!values.RESEND_API_KEY) return { ok: true, message: "Đã lưu. Quên mật khẩu đang tắt.", values };
  try {
    await sendEmail({
      to: actor.email,
      subject: `Email thử từ ${SITE_NAME}`,
      text: "Cấu hình gửi email hoạt động. Khách đã dùng được chức năng quên mật khẩu.",
      html: emailLayout({ title: "Gửi email đã hoạt động", lines: ["Cấu hình gửi email hoạt động. Khách đã dùng được chức năng quên mật khẩu."], footer: "Email tự động gửi khi lưu cài đặt." }),
    });
    return { ok: true, message: `Đã lưu và gửi thử tới ${actor.email}. Mở hộp thư (cả mục Spam) để kiểm tra.`, values };
  } catch (err) {
    const why = err instanceof EmailError ? err.message : "không gọi được Resend";
    return { ok: false, message: `Đã lưu, nhưng gửi thử thất bại: ${why}. Kiểm tra API key và tên miền gửi đã xác minh trên Resend.`, values };
  }
}

/** Admin bật nhập ảnh Studio từ Google Drive: API key (dán link) + số dự án (Google Picker) */
export async function updateDriveSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireSettings();
  const values = {
    GOOGLE_DRIVE_API_KEY: String(formData.get("GOOGLE_DRIVE_API_KEY") ?? "").trim(),
    GOOGLE_PROJECT_NUMBER: String(formData.get("GOOGLE_PROJECT_NUMBER") ?? "").replace(/\s/g, ""),
  };
  const errors: Record<string, string[]> = {};
  if (values.GOOGLE_DRIVE_API_KEY && !/^[A-Za-z0-9_-]{30,60}$/.test(values.GOOGLE_DRIVE_API_KEY)) errors.GOOGLE_DRIVE_API_KEY = ["API key không hợp lệ (thường bắt đầu bằng AIza)"];
  if (values.GOOGLE_PROJECT_NUMBER && !/^\d{6,20}$/.test(values.GOOGLE_PROJECT_NUMBER)) errors.GOOGLE_PROJECT_NUMBER = ["Project number là một dãy số, vd 123456789012"];
  if (values.GOOGLE_PROJECT_NUMBER && !values.GOOGLE_DRIVE_API_KEY) errors.GOOGLE_DRIVE_API_KEY = ["Cần nhập API key"];
  if (Object.keys(errors).length) return invalid(errors, values);
  await saveSettings(values);
  await logSettings(actor.id, Object.keys(values));
  refresh();
  const s = await getSettings();
  const message = !values.GOOGLE_DRIVE_API_KEY
    ? "Đã lưu. Nhập từ Google Drive đang tắt."
    : values.GOOGLE_PROJECT_NUMBER && s.GOOGLE_CLIENT_ID
      ? "Đã lưu. Studio đã thấy ô dán link Drive và nút Chọn từ Google Drive."
      : values.GOOGLE_PROJECT_NUMBER
        ? "Đã lưu. Ô dán link đã bật; nút Chọn từ Google Drive cần thêm Google Client ID."
        : "Đã lưu. Studio đã dán được link thư mục Drive.";
  return { ok: true, message, values };
}

/** Admin bật tên miền riêng cho Studio: CUSTOM_DOMAIN_TARGET (CNAME) + CUSTOM_DOMAIN_IP (bản ghi A cho tên miền gốc) */
export async function updateDomainSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireSettings();
  const values = {
    CUSTOM_DOMAIN_TARGET: String(formData.get("CUSTOM_DOMAIN_TARGET") ?? "").trim().toLowerCase().replace(/\.$/, ""),
    CUSTOM_DOMAIN_IP: String(formData.get("CUSTOM_DOMAIN_IP") ?? "").trim(),
  };
  const errors: Record<string, string[]> = {};
  if (values.CUSTOM_DOMAIN_TARGET && !isHostname(values.CUSTOM_DOMAIN_TARGET)) errors.CUSTOM_DOMAIN_TARGET = ["Tên máy chủ chưa đúng, vd khach.tenweb.vn"];
  if (values.CUSTOM_DOMAIN_IP && isIP(values.CUSTOM_DOMAIN_IP) !== 4) errors.CUSTOM_DOMAIN_IP = ["Cần một địa chỉ IPv4, vd 140.238.1.2"];
  if (Object.keys(errors).length) return invalid(errors, values);
  await saveSettings(values);
  await logSettings(actor.id, Object.keys(values));
  refresh();
  if (!values.CUSTOM_DOMAIN_TARGET) return { ok: true, message: "Đã lưu. Tên miền riêng đang tắt.", values };
  const ips = await resolve4(values.CUSTOM_DOMAIN_TARGET).catch(() => [] as string[]);
  if (!ips.length) return { ok: false, message: `Đã lưu, nhưng ${values.CUSTOM_DOMAIN_TARGET} chưa phân giải được ra IP. Kiểm tra lại bản ghi DNS.`, values };
  return { ok: true, message: `Đã lưu. ${values.CUSTOM_DOMAIN_TARGET} → ${ips.join(", ")}. Studio đã thấy mục Tên miền riêng.`, values };
}

/**
 * Admin lưu cấu hình Trợ lý AI: AI chính (AI_BASE_URL/KEY/MODEL) + tối đa MAX_AI_FALLBACKS AI dự phòng (AI_FALLBACKS, JSON),
 * tự chuyển theo thứ tự khi AI trước hết lượt / lỗi. Để trống AI chính = tắt AI.
 * test = số thứ tự AI cần "Kiểm tra" (0 = AI chính): chỉ thử, không lưu.
 */
export async function updateAiSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireSettings();
  const clean = (o: Record<string, unknown>) => ({
    baseUrl: String(o.baseUrl ?? "").trim().replace(/\/+$/, ""),
    apiKey: String(o.apiKey ?? "").trim(),
    model: String(o.model ?? "").trim(),
  });
  let list: ReturnType<typeof clean>[] = [];
  try {
    const raw = JSON.parse(String(formData.get("providers") ?? "[]")) as unknown;
    if (Array.isArray(raw)) list = raw.slice(0, 1 + MAX_AI_FALLBACKS).map((x) => clean((x ?? {}) as Record<string, unknown>));
  } catch {
    return { ok: false, message: "Dữ liệu gửi lên không hợp lệ" };
  }
  const testIdx = Number(formData.get("test") ?? -1);
  const testing = Number.isInteger(testIdx) && testIdx >= 0 && testIdx < list.length;
  // Bỏ dòng dự phòng để trống hoàn toàn
  list = list.filter((p, i) => i === 0 || p.baseUrl || p.apiKey || p.model || i === testIdx);

  const errors: Record<string, string[]> = {};
  list.forEach((p, i) => {
    const err = (m: string) => (errors[`p${i}`] ??= [m]);
    if (!p.baseUrl) {
      if (i > 0) err("Nhập địa chỉ API hoặc xóa AI dự phòng này");
      return;
    }
    if (!validAiBaseUrl(p.baseUrl)) err("Địa chỉ phải là https://… (http chỉ dùng cho Ollama trên localhost)");
    else if (!p.model && !(testing && testIdx === i)) err("Nhập tên model (hoặc bấm Kiểm tra để tự chọn)");
    else if (p.model && !/^[\w.:/@-]{2,120}$/.test(p.model)) err("Tên model không hợp lệ");
    else if (p.apiKey.length > 300) err("Khóa quá dài");
  });
  if (list.length > 1 && !list[0].baseUrl) errors.p0 = ["Nhập AI chính trước khi thêm AI dự phòng"];
  const values = (l: typeof list, extra: Record<string, string> = {}) => ({ providers: JSON.stringify(l), ...extra });
  if (testing) {
    const t = list[testIdx];
    if (errors[`p${testIdx}`] || !t.baseUrl) return { ok: false, errors, values: values(list, { tested: String(testIdx) }) };
    const r = await aiTest(t);
    const next = list.map((p, i) => (i === testIdx && r.model ? { ...p, model: r.model } : p));
    return {
      ok: r.ok,
      message: r.message + (r.models.length ? `\nModel có sẵn: ${r.models.join(", ")}` : ""),
      values: values(next, { tested: String(testIdx) }),
    };
  }
  if (Object.keys(errors).length) return { ok: false, errors, message: "Kiểm tra lại các ô báo đỏ", values: values(list) };

  const [main, ...rest] = list;
  await saveSettings({
    AI_BASE_URL: main?.baseUrl ?? "",
    AI_API_KEY: main?.apiKey ?? "",
    AI_MODEL: main?.model ?? "",
    AI_FALLBACKS: rest.length ? JSON.stringify(rest) : "",
  });
  await logSettings(actor.id, ["AI_BASE_URL", "AI_API_KEY", "AI_MODEL", "AI_FALLBACKS"]);
  refresh();
  return {
    ok: true,
    message: main?.baseUrl ? `Đã lưu. Trợ lý AI đang bật${rest.length ? `, có ${rest.length} AI dự phòng tự chuyển khi AI chính hết lượt hoặc lỗi` : ""}.` : "Đã lưu. Trợ lý AI đang tắt.",
    values: values(list),
  };
}


/** Mở public & nâng gói miễn phí (Premium/VIP) không cần thanh toán, không ghi đơn doanh thu giả */
export async function grantFreeWeddingPlan(weddingId: string, plan: Plan, rawNote: string) {
  const actor = await requirePermission("wedding:grant_free");
  const note = String(rawNote).trim().slice(0, 200);
  if (!note) throw new Error("Vui lòng nhập lý do cấp miễn phí");
  if (plan === "FREE") throw new Error("Chọn gói Premium hoặc VIP");

  const wedding = await db.wedding.update({
    where: { id: weddingId },
    data: {
      plan,
      publicBypassPayment: true,
      planGrantedById: actor.id,
      planGrantNote: note,
      hiddenAt: null,
    },
    select: { id: true, slug: true },
  });

  await logAdminAction({
    actorId: actor.id,
    action: "WEDDING_GRANT_FREE",
    targetType: "WEDDING",
    targetId: wedding.id,
    note,
    metadata: { plan },
  });

  updateTag(weddingTag(wedding.slug));
  refresh();
}

/** Thu hồi gói miễn phí về gói FREE */
export async function revokeFreeWeddingPlan(weddingId: string) {
  const actor = await requirePermission("wedding:grant_free");
  const wedding = await db.wedding.update({
    where: { id: weddingId },
    data: {
      plan: "FREE",
      publicBypassPayment: false,
      planGrantedById: null,
      planGrantNote: null,
      planGrantExpiresAt: null,
    },
    select: { id: true, slug: true },
  });

  await logAdminAction({
    actorId: actor.id,
    action: "WEDDING_REVOKE_FREE",
    targetType: "WEDDING",
    targetId: wedding.id,
  });

  updateTag(weddingTag(wedding.slug));
  refresh();
}

/**
 * Phân quyền nhân viên & cấp lượt mở thiệp miễn phí.
 * ADMIN làm được mọi thứ. Nhân viên có quyền staff:manage chỉ sửa tài khoản USER/STAFF (không phải chính mình, không phải ADMIN),
 * không nâng ai lên ADMIN và chỉ trao những quyền chính họ đang có.
 */
export async function updateStaffPermissions(input: {
  userId: string;
  role: Role;
  permissions: string[];
  canBypassPayment: boolean;
  freeWeddingQuota: number;
}): Promise<{ ok: boolean; message?: string }> {
  const actor = await requirePermission("staff:manage");
  const target = await db.user.findUnique({ where: { id: input.userId }, select: { id: true, role: true } });
  if (!target) return { ok: false, message: "Không tìm thấy tài khoản" };
  if (!["USER", "STAFF", "ADMIN"].includes(input.role)) return { ok: false, message: "Vai trò không hợp lệ" };
  if (actor.id === input.userId && input.role !== actor.role) return { ok: false, message: "Không tự đổi vai trò của chính mình" };

  if (actor.role !== "ADMIN") {
    if (actor.id === input.userId) return { ok: false, message: "Nhân viên không tự sửa quyền của mình" };
    if (target.role === "ADMIN" || input.role === "ADMIN") return { ok: false, message: "Chỉ Admin mới thay đổi được tài khoản Admin" };
  }

  const requested = [...new Set(input.permissions)].filter(isAdminPermission);
  // Nhân viên chỉ trao quyền chính mình có
  if (requested.some((p: AdminPermission) => !hasPermission(actor, p))) return { ok: false, message: "Bạn chỉ trao được những quyền mình đang có" };
  const cleanPerms = input.role === "STAFF" ? requested : [];
  if (input.role === "STAFF" && cleanPerms.length === 0) return { ok: false, message: "Nhân viên cần ít nhất một quyền để vào khu quản trị" };

  const updated = await db.user.update({
    where: { id: input.userId },
    data: {
      role: input.role,
      permissions: cleanPerms,
      canBypassPayment: input.role === "ADMIN" ? true : input.canBypassPayment,
      freeWeddingQuota: Number.isFinite(input.freeWeddingQuota) ? Math.max(-1, Math.trunc(input.freeWeddingQuota)) : 0,
    },
    select: { id: true, role: true, permissions: true, canBypassPayment: true, freeWeddingQuota: true },
  });

  await logAdminAction({
    actorId: actor.id,
    action: "USER_PERMISSIONS",
    targetType: "USER",
    targetId: updated.id,
    metadata: {
      from: target.role,
      role: updated.role,
      permissions: updated.permissions,
      canBypassPayment: updated.canBypassPayment,
      freeWeddingQuota: updated.freeWeddingQuota,
    },
  });
  // Vừa thành admin: thiệp cũ cũng được gói cao nhất, như thiệp admin tạo mới
  if (updated.role === "ADMIN" && target.role !== "ADMIN") {
    for (const slug of await upgradeAdminWeddings(actor.id, updated.id)) updateTag(weddingTag(slug));
  }

  refresh();
  return { ok: true };
}

/** Thêm nhân viên bằng email (tài khoản phải có sẵn: người đó tự đăng ký trên trang) với các quyền ban đầu */
export async function addStaffByEmail(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("staff:manage");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const perms = [...new Set(formData.getAll("permissions").map(String).filter(isAdminPermission))];
  const values = { email, permissions: perms.join(",") };
  if (!email) return invalid({ email: ["Nhập email tài khoản"] }, values);
  if (!perms.length) return { ok: false, message: "Chọn ít nhất một quyền", values };
  if (perms.some((p) => !hasPermission(actor, p))) return { ok: false, message: "Bạn chỉ trao được những quyền mình đang có", values };
  const user = await db.user.findUnique({ where: { email }, select: { id: true, role: true, blockedAt: true } });
  if (!user) return invalid({ email: ["Chưa có tài khoản với email này. Người đó cần đăng ký trên trang trước."] }, values);
  if (user.role !== "USER") return invalid({ email: ["Tài khoản này đã là nhân viên hoặc admin"] }, values);
  if (user.blockedAt) return invalid({ email: ["Tài khoản đang bị khóa"] }, values);
  await db.user.update({ where: { id: user.id }, data: { role: "STAFF", permissions: perms } });
  await logAdminAction({ actorId: actor.id, action: "USER_PERMISSIONS", targetType: "USER", targetId: user.id, metadata: { from: "USER", role: "STAFF", permissions: perms } });
  refresh();
  return { ok: true, message: `Đã thêm ${email} làm nhân viên. Họ đăng nhập ở /admin/login.` };
}

export async function saveHomePlaylist(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission("music:manage");
  const ids = [...new Set(form.getAll("track").map(String))];
  const enabled = form.has("enabled");
  if (enabled && !ids.length) return { message: "Chọn ít nhất một bài hoặc tắt nhạc nền website." };
  if (ids.length > 500 || ids.some((id) => id.length > 128)) return { message: "Danh sách không hợp lệ hoặc vượt quá 500 bài." };
  if ((await resolveHomeTracks(ids)).length !== ids.length) return { message: "Có bài không còn trong kho chung. Vui lòng tải lại trang." };
  const value = JSON.stringify({ enabled, ids });
  await db.setting.upsert({
    where: { key: HOME_MUSIC_KEY },
    create: { key: HOME_MUSIC_KEY, value },
    update: { value },
  });
  updateTag(HOME_MUSIC_KEY);
  await logAdminAction({ actorId: actor.id, action: "SETTINGS_UPDATE", targetType: "SETTINGS", targetId: HOME_MUSIC_KEY, metadata: { enabled, count: ids.length } });
  refresh();
  return { ok: true, message: enabled ? `Đã lưu ${ids.length} bài cho website.` : "Đã tắt nhạc nền website." };
}
