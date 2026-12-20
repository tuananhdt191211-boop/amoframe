import "server-only";
import { latestRsvps } from "@/lib/rsvp";
import { db } from "./db";
import { dayKey, dayStart } from "./booking";
import { creatorWeekStats } from "./trending";

/**
 * Dữ liệu trang chủ cá nhân (/home, proxy đổi "/" sang đây khi có cookie phiên):
 * thiệp cưới gần nhất kèm số liệu khách, và việc của Studio trong hai ngày tới. Đọc theo người dùng, không cache.
 */

const DAY = 86_400_000;

/** Số ngày (theo giờ Việt Nam) từ hôm nay tới ngày cưới; âm = đã qua */
export function daysUntil(date: Date) {
  return Math.round((dayStart(dayKey(date)).getTime() - dayStart(dayKey(new Date())).getTime()) / DAY);
}

export async function getWeddingHome(userId: string) {
  const weddings = await db.wedding.findMany({
    where: { ownerId: userId },
    orderBy: { eventDate: "asc" },
    select: { id: true, slug: true, groomName: true, brideName: true, eventDate: true, plan: true, hiddenAt: true, createdAt: true },
  });
  if (!weddings.length) return null;
  const today = dayStart(dayKey(new Date()));
  // Thiệp chính: lễ sắp tới gần nhất, hết thì thiệp vừa cưới gần nhất
  const focus = weddings.find((w) => w.eventDate >= today) ?? weddings.at(-1)!;
  const weekAgo = new Date(Date.now() - 7 * DAY);
  const [guests, sent, opened, allRsvps, newRsvps, wishes, newWishes, photos, tracks, cover] = await Promise.all([
    db.guest.count({ where: { weddingId: focus.id } }),
    db.guest.count({ where: { weddingId: focus.id, sentAt: { not: null } } }),
    db.guest.count({ where: { weddingId: focus.id, openedAt: { not: null } } }),
    db.rsvp.findMany({ where: { weddingId: focus.id }, select: { guestId: true, phone: true, name: true, createdAt: true, attendance: true, guestCount: true } }),
    db.rsvp.count({ where: { weddingId: focus.id, createdAt: { gte: weekAgo } } }),
    db.wish.findMany({ where: { weddingId: focus.id, hidden: false }, orderBy: { createdAt: "desc" }, take: 2, select: { id: true, name: true, message: true, createdAt: true } }),
    db.wish.count({ where: { weddingId: focus.id, hidden: false, createdAt: { gte: weekAgo } } }),
    db.photo.count({ where: { weddingId: focus.id } }),
    db.weddingTrack.count({ where: { weddingId: focus.id } }),
    // Ảnh đầu album làm nền thẻ thiệp ở trang chủ cá nhân
    db.photo.findFirst({ where: { weddingId: focus.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { storageKey: true } }),
  ]);
  // Mỗi khách một câu trả lời (gộp các lần gửi lại)
  const answers = latestRsvps(allRsvps);
  return {
    focus,
    others: weddings.filter((w) => w.id !== focus.id),
    days: daysUntil(focus.eventDate),
    cover: cover?.storageKey ?? null,
    stats: {
      guests,
      sent,
      opened,
      attending: answers.filter((r) => r.attendance === "ATTENDING").length,
      people: answers.reduce((n, r) => n + (r.attendance === "ATTENDING" ? r.guestCount : 0), 0),
      declined: answers.filter((r) => r.attendance === "DECLINED").length,
      newRsvps,
      newWishes,
      photos,
      tracks,
    },
    wishes,
  };
}

export async function getStudioHome(userId: string) {
  const profile = await db.creatorProfile.findUnique({
    where: { userId },
    select: { id: true, username: true, displayName: true, role: true, isPublic: true, _count: { select: { albums: true } } },
  });
  if (!profile) return null;
  if (profile.role === "CLIENT") return { profile, creator: null };

  const now = new Date();
  const todayKey = dayKey(now);
  const start = dayStart(todayKey);
  const end = new Date(start.getTime() + 2 * DAY);
  const recent = new Date(now.getTime() - 14 * DAY);
  const [bookings, requests, picks, signed, due, week] = await Promise.all([
    db.studioBooking.findMany({
      where: { profileId: profile.id, status: "CONFIRMED", startAt: { lt: end }, endAt: { gt: start } },
      orderBy: { startAt: "asc" },
      take: 8,
      select: { id: true, title: true, isBlock: true, clientName: true, service: true, location: true, startAt: true, endAt: true, allDay: true },
    }),
    db.studioBooking.count({ where: { profileId: profile.id, status: "REQUEST", endAt: { gt: now } } }),
    db.studioPickSubmit.findMany({
      where: { album: { profileId: profile.id }, submittedAt: { gte: recent } },
      orderBy: { submittedAt: "desc" },
      take: 4,
      select: { id: true, guestName: true, count: true, submittedAt: true, album: { select: { id: true, title: true } } },
    }),
    db.studioContract.findMany({
      where: { profileId: profile.id, status: "SIGNED", signedAt: { gte: recent } },
      orderBy: { signedAt: "desc" },
      take: 3,
      select: { id: true, number: true, clientName: true, signedAt: true },
    }),
    db.studioPayment.findMany({
      where: { paidAt: null, dueDate: { lte: new Date(start.getTime() + 8 * DAY) }, contract: { profileId: profile.id, status: { in: ["SENT", "SIGNED"] } } },
      orderBy: { dueDate: "asc" },
      take: 4,
      select: { id: true, label: true, amountVnd: true, dueDate: true, contract: { select: { id: true, number: true, clientName: true } } },
    }),
    creatorWeekStats(profile.id),
  ]);
  return { profile, creator: { todayKey, bookings, requests, picks, signed, due, week } };
}
