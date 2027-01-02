import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { AppAlbum, AppAlbumDetail, AppBooking, AppClient, AppClientDetail, AppContract, AppContractDetail, AppDebt, AppFinance, AppMe, AppOverview, AppProfile } from "./app-types";
import { addDays, dayKey, dayStart, shiftMonth, timeOf } from "./booking";
import { contractLink } from "./contracts-server";
import { readItems } from "./contracts";
import { activeDomainOf, customAlbumUrl } from "./custom-domain";
import { db } from "./db";
import { judge, shotOrder, unpackQc } from "./photo-qc";
import { lightroomFilter } from "./proofing";
import { signSession } from "./session";
import { siteUrl } from "./site";
import { syncClients } from "./studio-clients";
import { getMyAlbumPicks } from "./studio-dal";
import { loadStudioMoney, moneyByClient, type Debt } from "./studio-finance";
import { byMonth, categoryOf, CLIENT_SOURCES, LEDGER_CATEGORIES } from "./studio-finance-rules";
import { storageLimitOf } from "./studio-tags";

/** Đọc dữ liệu Studio cho app điện thoại. Mọi hàm nhận `profile` đã kiểm tra quyền (appStudio) và luôn lọc theo profileId. */

type Studio = { id: string; username: string };

/** Địa chỉ ảnh hồ sơ kèm đuôi này để app không hiện bản cũ trong bộ nhớ đệm */
export const fileVersion = (key: string) => key.replace(/\.[a-z]+$/, "").slice(-8);

export async function readMe(user: { id: string; name: string | null; email: string }, withToken: boolean): Promise<AppMe> {
  const p = await db.creatorProfile.findUnique({
    where: { userId: user.id },
    select: { id: true, username: true, displayName: true, role: true, isPublic: true, avatarKey: true, storageBytes: true, storageLimitGb: true, studioPlan: true, studioPlanUntil: true },
  });
  const studio: AppProfile | null = p && {
    id: p.id,
    username: p.username,
    displayName: p.displayName,
    role: p.role,
    isPublic: p.isPublic,
    avatarVersion: p.avatarKey && fileVersion(p.avatarKey),
    publicUrl: `${siteUrl()}/studio/${p.username}`,
    storage: { used: Number(p.storageBytes), limit: Number(storageLimitOf(p)) },
  };
  // Mỗi lần mở app đổi khóa mới 30 ngày: dùng đều thì không phải đăng nhập lại
  return { ...(withToken && { token: await signSession(user.id) }), name: user.name || user.email.split("@")[0], email: user.email, studio };
}

/* ───────── Lịch ───────── */

/** Ảnh bìa: ảnh đầu tiên không bị ẩn của album mới nhất */
const FIRST_PHOTO = { where: { hiddenAt: null }, orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }], take: 1, select: { id: true } } satisfies Prisma.StudioAlbum$itemsArgs;
const CLIENT_COVER = { select: { albums: { where: { items: { some: { hiddenAt: null } } }, orderBy: { createdAt: "desc" }, take: 1, select: { items: FIRST_PHOTO } } } } satisfies Prisma.StudioClientDefaultArgs;

const BOOKING_SELECT = {
  id: true, status: true, isBlock: true, title: true, service: true, clientId: true, clientName: true, clientPhone: true, clientNote: true, location: true, note: true,
  startAt: true, endAt: true, allDay: true, priceVnd: true, depositVnd: true, depositPaid: true,
  contract: { select: { id: true } },
  client: CLIENT_COVER,
} satisfies Prisma.StudioBookingSelect;

function toBooking({ startAt, endAt, contract, client, ...b }: Prisma.StudioBookingGetPayload<{ select: typeof BOOKING_SELECT }>): AppBooking {
  return {
    ...b,
    day: dayKey(startAt),
    endDay: dayKey(new Date(endAt.getTime() - 1)),
    start: timeOf(startAt),
    end: timeOf(endAt),
    contractId: contract?.id ?? null,
    coverId: client?.albums[0]?.items[0]?.id ?? null,
  };
}

