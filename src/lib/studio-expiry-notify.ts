import "server-only";
import { db } from "./db";
import { EmailError, emailConfig, emailLayout } from "./email";
import { formatDay } from "./booking";
import { notify } from "./push";
import { SITE_NAME } from "./site";
import { expiryStages, lastOpenDay } from "./studio-expiry";
import { sendWithRetry } from "./trial-notify";

/*
 * Nhắc hạn bàn giao album Studio (cron 20:00, cùng lượt nhắc hạn thiệp):
 * - khách của album (hồ sơ khách có email): email nhắc tải ảnh 7 ngày và 1 ngày trước khi khóa;
 * - thợ: thông báo đẩy "albumExpiry" khi còn 3 ngày và khi album vừa khóa.
 * Khóa PushLog (ghi theo chủ Studio) có cả thời điểm hết hạn, nên gia hạn xong thì kỳ mới vẫn được nhắc,
 * còn cron chạy lại không gửi trùng. Email gửi lỗi thì trả khóa cho lần sau.
 */

const DAY = 86_400_000;

export async function remindAlbumExpiry() {
  const now = Date.now();
  const cfg = await emailConfig();
  const base = (process.env.SITE_URL ?? "").replace(/\/$/, "");
  const rows = await db.studioAlbum.findMany({
    where: { visibility: "PASSCODE", expiresAt: { gt: new Date(now - 2 * DAY), lte: new Date(now + 7.2 * DAY) }, profile: { user: { blockedAt: null } } },
    select: {
      id: true,
      title: true,
      slug: true,
      expiresAt: true,
      client: { select: { name: true, email: true } },
      profile: { select: { userId: true, username: true, displayName: true } },
    },
  });
  let pushes = 0;
  let emails = 0;
  let emailsFailed = 0;
  let quotaOut = false;
  for (const a of rows) {
    const at = a.expiresAt!;
    const day = formatDay(lastOpenDay(at));
    for (const stage of expiryStages(at, now)) {
      const key = `album-exp:${a.id}:${at.getTime()}:${stage}`;
      if (stage === "owner3" || stage === "locked") {
        await notify(
          [a.profile.userId],
          "albumExpiry",
          {
            title: stage === "locked" ? `Album “${a.title}” đã hết hạn` : `Album “${a.title}” còn 3 ngày`,
            body: stage === "locked" ? "Khách không mở được album nữa, ảnh vẫn giữ. Gia hạn nếu khách cần thêm thời gian." : `Khách xem và tải ảnh tới hết ${day}. Gia hạn nếu khách chưa tải xong.`,
            url: `/dashboard/studio/${a.id}#cai-dat`,
            tag: `album-exp-${a.id}`,
          },
          { once: key },
        );
        pushes++;
        continue;
      }
      const to = a.client?.email?.trim();
      if (!to || !cfg || !base || quotaOut) continue;
      const claimed = await db.pushLog.createMany({ data: [{ userId: a.profile.userId, key: `${key}:mail` }], skipDuplicates: true });
      if (claimed.count !== 1) continue;
      const href = `${base}/studio/${a.profile.username}/${a.slug}`;
      const title = stage === "client1" ? `Ngày mai album “${a.title}” sẽ đóng` : `Album “${a.title}” còn 7 ngày`;
      const lines = [
        `Chào ${a.client?.name ?? "bạn"},`,
        `Album ảnh “${a.title}” từ ${a.profile.displayName} mở tới hết ngày ${day}. Bạn nhớ tải ảnh về máy trước khi album đóng nhé.`,
        "Sau ngày này album sẽ khóa; nếu cần thêm thời gian, bạn liên hệ trực tiếp với Studio.",
      ];
      await sendWithRetry(
        {
          idempotencyKey: `${key}:mail`,
          to,
          subject: title,
          html: emailLayout({
            title,
            lines,
            button: { href, label: "Mở album" },
            footer: `Bạn nhận email này vì ${a.profile.displayName} gửi album ảnh cho bạn qua ${SITE_NAME}.`,
          }),
          text: [title, "", ...lines, "", href].join("\n"),
        },
        cfg,
      )
        .then(() => emails++)
        .catch(async (e) => {
          emailsFailed++;
          if (e instanceof EmailError && /quota/.test(e.code ?? "")) quotaOut = true;
          console.warn("[album-expiry] email lỗi", (e as Error).message);
          await db.pushLog.deleteMany({ where: { userId: a.profile.userId, key: `${key}:mail` } }).catch(() => {});
        });
    }
  }
  return { albumExpiryPushes: pushes, albumExpiryEmails: emails, albumExpiryEmailsFailed: emailsFailed };
}
