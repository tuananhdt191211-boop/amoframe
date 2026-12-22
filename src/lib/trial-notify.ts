import "server-only";
import type { Plan } from "@/generated/prisma/enums";
import { db } from "./db";
import { emailConfig, emailLayout, sendEmail } from "./email";
import { currentPlanPrices } from "./plan-prices";
import { PLANS, type PlanPrices, formatVnd, upgradePrice, upgradesFrom } from "./plans";
import { notify } from "./push";
import { SITE_NAME } from "./site";
import { TRIAL_FROM, onlineUntil } from "./wedding-access";

/*
 * Nhắc chủ thiệp trước khi link thiệp bị khóa (src/lib/wedding-access.ts), chạy theo cron 20:00
 * (/api/cron/nhac-lich?khi=mai): thông báo đẩy loại "plan" + email (nếu admin đã cấu hình Resend).
 * - Dùng thử: còn 2 ngày, còn 1 ngày, vừa khóa (trong 24 giờ qua).
 * - Gói có hạn sau ngày cưới (Premium): còn 30 ngày, còn 3 ngày, vừa hết hạn.
 * Khóa PushLog theo (thiệp, mốc) nên cron chạy lại hay chạy trễ một ngày cũng không gửi trùng.
 */

const DAY = 86_400_000;

type Stage = { key: string; /** hạn khóa nằm trong (now + from, now + to] */ from: number; to: number };

/** Mốc nhắc: khoảng thời gian từ bây giờ tới lúc khóa (ngày) */
const TRIAL_STAGES: Stage[] = [
  { key: "d2", from: 1, to: 2 },
  { key: "d1", from: 0, to: 1 },
  { key: "off", from: -1, to: 0 },
];
const KEEP_STAGES: Stage[] = [
  { key: "d30", from: 29, to: 30 },
  { key: "d3", from: 2, to: 3 },
  { key: "off", from: -1, to: 0 },
];

const dateVi = (d: Date) => d.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });
const siteUrl = () => (process.env.SITE_URL ?? "").replace(/\/$/, "");
const FOOTER = `Bạn nhận email này vì là chủ thiệp cưới trên ${SITE_NAME}. Tắt ở Tài khoản → Thông báo, mục "Hạn dùng thiệp".`;

async function claim(userId: string, key: string) {
  const r = await db.pushLog.createMany({ data: [{ userId, key }], skipDuplicates: true });
  return r.count === 1;
}

type W = {
  id: string;
  plan: Plan;
  groomName: string;
  brideName: string;
  createdAt: Date;
  eventDate: Date;
  ownerId: string;
  owner: { email: string; pushOff: string[] };
};

function textsFor(prices: PlanPrices, w: W, stage: string, until: Date, trial: boolean) {
  const couple = `${w.groomName} & ${w.brideName}`;
  const next = upgradesFrom(w.plan)[0];
  const offer = next ? `Nâng cấp ${PLANS[next].label} ${formatVnd(upgradePrice(prices, w.plan, next))}` : "Nâng cấp";
  if (trial) {
    if (stage === "off")
      return {
        title: `🔒 Thiệp ${couple} đang tạm khóa`,
        body: `Đã hết ${PLANS[w.plan].trialDays} ngày dùng thử, khách mở link sẽ không xem được. ${offer} để mở lại ngay.`,
        lines: [
          `Thiệp ${couple} đã hết ${PLANS[w.plan].trialDays} ngày dùng thử nên link thiệp đang tạm khóa: khách mở link chỉ thấy trang báo tạm khóa.`,
          `Mọi nội dung hai bạn đã làm vẫn được giữ nguyên. ${offer} (trả một lần) là thiệp mở lại ngay, khách xem được như cũ.`,
        ],
      };
    const left = stage === "d1" ? "ngày mai" : "2 ngày nữa";
    return {
      title: `⏳ Thiệp ${couple}: ${left} hết dùng thử`,
      body: `Link thiệp sẽ tạm khóa lúc ${dateVi(until)}. ${offer} để khách vẫn xem được.`,
      lines: [
        `Thiệp ${couple} còn ${stage === "d1" ? "1 ngày" : "2 ngày"} dùng thử miễn phí. Sau ${dateVi(until)}, khách mở link sẽ thấy trang báo tạm khóa.`,
        `${offer} (trả một lần, không gia hạn) để thiệp luôn mở cho khách, mở thêm toàn bộ mẫu, hộp quà mừng, album lớn và slide chiếu tiệc.`,
      ],
    };
  }
  if (stage === "off")
    return {
      title: `Thiệp ${couple} đã hết thời gian hiển thị`,
      body: `${offer} để lưu giữ thiệp và album vĩnh viễn.`,
      lines: [
        `Gói ${PLANS[w.plan].label} giữ thiệp ${couple} đến ${dateVi(until)}, nay khách mở link sẽ thấy trang báo tạm khóa.`,
        `${offer} để mở lại và lưu giữ thiệp, album ảnh cưới vĩnh viễn làm kỷ niệm.`,
      ],
    };
  const left = stage === "d3" ? "3 ngày" : "30 ngày";
  return {
    title: `Thiệp ${couple} còn ${left} hiển thị`,
    body: `Thiệp hiển thị đến ${dateVi(until)}. ${offer} để lưu giữ vĩnh viễn.`,
    lines: [
      `Gói ${PLANS[w.plan].label} giữ thiệp ${couple} đến ${dateVi(until)}. Sau ngày đó khách và hai bạn sẽ không mở được thiệp và album từ link nữa.`,
      `${offer} để lưu giữ thiệp và album ảnh cưới vĩnh viễn làm kỷ niệm.`,
    ],
  };
}

