import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";

/** Tag cache của trang Khoảnh khắc: đổi trạng thái chia sẻ, duyệt, ẩn... phải updateTag(MOMENTS_TAG) */
export const MOMENTS_TAG = "moments";
export const MOMENTS_PAGE_SIZE = 30;

export type MomentSort = "moi" | "noi-bat";

/**
 * Ảnh công khai đã duyệt cho trang /moments. Chỉ lấy ảnh của thiệp chưa bị ẩn và
 * chủ thiệp chưa bị khóa. Số tim trong cache có thể trễ vài phút; nút tim tự cập nhật số mới.
 */
export async function getMoments(sort: MomentSort, page: number) {
  "use cache";
  cacheTag(MOMENTS_TAG);
  cacheLife("minutes");

  const where = { shareStatus: "APPROVED", wedding: { hiddenAt: null, owner: { blockedAt: null } } } as const;
  if (sort === "noi-bat") return weeklyMoments(where, page);
  const rows = await db.photo.findMany({
    where,
    orderBy: [{ sharedAt: "desc" }],
    skip: (page - 1) * MOMENTS_PAGE_SIZE,
    take: MOMENTS_PAGE_SIZE + 1,
    select: {
      id: true,
      storageKey: true,
      width: true,
      height: true,
      likeCount: true,
      wedding: { select: { groomName: true, brideName: true, templateId: true } },
    },
  });
  return { items: rows.slice(0, MOMENTS_PAGE_SIZE), hasMore: rows.length > MOMENTS_PAGE_SIZE };
}

export async function getMomentStats() {
  "use cache";
  cacheTag(MOMENTS_TAG);
  cacheLife("minutes");
  const [photos, couples] = await Promise.all([
    db.photo.count({ where: { shareStatus: "APPROVED", wedding: { hiddenAt: null, owner: { blockedAt: null } } } }),
    db.wedding.count({ where: { hiddenAt: null, photos: { some: { shareStatus: "APPROVED" } } } }),
  ]);
  return { photos, couples };
}

const MOMENT_SELECT = {
  id: true,
  storageKey: true,
  width: true,
  height: true,
  likeCount: true,
  wedding: { select: { groomName: true, brideName: true, templateId: true } },
} as const;

/**
 * "Nổi bật tuần": ảnh được thả tim nhiều nhất trong 7 ngày gần nhất đứng trước, sau đó tới ảnh nhiều tim nhất
 * từ trước tới nay rồi ảnh mới chia sẻ. Ảnh cũ không chiếm đầu trang mãi mà ảnh mới được thích nhanh sẽ lên.
 */
async function weeklyMoments(where: Prisma.PhotoWhereInput, page: number) {
  const since = new Date(Date.now() - 7 * 86_400_000);
  const [week, candidates] = await Promise.all([
    db.photoLike.groupBy({ by: ["photoId"], where: { createdAt: { gte: since }, photo: where }, _count: { _all: true } }),
    db.photo.findMany({ where, select: { id: true, likeCount: true, sharedAt: true }, orderBy: [{ likeCount: "desc" }, { sharedAt: "desc" }], take: 1500 }),
  ]);
  const weekOf = new Map(week.map((r) => [r.photoId, r._count._all]));
  const ordered = candidates
    .sort((a, b) => (weekOf.get(b.id) ?? 0) - (weekOf.get(a.id) ?? 0) || b.likeCount - a.likeCount || (b.sharedAt?.getTime() ?? 0) - (a.sharedAt?.getTime() ?? 0))
    .map((c) => c.id);
  const ids = ordered.slice((page - 1) * MOMENTS_PAGE_SIZE, page * MOMENTS_PAGE_SIZE);
  const rows = await db.photo.findMany({ where: { id: { in: ids } }, select: MOMENT_SELECT });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return { items: ids.map((id) => byId.get(id)).filter((r) => !!r), hasMore: ordered.length > page * MOMENTS_PAGE_SIZE };
}
