import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { CRON_LAST_KEY, remindBookings } from "@/lib/push-events";
import { remindWeddings } from "@/lib/wedding-notify";
import { remindStudioPlans } from "@/lib/studio-plan-notify";
import { remindExpiring } from "@/lib/trial-notify";
import { pruneAnalytics } from "@/lib/analytics";
import { pruneErrors } from "@/lib/error-log";
import { pruneRateLimits } from "@/lib/rate-limit";

/**
 * Nhắc lịch chụp / lịch vẽ bằng thông báo đẩy. Gọi theo lịch:
 * - Vercel Cron (vercel.json): 20:00 giờ VN `?khi=mai` (lịch ngày mai), 06:00 `?khi=nay` (lịch hôm nay).
 *   Vercel tự gửi `Authorization: Bearer $CRON_SECRET` khi biến CRON_SECRET được đặt.
 * - Máy chủ riêng: crontab gọi curl với cùng header (DEPLOY.md).
 * Lượt 20:00 còn gửi cho chủ thiệp cưới: nhắc chốt số khách 7 ngày / 1 ngày trước lễ và email tóm tắt trong ngày
 * (src/lib/wedding-notify.ts), và nhắc hạn dùng thử / hạn hiển thị thiệp (src/lib/trial-notify.ts), gói dung lượng Studio (src/lib/studio-plan-notify.ts). Gọi lại nhiều lần không gửi trùng (PushLog). Kèm dọn PushLog cũ hơn 90 ngày, bộ đếm giới hạn đã hết hạn, lỗi không lặp lại 30 ngày và số liệu truy cập cũ.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  if (!secret || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const when = new URL(req.url).searchParams.get("khi") === "nay" ? "nay" : "mai";
  const result = await remindBookings(when);
  const weddings = when === "mai" ? await remindWeddings().catch((e) => ({ error: (e as Error).message })) : undefined;
  const expiry = when === "mai" ? await remindExpiring().catch((e) => ({ expiryError: (e as Error).message })) : undefined;
  const studioPlans = when === "mai" ? await remindStudioPlans().catch((e) => ({ studioPlanError: (e as Error).message })) : undefined;
  const pruned = await db.pushLog.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 90 * 86400_000) } } });
  await Promise.all([pruneRateLimits(), pruneErrors(), pruneAnalytics()]).catch((e) => console.error("[cron] dọn dữ liệu lỗi", e));
  const body = { ok: true, when, ...result, ...(weddings && { weddings }), ...(expiry && { expiry }), ...(studioPlans && { studioPlans }), pruned: pruned.count };
  // Lần chạy gần nhất, hiện ở /admin/system (lỗi ghi không làm hỏng lượt nhắc lịch)
  const value = JSON.stringify({ ...body, at: new Date().toISOString() });
  await db.setting.upsert({ where: { key: CRON_LAST_KEY }, create: { key: CRON_LAST_KEY, value }, update: { value } }).catch((e) => console.error("[cron] ghi lần chạy lỗi", e));
  return Response.json(body);
}