export async function remindExpiring() {
  const now = Date.now();
  const cfg = await emailConfig();
  const base = siteUrl();
  const prices = await currentPlanPrices();
  let reminders = 0;
  let emails = 0;
  const owner = { select: { email: true, pushOff: true } } as const;
  const select = { id: true, plan: true, groomName: true, brideName: true, createdAt: true, eventDate: true, ownerId: true, owner } as const;
  const notBlocked = { hiddenAt: null, owner: { blockedAt: null } } as const;

  // Dùng thử: hạn = max(createdAt, TRIAL_FROM) + trialDays, nên chỉ cần thiệp tạo trong (trialDays + 2) ngày qua,
  // cộng thiệp cũ khi hạn chung TRIAL_FROM + trialDays rơi vào khoảng nhắc.
  const trialPlans = (Object.keys(PLANS) as Plan[]).filter((p) => PLANS[p].trialDays != null);
  const maxTrial = Math.max(0, ...trialPlans.map((p) => PLANS[p].trialDays ?? 0));
  const oldDue = TRIAL_FROM.getTime() + maxTrial * DAY;
  const trialCandidates = trialPlans.length
    ? await db.wedding.findMany({
        where: {
          ...notBlocked,
          plan: { in: trialPlans },
          OR: [
            { createdAt: { gte: new Date(now - (maxTrial + 2) * DAY) } },
            ...(oldDue > now - 2 * DAY && oldDue <= now + 3 * DAY ? [{ createdAt: { lt: TRIAL_FROM } }] : []),
          ],
        },
        select,
        take: 5000,
      })
    : [];

  // Gói có hạn sau ngày cưới: hạn = eventDate + keepDaysAfterWedding
  const keepPlans = (Object.keys(PLANS) as Plan[]).filter((p) => PLANS[p].keepDaysAfterWedding != null);
  const keepCandidates = (
    await Promise.all(
      keepPlans.map((p) => {
        const keep = PLANS[p].keepDaysAfterWedding! * DAY;
        return db.wedding.findMany({
          where: { ...notBlocked, plan: p, eventDate: { gt: new Date(now - keep - 2 * DAY), lte: new Date(now - keep + 31 * DAY) } },
          select,
          take: 5000,
        });
      }),
    )
  ).flat();

  const jobs: { w: W; trial: boolean }[] = [
    ...trialCandidates.map((w) => ({ w, trial: true })),
    ...keepCandidates.map((w) => ({ w, trial: false })),
  ];

  for (const { w, trial } of jobs) {
    const until = onlineUntil(w);
    if (!until) continue;
    const inDays = (until.getTime() - now) / DAY;
    const stage = (trial ? TRIAL_STAGES : KEEP_STAGES).find((s) => inDays > s.from && inDays <= s.to);
    if (!stage) continue;
    const t = textsFor(prices, w, stage.key, until, trial);
    const key = `expire:${w.id}:${trial ? "trial" : "keep"}:${stage.key}`;
    await notify([w.ownerId], "plan", { title: t.title, body: t.body, url: `/dashboard/${w.id}/upgrade`, tag: `expire-${w.id}` }, { once: key });
    reminders++;
    if (cfg && base && !w.owner.pushOff.includes("plan") && (await claim(w.ownerId, `${key}:mail`))) {
      await sendEmail(
        {
          to: w.owner.email,
          subject: t.title.replace(/^\P{L}+/u, ""),
          html: emailLayout({ title: t.title.replace(/^\P{L}+/u, ""), lines: t.lines, button: { href: `${base}/dashboard/${w.id}/upgrade`, label: "Nâng cấp thiệp" }, footer: FOOTER }),
          text: [t.title, "", ...t.lines, "", `${base}/dashboard/${w.id}/upgrade`].join("\n"),
        },
        cfg,
      )
        .then(() => emails++)
        .catch((e) => console.warn("[trial-notify] email lỗi", (e as Error).message));
    }
  }
  return { expiryReminders: reminders, expiryEmails: emails };
}
