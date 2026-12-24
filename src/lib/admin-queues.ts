import "server-only";
import { db } from "./db";
import { orderCutoff } from "./payments";
import { type AdminPermission, type AuthUserLike, hasPermission } from "./permissions";

/**
 * Hàng chờ cần admin xử lý. Một nguồn duy nhất cho số trên menu (layout), trang /admin/inbox và Tổng quan.
 * Mỗi hàng chỉ được đếm khi người xem có quyền tương ứng (nhân viên không thấy số của khu họ không vào được).
 */
export const QUEUES = {
  photos: { label: "Ảnh Khoảnh khắc", hint: "chờ duyệt hoặc bị báo cáo", href: "/admin/moderation", perm: "media:moderate" },
  orders: { label: "Đơn thiệp chờ tiền", hint: "trong 3 ngày gần đây", href: "/admin/orders", perm: "order:read" },
  studioOrders: { label: "Đơn ảnh Studio chờ tiền", hint: "trong 3 ngày gần đây", href: "/admin/orders?ds=studio", perm: "order:read" },
  studioPlanOrders: { label: "Đơn gói Studio chờ tiền", hint: "trong 3 ngày gần đây", href: "/admin/orders?ds=goi-studio", perm: "order:read" },
  letterOrders: { label: "Đơn thư tay chờ tiền", hint: "trong 3 ngày gần đây", href: "/admin/orders?ds=thu-tay", perm: "order:read" },
  payouts: { label: "Thợ chờ nhận tiền", hint: "tiền bán ảnh gốc chưa chuyển", href: "/admin/orders?ds=tra-tho", perm: "payout:manage" },
  blog: { label: "Bài Blog chờ duyệt", hint: "", href: "/admin/blog", perm: "blog:moderate" },
  community: { label: "Bài Cộng đồng bị báo cáo", hint: "", href: "/admin/community", perm: "community:moderate" },
  vendors: { label: "Studio cưới chờ duyệt", hint: "trang mới + yêu cầu nhận trang", href: "/admin/vendors", perm: "vendor:moderate" },
} as const satisfies Record<string, { label: string; hint: string; href: string; perm: AdminPermission }>;

export type QueueKey = keyof typeof QUEUES;
export type QueueCounts = Partial<Record<QueueKey, number>>;

const COUNTERS: Record<QueueKey, () => Promise<number>> = {
  photos: async () => {
    const [pending, reported] = await Promise.all([
      db.photo.count({ where: { shareStatus: "PENDING" } }),
      db.photo.count({ where: { shareStatus: { not: "PENDING" }, reports: { some: { resolvedAt: null } } } }),
    ]);
    return pending + reported;
  },
  orders: () => db.order.count({ where: { status: "PENDING", createdAt: { gt: orderCutoff() } } }),
  studioOrders: () => db.studioOrder.count({ where: { status: "PENDING", createdAt: { gt: orderCutoff() } } }),
  studioPlanOrders: () => db.studioPlanOrder.count({ where: { status: "PENDING", createdAt: { gt: orderCutoff() } } }),
  letterOrders: () => db.letterOrder.count({ where: { status: "PENDING", createdAt: { gt: orderCutoff() } } }),
  payouts: async () => {
    const rows = await db.studioOrder.findMany({
      where: { status: "PAID", payoutAt: null },
      select: { album: { select: { profileId: true } } },
    });
    return new Set(rows.map((r) => r.album.profileId)).size;
  },
  blog: () => db.blogPost.count({ where: { status: "PENDING" } }),
  community: () => db.feedPost.count({ where: { reports: { some: { resolvedAt: null } } } }),
  vendors: async () => {
    const [a, b] = await Promise.all([db.vendor.count({ where: { status: "PENDING" } }), db.vendorClaim.count({ where: { status: "PENDING" } })]);
    return a + b;
  },
};

/** Đếm các hàng chờ người này được xem; hàng không có quyền thì không có trong kết quả */
export async function queueCounts(user: AuthUserLike): Promise<QueueCounts> {
  const keys = (Object.keys(QUEUES) as QueueKey[]).filter((k) => hasPermission(user, QUEUES[k].perm));
  const values = await Promise.all(keys.map((k) => COUNTERS[k]().catch(() => 0)));
  return Object.fromEntries(keys.map((k, i) => [k, values[i]]));
}

export function totalQueued(counts: QueueCounts) {
  return Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
}