export async function readBookings(profile: Studio, where: Prisma.StudioBookingWhereInput, take = 500) {
  const rows = await db.studioBooking.findMany({ where: { AND: [where, { profileId: profile.id }] }, orderBy: { startAt: "asc" }, take, select: BOOKING_SELECT });
  return rows.map(toBooking);
}

/** Lịch chạm tới khoảng ngày [from, to] */
export const bookingsBetween = (profile: Studio, from: string, to: string) =>
  readBookings(profile, { status: { not: "CANCELLED" }, startAt: { lt: dayStart(addDays(to, 1)) }, endAt: { gt: dayStart(from) } });

/* ───────── Album ───────── */

const ALBUM_SELECT = {
  id: true, slug: true, title: true, visibility: true, viewCount: true, allowProofing: true, createdAt: true,
  _count: { select: { items: true, pickSubmits: true } },
  items: { ...FIRST_PHOTO, take: 3 },
} satisfies Prisma.StudioAlbumSelect;

async function albumLinker(profile: Studio) {
  const host = await activeDomainOf(profile.id);
  return (slug: string) => (host ? customAlbumUrl(host, profile.username, slug) : `${siteUrl()}/studio/${profile.username}/${slug}`);
}

const toAlbum = (a: Prisma.StudioAlbumGetPayload<{ select: typeof ALBUM_SELECT }>, link: (slug: string) => string): AppAlbum => ({
  id: a.id,
  title: a.title,
  visibility: a.visibility,
  link: link(a.slug),
  day: dayKey(a.createdAt),
  count: a._count.items,
  viewCount: a.viewCount,
  coverIds: a.items.map((i) => i.id),
  allowProofing: a.allowProofing,
  submitted: a._count.pickSubmits,
});

export async function readAlbums(profile: Studio, where: Prisma.StudioAlbumWhereInput = {}) {
  const [rows, link] = await Promise.all([db.studioAlbum.findMany({ where: { AND: [where, { profileId: profile.id }] }, orderBy: { createdAt: "desc" }, select: ALBUM_SELECT }), albumLinker(profile)]);
  return rows.map((a) => toAlbum(a, link));
}

export async function readAlbum(profile: Studio, id: string): Promise<AppAlbumDetail | null> {
  const [a, guests, link] = await Promise.all([
    db.studioAlbum.findFirst({
      where: { id, profileId: profile.id },
      select: {
        ...ALBUM_SELECT,
        pickLimit: true,
        allowDownload: true,
        watermarkPreview: true,
        allowPrints: true,
        unlockPriceVnd: true,
        items: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, width: true, height: true, fileName: true, hiddenAt: true, qcFlags: true, qcMetrics: true } },
      },
    }),
    getMyAlbumPicks(id),
    albumLinker(profile),
  ]);
  if (!a) return null;
  const visible = a.items.filter((i) => !i.hiddenAt);
  // Cùng cách tính với khung "Ảnh giống nhau" trên web, từ số đo web đã lưu; ảnh đã ẩn thì nhóm coi như đã lọc
  const measured = shotOrder(visible).flatMap((i) => {
    const qc = unpackQc(i.qcMetrics);
    return qc ? [{ id: i.id, ...qc }] : [];
  });
  return {
    ...toAlbum({ ...a, items: visible.slice(0, 3) }, link),
    pickLimit: a.pickLimit,
    allowDownload: a.allowDownload,
    watermarkPreview: a.watermarkPreview,
    allowPrints: a.allowPrints,
    unlockPriceVnd: a.unlockPriceVnd,
    photos: a.items.map((i) => ({ id: i.id, width: i.width, height: i.height, fileName: i.fileName, hidden: !!i.hiddenAt, flags: i.qcFlags })),
    guests: guests.map((g) => ({
      visitorId: g.visitorId,
      name: g.guestName,
      submitted: !!g.submittedAt,
      picks: g.picks.map((p) => ({ photoId: p.media.id, fileName: p.media.fileName, note: p.note, tags: p.tags })),
      lightroom: lightroomFilter(g.picks.map((p) => ({ fileName: p.media.fileName, fallback: p.media.id }))),
    })),
    groups: judge(measured).groups,
  };
}

