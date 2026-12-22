"use server";

import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import type { StudioPlan } from "@/generated/prisma/enums";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { orderCutoff, paymentAccount } from "@/lib/payments";
import { currentStudioPrices } from "@/lib/plan-prices";
import { newStudioPlanCode } from "@/lib/studio-plan-orders";
import { STUDIO_PLANS, activeStudioPlan, isStudioPlan, isStudioTerm, studioPlanAmount } from "@/lib/studio-plans";
import { isCreatorRole } from "@/lib/studio-tags";

const PAGE = "/dashboard/studio/plan";

/**
 * Chủ Studio mua hoặc gia hạn gói dung lượng: tạo đơn chờ (hoặc dùng lại đơn cùng gói, cùng kỳ, cùng giá còn hạn)
 * rồi sang màn hình mã QR. Số tiền tính ở server.
 */
export async function startStudioPlan(plan: StudioPlan, months: number) {
  const user = await requireUser();
  const profile = await db.creatorProfile.findUnique({ where: { userId: user.id }, select: { id: true, role: true, studioPlan: true, studioPlanUntil: true } });
  if (!profile || !isCreatorRole(profile.role)) redirect("/dashboard/studio");
  if (!isStudioPlan(plan) || !isStudioTerm(months) || !(await paymentAccount())) redirect(PAGE);
  // Đang ở gói cao thì không mua gói thấp hơn; hết hạn rồi mới chọn lại
  const active = activeStudioPlan(profile);
  if (active && STUDIO_PLANS[plan].rank < STUDIO_PLANS[active].rank) redirect(PAGE);
  const amount = studioPlanAmount(await currentStudioPrices(), plan, months);

  const existing = await db.studioPlanOrder.findFirst({
    where: { profileId: profile.id, plan, months, amount, status: "PENDING", createdAt: { gt: orderCutoff() } },
    orderBy: { createdAt: "desc" },
    select: { code: true },
  });
  let code = existing?.code;
  // Mã trùng (rất hiếm) thì thử mã khác
  for (let i = 0; !code && i < 5; i++) {
    try {
      code = (await db.studioPlanOrder.create({ data: { code: newStudioPlanCode(), profileId: profile.id, plan, months, amount }, select: { code: true } })).code;
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
  }
  if (!code) throw new Error("Không tạo được mã đơn");
  redirect(`${PAGE}?don=${code}`);
}

/** Hủy đơn đang chờ của chính mình */
export async function cancelMyStudioPlanOrder(code: string) {
  const user = await requireUser();
  await db.studioPlanOrder.updateMany({ where: { code: String(code), status: "PENDING", profile: { userId: user.id } }, data: { status: "CANCELLED" } });
  redirect(PAGE);
}
