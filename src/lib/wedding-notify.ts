import "server-only";
import { addDays, dayKey, dayStart, formatDay } from "./booking";
import { db } from "./db";
import { eventsFor } from "./events";
import { knownEvents, latestRsvps, peopleByEvent } from "./rsvp";
import { emailConfig, emailLayout, sendEmail } from "./email";
import { bucket, notify } from "./push";
import { SITE_NAME } from "./site";

/*
 * Thông báo cho chủ thiệp (cô dâu chú rể): khách xác nhận tham dự, lời chúc mới, email tóm tắt buổi tối
 * và nhắc chốt số khách 7 ngày / 1 ngày trước lễ cưới. Loại "rsvp" và "wish" tắt được ở /dashboard/account#thong-bao
 * (User.pushOff); tắt "rsvp" là tắt luôn email. Email chỉ gửi khi admin đã cấu hình Resend.
 * Các hàm push* gọi trong `after(...)`, không bao giờ ném lỗi.
 */

const safe = (fn: () => Promise<void>) => fn().catch((e) => console.warn("[wedding-notify] lỗi", (e as Error).message));

const short = (s: string | null | undefined, n = 80) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** Các cột eventsFor cần */
const EVENT_FIELDS = { eventTitle: true, eventDate: true, venueName: true, venueAddress: true, mapUrl: true, eventSide: true, extraEvents: true } as const;

const coupleOf = (w: { groomName: string; brideName: string }) => `${w.groomName} & ${w.brideName}`;

/** Khách vừa gửi (hoặc sửa) câu trả lời tham dự trên thiệp */
export const pushRsvp = (rsvpId: string) =>
  safe(async () => {
    const r = await db.rsvp.findUnique({
      where: { id: rsvpId },
      select: { name: true, attendance: true, guestCount: true, note: true, events: true, wedding: { select: { id: true, ownerId: true, ...EVENT_FIELDS } } },
    });
    if (!r) return;
    const all = eventsFor(r.wedding).list;
    const going = all.length > 1 && r.attendance !== "DECLINED" ? knownEvents(all, r.events).map((e) => e.title).join(", ") : "";
    const note = r.note ? `“${short(r.note, 120)}”` : "";
    const title =
      r.attendance === "ATTENDING"
        ? `✅ ${short(r.name, 40)} sẽ đến${r.guestCount > 1 ? ` · ${r.guestCount} người` : ""}`
        : r.attendance === "MAYBE"
          ? `🤔 ${short(r.name, 40)} chưa chắc đến được`
          : `${short(r.name, 40)} báo không đến được`;
    await notify([r.wedding.ownerId], "rsvp", {
      title,
      body: [going && `Dự ${short(going, 90)}`, note].filter(Boolean).join(" · ") || "Bấm để xem danh sách khách xác nhận",
      url: `/dashboard/${r.wedding.id}#xac-nhan`,
      tag: `rsvp-${rsvpId}`,
    });
  });

/** Lời chúc mới trong sổ lưu bút: gộp tối đa một thông báo mỗi giờ cho mỗi thiệp */
export const pushWish = (wishId: string) =>
  safe(async () => {
    const w = await db.wish.findUnique({
      where: { id: wishId },
      select: { name: true, message: true, wedding: { select: { id: true, ownerId: true } } },
    });
    if (!w) return;
    await notify(
      [w.wedding.ownerId],
      "wish",
      {
        title: `💌 Lời chúc mới từ ${short(w.name, 40)}`,
        body: short(w.message, 140),
        url: `/dashboard/${w.wedding.id}#loi-chuc`,
        tag: `wish-${w.wedding.id}`,
      },
      { once: `wish:${w.wedding.id}:${bucket(1)}` },
    );
  });

type Counts = { attending: number; people: number; maybe: number; declined: number; guests: number; noReply: number; wishes: number };