/* ───────── Hợp đồng ───────── */

const CONTRACT_SELECT = {
  id: true, number: true, title: true, status: true, clientId: true, clientName: true, totalVnd: true, viewedAt: true,
  payments: { orderBy: { sortOrder: "asc" }, select: { id: true, label: true, amountVnd: true, dueDate: true, paidAt: true } },
} satisfies Prisma.StudioContractSelect;

const toContract = (c: Prisma.StudioContractGetPayload<{ select: typeof CONTRACT_SELECT }>): AppContract => ({
  id: c.id,
  number: c.number,
  title: c.title,
  status: c.status,
  clientId: c.clientId,
  clientName: c.clientName,
  totalVnd: c.totalVnd,
  paidVnd: c.payments.reduce((s, p) => s + (p.paidAt ? p.amountVnd : 0), 0),
  viewed: !!c.viewedAt,
});

export async function readContracts(profile: Studio, where: Prisma.StudioContractWhereInput = {}) {
  const rows = await db.studioContract.findMany({ where: { AND: [where, { profileId: profile.id }] }, orderBy: { createdAt: "desc" }, take: 500, select: CONTRACT_SELECT });
  return rows.map(toContract);
}

export async function readContract(profile: Studio, id: string): Promise<AppContractDetail | null> {
  const c = await db.studioContract.findFirst({
    where: { id, profileId: profile.id },
    select: { ...CONTRACT_SELECT, token: true, clientPhone: true, workDate: true, workDateText: true, location: true, signedName: true, signedAt: true, signature: true, items: true, discountVnd: true },
  });
  if (!c) return null;
  return {
    ...toContract(c),
    link: contractLink(c.token),
    clientPhone: c.clientPhone,
    workDate: c.workDateText ?? (c.workDate ? dayKey(c.workDate) : null),
    location: c.location,
    signedName: c.signedName,
    signedDay: c.signedAt ? dayKey(c.signedAt) : null,
    signature: c.signature,
    items: readItems(c.items),
    discountVnd: c.discountVnd,
    payments: c.payments.map((p) => ({ id: p.id, label: p.label, amountVnd: p.amountVnd, due: p.dueDate ? dayKey(p.dueDate) : null, paidDay: p.paidAt ? dayKey(p.paidAt) : null })),
  };
}

/* ───────── Khách hàng ───────── */

export async function readClients(profile: Studio): Promise<AppClient[]> {
  await syncClients(profile.id);
  const today = dayStart(dayKey(new Date()));
  const [rows, money] = await Promise.all([
    db.studioClient.findMany({
      where: { profileId: profile.id },
      orderBy: { updatedAt: "desc" },
      take: 2000,
      select: {
        id: true, name: true, phone: true,
        _count: { select: { bookings: true, contracts: true } },
        bookings: { where: { status: "CONFIRMED", startAt: { gte: today } }, orderBy: { startAt: "asc" }, take: 1, select: { startAt: true } },
        ...CLIENT_COVER.select,
      },
    }),
    loadStudioMoney(profile.id),
  ]);
  const by = moneyByClient(money.entries, money.debts);
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    bookings: c._count.bookings,
    contracts: c._count.contracts,
    owed: by.get(c.id)?.owed ?? 0,
    coverId: c.albums[0]?.items[0]?.id ?? null,
    nextDay: c.bookings[0] ? dayKey(c.bookings[0].startAt) : null,
  }));
}

export async function readClient(profile: Studio, id: string): Promise<AppClientDetail | null> {
  const c = await db.studioClient.findFirst({ where: { id, profileId: profile.id }, select: { id: true, name: true, phone: true, email: true, address: true, source: true, note: true } });
  if (!c) return null;
  const [bookings, contracts, albums, money] = await Promise.all([
    readBookings(profile, { clientId: id }),
    readContracts(profile, { clientId: id }),
    readAlbums(profile, { clientId: id }),
    loadStudioMoney(profile.id),
  ]);
  const m = moneyByClient(money.entries, money.debts).get(id);
  const source = CLIENT_SOURCES.find((s) => s.key === c.source);
  const today = dayKey(new Date());
  return {
    ...c,
    source: source ? { vi: source.label, en: source.en } : null,
    sourceKey: source?.key ?? null,
    coverId: albums.find((a) => a.coverIds.length)?.coverIds[0] ?? null,
    nextDay: bookings.find((b) => b.status === "CONFIRMED" && b.day >= today)?.day ?? null,
    owed: m?.owed ?? 0,
    paid: m?.paid ?? 0,
    bookings,
    contracts,
    albums,
  };
}

