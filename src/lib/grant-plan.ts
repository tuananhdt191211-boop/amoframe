import "server-only";
import type { Plan } from "@/generated/prisma/enums";
import { logAdminAction } from "./dal";
import { db } from "./db";
import { PLANS, TOP_PLAN, upgradesFrom } from "./plans";

/*
 * Mở gói thiệp miễn phí bằng quyền quản trị (wedding:grant_free): không tạo Order nên không tính vào doanh thu.
 * Người gọi tự kiểm tra quyền và gọi updateTag(weddingTag(slug)).
 */

/**
 * Nâng một thiệp lên `plan` không thu tiền. Chỉ nâng, không bao giờ hạ; giữ nguyên trạng thái ẩn vì vi phạm.
 * Trả false khi thiệp đã ở gói bằng hoặc cao hơn.
 */
export async function upgradeWeddingFree(actorId: string, wedding: { id: string; plan: Plan }, plan: Plan, note: string) {
  if (!upgradesFrom(wedding.plan).includes(plan)) return false;
  // Kèm gói đang có trong điều kiện: bấm hai lần hoặc tiền vừa về thì không ghi đè
  const { count } = await db.wedding.updateMany({
    where: { id: wedding.id, plan: wedding.plan },
    data: { plan, publicBypassPayment: true, planGrantedById: actorId, planGrantNote: note },
  });
  if (!count) return false;
  await logAdminAction({ actorId, action: "WEDDING_GRANT_FREE", targetType: "WEDDING", targetId: wedding.id, note, metadata: { from: wedding.plan, plan } });
  return true;
}

/** Tài khoản vừa được nâng thành ADMIN: mọi thiệp đang có lên gói cao nhất (như thiệp mới, xem initialPlan). Trả về slug các thiệp vừa đổi. */
export async function upgradeAdminWeddings(actorId: string, userId: string): Promise<string[]> {
  const rows = (await db.wedding.findMany({ where: { ownerId: userId }, select: { id: true, slug: true, plan: true } })).filter((w) => PLANS[w.plan].rank < PLANS[TOP_PLAN].rank);
  if (!rows.length) return [];
  await db.wedding.updateMany({
    where: { id: { in: rows.map((w) => w.id) } },
    data: { plan: TOP_PLAN, publicBypassPayment: true, planGrantedById: actorId, planGrantNote: "Thiệp của admin" },
  });
  await logAdminAction({ actorId, action: "WEDDING_ADMIN_VIP", targetType: "USER", targetId: userId, note: `${rows.length} thiệp`, metadata: { weddings: rows.map((w) => ({ id: w.id, from: w.plan })) } });
  return rows.map((w) => w.slug);
}
