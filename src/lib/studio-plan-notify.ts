import "server-only";
import { db } from "./db";
import { emailConfig, emailLayout, sendEmail } from "./email";
import { notify } from "./push";
import { SITE_NAME } from "./site";
import { STUDIO_PLANS } from "./studio-plans";
import { DEFAULT_STORAGE_GB } from "./studio-tags";

/*
 * Nhắc chủ Studio trước khi gói dung lượng hết hạn (còn 7 ngày, còn 1 ngày, vừa hết), chạy theo cron 20:00
 * cùng nhắc hạn thiệp: thông báo đẩy loại "plan" + email. Khóa PushLog có cả ngày hết hạn, nên gia hạn xong
 * thì kỳ sau vẫn được nhắc, còn cron chạy lại không gửi trùng.
 */

const DAY = 86_400_000;

/** Mốc nhắc theo số ngày còn lại; null = chưa tới lượt */
export function studioPlanStage(until: Date, now = Date.now()): "d7" | "d1" | "off" | null {
  const days = (until.getTime() - now) / DAY;
  if (days > 6 && days <= 7) return "d7";
  if (days > 0 && days <= 1) return "d1";
  if (days > -1 && days <= 0) return "off";
  return null;
}

export async function remindStudioPlans() {
  const now = Date.now();
  const cfg = await emailConfig();
  const base = (process.env.SITE_URL ?? "").replace(/\/$/, "");
  const rows = await db.creatorProfile.findMany({
    where: { studioPlan: { not: null }, studioPlanUntil: { gt: new Date(now - DAY), lte: new Date(now + 7 * DAY) }, user: { blockedAt: null } },
    select: { userId: true, studioPlan: true, studioPlanUntil: true, user: { select: { email: true, pushOff: true } } },
  });
  let reminders = 0;
  let emails = 0;
  for (const p of rows) {
    const until = p.studioPlanUntil!;
    const stage = studioPlanStage(until, now);
    if (!stage) continue;
    const label = STUDIO_PLANS[p.studioPlan!].label;
    const date = until.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });
    const title = stage === "off" ? `Gói ${label} đã hết hạn` : `Gói ${label} hết hạn ngày ${date}`;
    const body =
      stage === "off"
        ? `Studio về ${DEFAULT_STORAGE_GB}GB. Ảnh và album vẫn giữ nguyên; gia hạn để tải thêm.`
        : `Gia hạn để giữ ${STUDIO_PLANS[p.studioPlan!].gb}GB. Hết hạn thì ảnh vẫn giữ, chỉ không tải thêm được khi vượt ${DEFAULT_STORAGE_GB}GB.`;
    const key = `studio-plan:${until.getTime()}:${stage}`;
    await notify([p.userId], "plan", { title, body, url: "/dashboard/studio/plan", tag: "studio-plan" }, { once: key });
    reminders++;
    if (!cfg || !base || p.user.pushOff.includes("plan")) continue;
    const claimed = await db.pushLog.createMany({ data: [{ userId: p.userId, key: `${key}:mail` }], skipDuplicates: true });
    if (claimed.count !== 1) continue;
    const href = `${base}/dashboard/studio/plan`;
    await sendEmail(
      {
        to: p.user.email,
        subject: title,
        html: emailLayout({
          title,
          lines: [body],
          button: { href, label: "Gia hạn gói Studio" },
          footer: `Bạn nhận email này vì có gói Studio trên ${SITE_NAME}. Tắt ở Tài khoản → Thông báo, mục "Hạn dùng thiệp, gói Studio".`,
        }),
        text: [title, "", body, "", href].join("\n"),
      },
      cfg,
    )
      .then(() => emails++)
      .catch((e) => console.warn("[studio-plan-notify] email lỗi", (e as Error).message));
  }
  return { studioPlanReminders: reminders, studioPlanEmails: emails };
}
