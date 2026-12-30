import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { CRON_EXPIRY_KEY, CRON_LAST_KEY, remindBookings } from "@/lib/push-events";
import { remindWeddings } from "@/lib/wedding-notify";
import { remindStudioPlans } from "@/lib/studio-plan-notify";
import { remindAlbumExpiry } from "@/lib/studio-expiry-notify";
import { remindAppointments } from "@/lib/appointment-notify";
import { remindExpiring } from "@/lib/trial-notify";
import { pruneAnalytics } from "@/lib/analytics";
import { pruneErrors } from "@/lib/error-log";
import { pruneRateLimits } from "@/lib/rate-limit";

/** Lượt 20:00 gửi email lần lượt cho nhiều chủ thiệp (giây) */
export const maxDuration = 300;

/**
 * Nhắc lịch chụp / lịch vẽ bằng thông báo đẩy. Gọi theo lịch:
 * - Vercel Cron (vercel.json): 20:00 giờ VN `?khi=mai` (lịch ngày mai), 06:00 `?khi=nay` (lịch hôm nay).
 *   Vercel tự gửi `Authorization: Bearer $CRON_SECRET` khi biến CRON_SECRET được đặt.
 * - Máy chủ riêng: crontab gọi curl với cùng header (DEPLOY.md).
 * Lượt 20:00 còn gửi cho chủ thiệp cưới: nhắc chốt số khách 7 ngày / 1 ngày trước lễ và email tóm tắt trong ngày
 * (src/lib/wedding-notify.ts), và nhắc hạn dùng thử / hạn hiển thị thiệp (src/lib/trial-notify.ts), gói dung lượng Studio (src/lib/studio-plan-notify.ts), hạn bàn giao album (src/lib/studio-expiry-notify.ts) và email nhắc khách lịch hẹn ngày mai (src/lib/appointment-notify.ts). Gọi lại nhiều lần không gửi trùng (PushLog). Kèm dọn PushLog cũ hơn 90 ngày, bộ đếm giới hạn đã hết hạn, lỗi không lặp lại 30 ngày và số liệu truy cập cũ.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  if (!secret || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const when = new URL(req.url).searchParams.get("khi") === "nay" ? "nay" : "mai";
  const result = await remindBookings(when).catch((e) => ({ bookingsError: (e as Error).message }));
  const weddings = when === "mai" ? await remindWeddings().catch((e) => ({ error: (e as Error).message })) : undefined;
  const expiry = when === "mai" ? await remindExpiring().catch((e) => ({ expiryError: (e as Error).message })) : undefined;
  if (expiry) {
    if ("expiryError" in expiry) console.error("[cron] nhắc hạn thiệp lỗi", expiry.expiryError);
    // Ghi ngay, để bước dọn dữ liệu phía sau có lỗi thì admin vẫn thấy kết quả
    const value = JSON.stringify({ ...expiry, at: new Date().toISOString() });
    await db.setting.upsert({ where: { key: CRON_EXPIRY_KEY }, create: { key: CRON_EXPIRY_KEY, value }, update: { value } }).catch((e) => console.error("[cron] ghi lần nhắc hạn lỗi", e));
  }
  const studioPlans = when === "mai" ? await remindStudioPlans().catch((e) => ({ studioPlanError: (e as Error).message })) : undefined;
  if (studioPlans && "studioPlanError" in studioPlans) console.error("[cron] nhắc gói Studio lỗi", studioPlans.studioPlanError);
  // Hạn bàn giao album Studio + email nhắc khách lịch hẹn ngày mai
  const albums = when === "mai" ? await remindAlbumExpiry().catch((e) => ({ albumExpiryError: (e as Error).message })) : undefined;
  const appointments = when === "mai" ? await remindAppointments().catch((e) => ({ appointmentError: (e as Error).message })) : undefined;
  if (albums && "albumExpiryError" in albums) console.error("[cron] nhắc hạn album lỗi", albums.albumExpiryError);
  if (appointments && "appointmentError" in appointments) console.error("[cron] email nhắc lịch hẹn lỗi", appointments.appointmentError);
  const pruned = await db.pushLog.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 90 * 86400_000) } } });
  await Promise.all([pruneRateLimits(), pruneErrors(), pruneAnalytics()]).catch((e) => console.error("[cron] dọn dữ liệu lỗi", e));
  const body = { ok: true, when, ...result, ...(weddings && { weddings }), ...(expiry && { expiry }), ...(studioPlans && { studioPlans }), ...(albums && { albums }), ...(appointments && { appointments }), pruned: pruned.count };
  // Lần chạy gần nhất, hiện ở /admin/system (lỗi ghi không làm hỏng lượt nhắc lịch)
  const value = JSON.stringify({ ...body, at: new Date().toISOString() });
  await db.setting.upsert({ where: { key: CRON_LAST_KEY }, create: { key: CRON_LAST_KEY, value }, update: { value } }).catch((e) => console.error("[cron] ghi lần chạy lỗi", e));
  return Response.json(body);
}
