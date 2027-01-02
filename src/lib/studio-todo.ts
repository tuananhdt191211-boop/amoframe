import "server-only";
import type { IconName } from "@/components/MenuIcon";
import { addDays, dayKey, dayStart, formatVnd, timeOf } from "./booking";
import { db } from "./db";
import { loadStudioMoney } from "./studio-finance";

/** Việc đang chờ thợ, gom từ lịch, hợp đồng, album, đơn in, công nợ. Việc gấp đứng trước */
export type Todo = { key: string; icon: IconName; vi: string; en: string; href: string; urgent?: boolean };

const WAIT = 3 * 86_400_000;

export async function studioTodos(profileId: string, now = new Date()): Promise<Todo[]> {
  const today = dayKey(now);
  const tomorrow = addDays(today, 1);
  const [upcoming, requests, moves, past, unsigned, prints, picks, expiring, unsorted, money] = await Promise.all([
    db.studioBooking.findMany({
      where: { profileId, isBlock: false, status: "CONFIRMED", startAt: { lt: dayStart(addDays(today, 2)) }, endAt: { gt: now } },
      orderBy: { startAt: "asc" },
      take: 6,
      select: { id: true, title: true, startAt: true, allDay: true, clientConfirmedAt: true },
    }),
    db.studioBooking.count({ where: { profileId, status: "REQUEST", endAt: { gt: now } } }),
    db.studioBooking.count({ where: { profileId, rescheduleAt: { not: null }, status: { in: ["REQUEST", "CONFIRMED"] }, endAt: { gt: now } } }),
    db.studioBooking.findMany({ where: { profileId, isBlock: false, status: "CONFIRMED", endAt: { lt: now, gt: new Date(+now - 60 * 86_400_000) } }, orderBy: { startAt: "desc" }, select: { title: true, startAt: true } }),
    db.studioContract.findMany({ where: { profileId, status: "SENT", sentAt: { lt: new Date(+now - WAIT) } }, orderBy: { sentAt: "asc" }, select: { id: true, clientName: true } }),
    db.studioPrintOrder.count({ where: { profileId, status: "NEW" } }),
    db.studioPickSubmit.findMany({ where: { album: { profileId }, submittedAt: { gt: new Date(+now - 7 * 86_400_000) } }, orderBy: { submittedAt: "desc" }, take: 3, select: { id: true, guestName: true, count: true, album: { select: { id: true, title: true } } } }),
    db.studioAlbum.findMany({ where: { profileId, visibility: "PASSCODE", expiresAt: { gt: now, lt: new Date(+now + 7 * 86_400_000) } }, orderBy: { expiresAt: "asc" }, take: 3, select: { id: true, title: true, expiresAt: true } }),
    db.studioAlbum.findMany({ where: { profileId, visibility: { not: "PRIVATE" }, photoOrder: "NEW", createdAt: { gt: new Date(+now - 30 * 86_400_000) }, items: { some: { metadata: { path: ["takenAt"], string_contains: "T" } } } }, orderBy: { createdAt: "desc" }, take: 1, select: { id: true, title: true } }),
    loadStudioMoney(profileId),
  ]);
  const overdue = money.debts.filter((d) => d.due && d.due < today);
  const out: Todo[] = [];
  const calendar = (day: string) => `/dashboard/studio/calendar?thang=${day.slice(0, 7)}&ngay=${day}#chi-tiet`;

  for (const b of upcoming) {
    const day = dayKey(b.startAt);
    const isToday = day <= today;
    const at = b.allDay ? "" : ` ${timeOf(b.startAt)}`;
    const ok = b.clientConfirmedAt ? null : true;
    out.push({
      key: `b${b.id}`,
      icon: "camera",
      vi: `${isToday ? "Hôm nay" : "Ngày mai"}${at}: ${b.title}${!isToday && ok ? " (khách chưa bấm hẹn có mặt)" : ""}`,
      en: `${isToday ? "Today" : "Tomorrow"}${at}: ${b.title}${!isToday && ok ? " (client has not confirmed)" : ""}`,
      href: calendar(isToday ? today : tomorrow),
      urgent: true,
    });
  }
  if (requests) out.push({ key: "req", icon: "calendar", vi: `${requests} yêu cầu đặt lịch chờ trả lời`, en: `Booking requests waiting: ${requests}`, href: "/dashboard/studio/calendar", urgent: true });
  if (moves) out.push({ key: "move", icon: "calendar", vi: `${moves} khách xin dời lịch`, en: `${moves} clients asked to reschedule`, href: "/dashboard/studio/calendar?xem=ds", urgent: true });
  if (prints) out.push({ key: "print", icon: "printer", vi: `${prints} đơn in mới`, en: `${prints} new print orders`, href: "/dashboard/studio/prints", urgent: true });
  for (const p of picks)
    out.push({ key: `p${p.id}`, icon: "check", vi: `${p.guestName} đã chốt ${p.count} ảnh ở “${p.album.title}”`, en: `${p.guestName} sent ${p.count} picks in “${p.album.title}”`, href: `/dashboard/studio/${p.album.id}#anh-khach-chon` });
  if (overdue.length) {
    const sum = formatVnd(overdue.reduce((n, d) => n + d.amount, 0));
    out.push({ key: "debt", icon: "wallet", vi: `${overdue.length} khoản quá hạn thu, tổng ${sum}`, en: `Overdue payments: ${overdue.length}, ${sum} in total`, href: "/dashboard/studio/finance" });
  }
  if (unsigned.length) {
    const c = unsigned[0];
    out.push({
      key: "sign",
      icon: "contract",
      vi: unsigned.length === 1 ? `${c.clientName} chưa ký hợp đồng gửi hơn 3 ngày` : `${unsigned.length} hợp đồng gửi hơn 3 ngày chưa ký`,
      en: unsigned.length === 1 ? `${c.clientName} has not signed a contract sent 3+ days ago` : `${unsigned.length} contracts unsigned after 3+ days`,
      href: unsigned.length === 1 ? `/dashboard/studio/contracts/${c.id}` : "/dashboard/studio/contracts",
    });
  }
  for (const a of expiring) {
    const n = Math.ceil((+a.expiresAt! - +now) / 86_400_000);
    out.push({ key: `e${a.id}`, icon: "clock", vi: `Album “${a.title}” đóng sau ${n} ngày`, en: `Album “${a.title}” closes in ${n} days`, href: `/dashboard/studio/${a.id}#cai-dat` });
  }
  if (past.length)
    out.push({
      key: "past",
      icon: "calendar",
      vi: past.length === 1 ? `Đánh dấu đã xong: ${past[0].title}` : `${past.length} lịch đã qua chưa đánh dấu xong`,
      en: past.length === 1 ? `Mark as done: ${past[0].title}` : `${past.length} past bookings not marked as done`,
      href: calendar(dayKey(past[0].startAt)),
    });
  if (unsorted[0]) out.push({ key: "sort", icon: "image", vi: `Album “${unsorted[0].title}” đang hiện ngược buổi chụp, xếp lại theo giờ chụp`, en: `“${unsorted[0].title}” runs backwards; sort it by capture time`, href: `/dashboard/studio/${unsorted[0].id}#anh` });
  return out.sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent)).slice(0, 10);
}
