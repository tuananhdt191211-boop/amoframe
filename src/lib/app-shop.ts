import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { AppPrintDetail, AppPrintOrder, AppPrintProduct, AppPrints, AppReview, AppReviews } from "./app-types";
import { dayKey } from "./booking";
import { db } from "./db";
import { lightroomFilter } from "./proofing";
import { siteUrl } from "./site";
import { reviewPath, summarize } from "./studio-review-rules";
import { PRINT_FLOW, PRINT_KINDS, PRINT_STATUS, isPrintKind, labList, nextPrintStatus, printOrderMessage, printStatusOf } from "./studio-print-rules";
import { printPath } from "./studio-prints";

/** Đơn in ảnh và đánh giá cho app Amoframe Studio. Mọi hàm nhận `profile` đã kiểm tra quyền và luôn lọc theo profileId */

type Studio = { id: string; username: string; displayName: string };

const ORDER_SELECT = {
  id: true, code: true, customerName: true, status: true, totalVnd: true, paidAt: true, createdAt: true,
  album: { select: { id: true, title: true, slug: true } },
  items: { orderBy: { sortOrder: "asc" }, select: { id: true, name: true, kind: true, qty: true, unitPriceVnd: true, mediaIds: true, fileNames: true } },
} satisfies Prisma.StudioPrintOrderSelect;

const label = (s: { label: string; en: string }) => ({ vi: s.label, en: s.en });

const toOrder = (o: Prisma.StudioPrintOrderGetPayload<{ select: typeof ORDER_SELECT }>, alive: ReadonlySet<string>): AppPrintOrder => ({
  id: o.id,
  code: o.code,
  customerName: o.customerName,
  day: dayKey(o.createdAt),
  status: o.status,
  statusLabel: label(printStatusOf(o.status)),
  totalVnd: o.totalVnd,
  paid: !!o.paidAt,
  photos: o.items.reduce((n, i) => n + i.mediaIds.length * (i.kind === "album" ? 1 : i.qty), 0),
  albumTitle: o.album?.title ?? null,
  coverId: o.items.flatMap((i) => i.mediaIds).find((m) => alive.has(m)) ?? null,
});

/** Ảnh trong đơn còn tồn tại (thợ có thể đã xóa ảnh khỏi album) */
async function aliveMedia(profileId: string, ids: string[]) {
  const rows = await db.studioMedia.findMany({ where: { id: { in: [...new Set(ids)] }, album: { profileId } }, select: { id: true } });
  return new Set(rows.map((m) => m.id));
}

export async function readPrints(profile: Studio): Promise<AppPrints> {
  const [orders, products, settings] = await Promise.all([
    db.studioPrintOrder.findMany({ where: { profileId: profile.id }, orderBy: { createdAt: "desc" }, take: 200, select: ORDER_SELECT }),
    db.studioPrintProduct.findMany({ where: { profileId: profile.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.creatorProfile.findUniqueOrThrow({ where: { id: profile.id }, select: { printShipVnd: true, printPickup: true, printNote: true, _count: { select: { albums: { where: { allowPrints: true } } } } } }),
  ]);
  const alive = await aliveMedia(profile.id, orders.flatMap((o) => o.items[0]?.mediaIds.slice(0, 1) ?? []));
  return {
    orders: orders.map((o) => toOrder(o, alive)),
    products: products.map((p): AppPrintProduct => ({ id: p.id, kind: isPrintKind(p.kind) ? p.kind : "print", name: p.name, size: p.size ?? "", priceVnd: p.priceVnd, minPhotos: p.minPhotos, maxPhotos: p.maxPhotos, note: p.note ?? "", active: p.active })),
    kinds: PRINT_KINDS.map((k) => ({ key: k.key, ...label(k) })),
    settings: { shipVnd: settings.printShipVnd, pickup: settings.printPickup, note: settings.printNote ?? "" },
    printAlbums: settings._count.albums,
  };
}

export async function readPrint(profile: Studio, id: string): Promise<AppPrintDetail | null> {
  const o = await db.studioPrintOrder.findFirst({
    where: { id, profileId: profile.id },
    select: { ...ORDER_SELECT, phone: true, address: true, delivery: true, shipVnd: true, note: true, clientId: true, token: true },
  });
  if (!o) return null;
  const alive = await aliveMedia(profile.id, o.items.flatMap((i) => i.mediaIds));
  const files = o.items.flatMap((i) => i.mediaIds.map((m, n) => ({ fileName: i.fileNames[n] ?? null, fallback: m })));
  const link = o.album ? `${siteUrl()}${printPath(profile.username, o.album.slug, o.token)}` : null;
  const step = PRINT_FLOW.findIndex((s) => s === o.status);
  const next = nextPrintStatus(o.status);
  const named = (s: keyof typeof PRINT_STATUS) => ({ status: s, ...label(PRINT_STATUS[s]) });
  return {
    ...toOrder(o, alive),
    phone: o.phone,
    address: o.address,
    ship: o.delivery === "ship",
    shipVnd: o.shipVnd,
    note: o.note,
    paidDay: o.paidAt ? dayKey(o.paidAt) : null,
    clientId: o.clientId,
    albumId: o.album?.id ?? null,
    items: o.items.map((i) => ({ id: i.id, name: i.name, qty: i.qty, amountVnd: i.unitPriceVnd * i.qty, photos: i.mediaIds.map((m, n) => ({ photoId: alive.has(m) ? m : null, fileName: i.fileNames[n] ?? "" })) })),
    next: next && named(next),
    flow: PRINT_FLOW.map((s, i) => ({ ...named(s), reached: i <= step })),
    lab: labList(o.items),
    lightroom: lightroomFilter([...new Map(files.map((f) => [f.fileName ?? f.fallback, f])).values()]),
    message: printOrderMessage(profile.displayName, o, link),
    link,
  };
}

export async function readReviews(profile: Studio): Promise<AppReviews> {
  const [rows, albums] = await Promise.all([
    db.studioReview.findMany({
      where: { profileId: profile.id },
      orderBy: [{ submittedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }],
      take: 500,
      select: { id: true, token: true, clientName: true, rating: true, body: true, submittedAt: true, hiddenAt: true, reply: true, createdAt: true, album: { select: { title: true } } },
    }),
    db.studioAlbum.findMany({ where: { profileId: profile.id }, orderBy: { createdAt: "desc" }, take: 200, select: { id: true, title: true } }),
  ]);
  const view = (r: (typeof rows)[number]): AppReview => ({
    id: r.id,
    clientName: r.clientName,
    albumTitle: r.album?.title ?? null,
    day: dayKey(r.submittedAt ?? r.createdAt),
    link: `${siteUrl()}${reviewPath(r.token)}`,
    rating: r.submittedAt ? (r.rating ?? 0) : null,
    body: r.body,
    hidden: !!r.hiddenAt,
    reply: r.reply,
  });
  return {
    ...summarize(rows.flatMap((r) => (r.submittedAt && !r.hiddenAt && r.rating ? [r.rating] : []))),
    invites: rows.filter((r) => !r.submittedAt).map(view),
    reviews: rows.filter((r) => r.submittedAt).map(view),
    albums,
  };
}