async function countsOf(weddingId: string): Promise<Counts> {
  const [groups, guests, noReply, wishes] = await Promise.all([
    db.rsvp.groupBy({ by: ["attendance"], where: { weddingId }, _count: { _all: true }, _sum: { guestCount: true } }),
    db.guest.count({ where: { weddingId } }),
    db.guest.count({ where: { weddingId, rsvps: { none: {} } } }),
    db.wish.count({ where: { weddingId } }),
  ]);
  const g = (a: string) => groups.find((x) => x.attendance === a);
  return {
    attending: g("ATTENDING")?._count._all ?? 0,
    people: g("ATTENDING")?._sum.guestCount ?? 0,
    maybe: g("MAYBE")?._count._all ?? 0,
    declined: g("DECLINED")?._count._all ?? 0,
    guests,
    noReply,
    wishes,
  };
}

/** Thiệp nhiều lễ: số người sẽ đến từng lễ, để chốt bàn từng nơi */
async function eventLines(w: { id: string } & Parameters<typeof eventsFor>[0]) {
  const { list } = eventsFor(w);
  if (list.length < 2) return [];
  const rows = await db.rsvp.findMany({
    where: { weddingId: w.id },
    select: { guestId: true, phone: true, name: true, createdAt: true, attendance: true, guestCount: true, events: true },
  });
  const by = peopleByEvent(list, latestRsvps(rows));
  return [
    ...by.events.map(({ event, people }) => `• ${event.title} (${formatDay(dayKey(event.date))}): ${people} người`),
    ...(by.unknown ? [`• Chưa rõ dự lễ nào: ${by.unknown} người`] : []),
  ];
}

const countLines = (c: Counts) => [
  `Sẽ đến: ${c.attending} lượt trả lời, tổng ${c.people} người.`,
  `Chưa chắc: ${c.maybe} · Không đến được: ${c.declined}.`,
  ...(c.guests > 0 ? [`Danh sách khách mời: ${c.guests} khách, còn ${c.noReply} khách chưa trả lời.`] : []),
];

const siteUrl = () => (process.env.SITE_URL ?? "").replace(/\/$/, "");
const FOOTER = `Bạn nhận email này vì là chủ thiệp cưới trên ${SITE_NAME}. Tắt ở Tài khoản → Thông báo, mục "Khách xác nhận tham dự".`;

/** PushLog làm khóa chống gửi trùng cho email (cùng bảng với thông báo đẩy) */
async function claim(userId: string, key: string) {
  const r = await db.pushLog.createMany({ data: [{ userId, key }], skipDuplicates: true });
  return r.count === 1;
}

/**
 * Chạy theo cron buổi tối (/api/cron/nhac-lich?khi=mai, 20:00 giờ VN):
 * - Thiệp có lễ cưới sau 7 ngày hoặc ngày mai: thông báo + email chốt số khách.
 * - Thiệp còn lại có khách trả lời / lời chúc mới trong 24 giờ qua: email tóm tắt trong ngày.
 * Khóa PushLog theo ngày nên cron chạy lại không gửi trùng.
 */
