import "server-only";
import { randomBytes } from "node:crypto";
import { addDays, dayKey, dayStart, formatDay, rangeLabel } from "./booking";
import { db } from "./db";
import { EmailError, emailConfig, emailLayout } from "./email";
import { SITE_NAME } from "./site";
import { appointmentPath, checklistLines, DEFAULT_CHECKLIST } from "./appointment-rules";
import { sendWithRetry } from "./trial-notify";

/*
 * Email nhắc khách lịch hẹn ngày mai (cron 20:00 `?khi=mai`), cho lịch đã xác nhận có email khách
 * (StudioBooking.clientEmail, trống thì email trong hồ sơ khách). Kèm link lịch hẹn (tạo khóa nếu chưa có)
 * và danh sách chuẩn bị. Khóa PushLog ghi theo chủ Studio, có cả giờ bắt đầu: dời lịch sang ngày khác thì
 * được nhắc lại, cron chạy lại thì không gửi trùng. Gửi lỗi thì trả khóa cho lần sau.
 */

export async function remindAppointments() {
  const cfg = await emailConfig();
  const base = (process.env.SITE_URL ?? "").replace(/\/$/, "");
  if (!cfg || !base) return { appointmentEmails: 0, appointmentEmailsSkipped: "no-email-config" };
  const day = addDays(dayKey(new Date()), 1);
  const rows = await db.studioBooking.findMany({
    where: {
      status: "CONFIRMED",
      isBlock: false,
      startAt: { gte: dayStart(day), lt: dayStart(addDays(day, 1)) },
      OR: [{ clientEmail: { not: null } }, { client: { email: { not: null } } }],
      profile: { user: { blockedAt: null } },
    },
    select: {
      id: true,
      token: true,
      title: true,
      service: true,
      clientName: true,
      clientEmail: true,
      location: true,
      startAt: true,
      endAt: true,
      allDay: true,
      client: { select: { email: true } },
      profile: { select: { userId: true, displayName: true, bookingChecklist: true } },
    },
  });
  let emails = 0;
  let failed = 0;
  for (const b of rows) {
    const to = (b.clientEmail ?? b.client?.email ?? "").trim();
    if (!to) continue;
    const key = `appt-mail:${b.id}:${b.startAt.getTime()}`;
    const claimed = await db.pushLog.createMany({ data: [{ userId: b.profile.userId, key }], skipDuplicates: true });
    if (claimed.count !== 1) continue;
    let token = b.token;
    if (!token) {
      token = randomBytes(18).toString("base64url");
      await db.studioBooking.updateMany({ where: { id: b.id, token: null }, data: { token } });
      token = (await db.studioBooking.findUniqueOrThrow({ where: { id: b.id }, select: { token: true } })).token!;
    }
    const href = `${base}${appointmentPath(token)}`;
    const what = b.service ?? b.title;
    const title = `Nhắc lịch ngày mai: ${what}`;
    const prep = checklistLines(b.profile.bookingChecklist ?? DEFAULT_CHECKLIST);
    const lines = [
      `Chào ${b.clientName ?? "bạn"},`,
      `${b.profile.displayName} nhắc bạn lịch ${what} vào ${formatDay(dayKey(b.startAt))}, ${rangeLabel(b)}${b.location ? ` tại ${b.location}` : ""}.`,
      ...(prep.length ? ["Bạn nhớ chuẩn bị: " + prep.join("; ") + "."] : []),
      "Bấm nút bên dưới để xác nhận có mặt, xem bản đồ hoặc xin dời lịch.",
    ];
    await sendWithRetry(
      {
        idempotencyKey: key,
        to,
        subject: title,
        html: emailLayout({ title, lines, button: { href, label: "Xem lịch hẹn" }, footer: `Bạn nhận email này vì đã đặt lịch với ${b.profile.displayName} qua ${SITE_NAME}.` }),
        text: [title, "", ...lines, "", href].join("\n"),
      },
      cfg,
    )
      .then(() => emails++)
      .catch(async (e) => {
        failed++;
        console.warn("[appointment] email lỗi", (e as Error).message, e instanceof EmailError ? e.code : "");
        await db.pushLog.deleteMany({ where: { userId: b.profile.userId, key } }).catch(() => {});
      });
  }
  return { appointmentEmails: emails, appointmentEmailsFailed: failed };
}