/* ───────── Thu chi ───────── */

const toDebt = (d: Debt): AppDebt => ({
  id: d.id,
  source: d.source,
  amount: d.amount,
  label: d.label,
  due: d.due,
  clientName: d.clientName,
  contractId: d.source === "payment" ? (d.href.split("/").pop() ?? null) : null,
  bookingId: d.source === "booking" ? d.id : null,
  printId: d.source === "print" ? (d.href.split("/").pop() ?? null) : null,
});

const CATEGORIES: AppFinance["categories"] = {
  in: LEDGER_CATEGORIES.in.map((c) => ({ key: c.key, vi: c.label, en: c.en })),
  out: LEDGER_CATEGORIES.out.map((c) => ({ key: c.key, vi: c.label, en: c.en })),
};

export async function readFinance(profile: Studio, month: string): Promise<AppFinance> {
  const { entries, debts } = await loadStudioMoney(profile.id);
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5));
  return {
    month,
    months: byMonth(entries, months).map((m) => ({ month: m.month, in: m.in, out: m.out })),
    entries: entries
      .filter((e) => e.month === month)
      .map((e) => {
        const cat = e.source === "ledger" && e.category ? categoryOf(e.kind, e.category) : null;
        return { id: e.id, kind: e.kind, amount: e.amount, day: e.day, label: e.label, category: cat && { vi: cat.label, en: cat.en }, clientName: e.client?.name ?? null, canDelete: e.source === "ledger" };
      }),
    debts: debts.map(toDebt),
    categories: CATEGORIES,
  };
}

/* ───────── Hôm nay ───────── */

export async function readOverview(profile: Studio): Promise<AppOverview> {
  const today = dayKey(new Date());
  const [todayRows, next, requests, submits, prints, unsigned, money] = await Promise.all([
    bookingsBetween(profile, today, today),
    readBookings(profile, { status: "CONFIRMED", isBlock: false, startAt: { gte: dayStart(addDays(today, 1)) } }, 1),
    readBookings(profile, { status: "REQUEST", endAt: { gt: dayStart(today) } }, 20),
    db.studioPickSubmit.findMany({
      where: { album: { profileId: profile.id }, submittedAt: { gte: dayStart(addDays(today, -30)) } },
      orderBy: { submittedAt: "desc" },
      take: 10,
      select: { guestName: true, count: true, album: { select: { id: true, title: true, items: FIRST_PHOTO } } },
    }),
    db.studioPrintOrder.findMany({ where: { profileId: profile.id, status: "NEW" }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, customerName: true, totalVnd: true } }),
    readContracts(profile, { status: "SENT" }),
    loadStudioMoney(profile.id),
  ]);
  const debts = money.debts.map(toDebt);
  const overdue = debts.filter((d) => d.due && d.due < today);
  const sum = (l: AppDebt[]) => l.reduce((s, d) => s + d.amount, 0);
  const [month] = byMonth(money.entries, [today.slice(0, 7)]);
  return {
    today,
    todayBookings: todayRows.filter((b) => b.status !== "REQUEST"),
    next: next[0] ?? null,
    requests,
    picks: submits.map((s) => ({ albumId: s.album.id, title: s.album.title, guest: s.guestName, count: s.count, coverId: s.album.items[0]?.id ?? null })),
    prints,
    unsigned: unsigned.slice(0, 10),
    overdue,
    money: { month: month.month, in: month.in, out: month.out, overdue: sum(overdue), upcoming: sum(debts) - sum(overdue) },
  };
}