export async function remindWeddings() {
  const today = dayKey(new Date());
  const since = new Date(Date.now() - 24 * 3600_000);
  const cfg = await emailConfig();
  const base = siteUrl();
  let headcounts = 0;
  let digests = 0;

  // 1) Nhắc chốt số khách
  for (const days of [7, 1] as const) {
    const day = addDays(today, days);
    const weddings = await db.wedding.findMany({
      where: { hiddenAt: null, eventDate: { gte: dayStart(day), lt: dayStart(addDays(day, 1)) }, owner: { blockedAt: null } },
      select: { id: true, groomName: true, brideName: true, ownerId: true, ...EVENT_FIELDS, owner: { select: { email: true, pushOff: true } } },
    });
    for (const w of weddings) {
      const c = await countsOf(w.id);
      const when = days === 1 ? "Ngày mai" : "Còn 7 ngày nữa là";
      await notify(
        [w.ownerId],
        "rsvp",
        {
          title: days === 1 ? `💍 Ngày mai là đám cưới! ${c.people} người sẽ đến` : `💍 Còn 7 ngày: ${c.people} người sẽ đến`,
          body: `${c.attending} lượt xác nhận · ${c.maybe} chưa chắc${c.guests ? ` · ${c.noReply} khách chưa trả lời` : ""}`,
          url: `/dashboard/${w.id}#xac-nhan`,
          tag: `headcount-${w.id}`,
        },
        { once: `headcount:${w.id}:${days}` },
      );
      if (cfg && base && !w.owner.pushOff.includes("rsvp") && (await claim(w.ownerId, `headcount-mail:${w.id}:${days}`))) {
        const title = `${when} đám cưới ${coupleOf(w)}: ${c.people} người sẽ đến`;
        const lines = [
          `${when} lễ cưới (${formatDay(dayKey(w.eventDate))}). Đây là số khách đã xác nhận trên thiệp để hai bạn chốt bàn với nhà hàng:`,
          ...countLines(c),
          ...(await eventLines(w)),
          ...(c.noReply > 0 ? ["Hai bạn có thể gửi lại link thiệp cho những khách chưa trả lời ngay trong trang Danh sách khách mời."] : []),
        ];
        await sendEmail(
          {
            to: w.owner.email,
            subject: title,
            html: emailLayout({ title, lines, button: { href: `${base}/dashboard/${w.id}/guests`, label: "Xem danh sách khách" }, footer: FOOTER }),
            text: [title, "", ...lines, "", `${base}/dashboard/${w.id}/guests`].join("\n"),
          },
          cfg,
        )
          .then(() => headcounts++)
          .catch((e) => console.warn("[wedding-notify] email chốt khách lỗi", (e as Error).message));
      }
    }
  }

  // 2) Email tóm tắt trong ngày (bỏ qua thiệp vừa nhận email chốt khách)
  if (cfg && base) {
    const soon = [dayStart(addDays(today, 1)), dayStart(addDays(today, 7))];
    const weddings = await db.wedding.findMany({
      where: {
        hiddenAt: null,
        owner: { blockedAt: null, NOT: { pushOff: { has: "rsvp" } } },
        OR: [{ rsvps: { some: { createdAt: { gte: since } } } }, { wishes: { some: { createdAt: { gte: since } } } }],
      },
      select: { id: true, groomName: true, brideName: true, eventDate: true, ownerId: true, owner: { select: { email: true } } },
      take: 2000,
    });
    for (const w of weddings) {
      if (soon.some((d) => dayKey(d) === dayKey(w.eventDate))) continue;
      if (!(await claim(w.ownerId, `digest:${w.id}:${today}`))) continue;
      const [rsvps, wishes, c] = await Promise.all([
        db.rsvp.findMany({ where: { weddingId: w.id, createdAt: { gte: since } }, orderBy: { createdAt: "asc" }, select: { name: true, attendance: true, guestCount: true }, take: 30 }),
        db.wish.findMany({ where: { weddingId: w.id, createdAt: { gte: since } }, orderBy: { createdAt: "asc" }, select: { name: true, message: true }, take: 10 }),
        countsOf(w.id),
      ]);
      const label = { ATTENDING: "sẽ đến", MAYBE: "chưa chắc", DECLINED: "không đến được" } as const;
      const parts = [rsvps.length ? `${rsvps.length} khách trả lời` : "", wishes.length ? `${wishes.length} lời chúc mới` : ""].filter(Boolean).join(", ");
      const title = `Hôm nay thiệp ${coupleOf(w)} có ${parts}`;
      const lines = [
        ...rsvps.map((r) => `• ${short(r.name, 50)}: ${label[r.attendance]}${r.attendance === "ATTENDING" && r.guestCount > 1 ? ` (${r.guestCount} người)` : ""}`),
        ...wishes.map((x) => `• ${short(x.name, 40)} chúc: “${short(x.message, 160)}”`),
        "Tổng đến nay:",
        ...countLines(c),
      ];
      await sendEmail(
        {
          to: w.owner.email,
          subject: title,
          html: emailLayout({ title, lines, button: { href: `${base}/dashboard/${w.id}#xac-nhan`, label: "Mở trang quản lý thiệp" }, footer: FOOTER }),
          text: [title, "", ...lines, "", `${base}/dashboard/${w.id}`].join("\n"),
        },
        cfg,
      )
        .then(() => digests++)
        .catch((e) => console.warn("[wedding-notify] email tóm tắt lỗi", (e as Error).message));
    }
  }
  return { headcountEmails: headcounts, digestEmails: digests };
}
