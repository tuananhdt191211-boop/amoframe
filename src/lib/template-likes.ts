import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";

/**
 * Thả tim (bình chọn) mẫu thiệp ở thư viện mẫu, không cần đăng nhập.
 * Mỗi trình duyệt có một mã ngẫu nhiên trong cookie httpOnly `vid` (dùng chung với lượt thích ở Khoảnh khắc / Studio,
 * src/lib/studio-access.ts); một mã được một tim cho mỗi mẫu.
 * Tổng số tim của các mẫu được cache (tag TEMPLATE_LIKES_TAG) và làm mới mỗi lần có người thả / bỏ tim.
 */
export const TEMPLATE_LIKES_TAG = "template-likes";
/** Mã trình duyệt hợp lệ (cookie do máy chủ tạo, UUID); chặn chuỗi lạ ghi vào DB */
export const isVisitorId = (v: string | null | undefined): v is string => !!v && /^[0-9a-f-]{36}$/.test(v);

/** Số tim của mọi mẫu đã có tim: { [templateId]: số } */
export async function templateLikeCounts(): Promise<Record<string, number>> {
  "use cache";
  cacheTag(TEMPLATE_LIKES_TAG);
  cacheLife("minutes");
  const rows = await db.templateLike.groupBy({ by: ["templateId"], _count: { _all: true } });
  return Object.fromEntries(rows.map((r) => [r.templateId, r._count._all]));
}

/** Các mẫu trình duyệt này đã thả tim */
export async function likedBy(visitorId: string) {
  const rows = await db.templateLike.findMany({ where: { visitorId }, select: { templateId: true } });
  return rows.map((r) => r.templateId);
}

/** Thả (on = true) hoặc bỏ tim; trả về số tim mới của mẫu */
export async function setTemplateLike(templateId: string, visitorId: string, on: boolean) {
  if (on) await db.templateLike.createMany({ data: [{ templateId, visitorId }], skipDuplicates: true });
  else await db.templateLike.deleteMany({ where: { templateId, visitorId } });
  return db.templateLike.count({ where: { templateId } });
}
