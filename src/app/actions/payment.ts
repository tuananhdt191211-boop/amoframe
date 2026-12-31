"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import type { Plan } from "@/generated/prisma/enums";
import { getMyWedding, requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { upgradeWeddingFree } from "@/lib/grant-plan";
import { newOrderCode, orderCutoff, paymentAccount } from "@/lib/payments";
import { hasPermission } from "@/lib/permissions";
import { currentPlanPrices } from "@/lib/plan-prices";
import { upgradePrice, upgradesFrom } from "@/lib/plans";
import { weddingTag } from "@/lib/public-data";

/**
 * Chủ thiệp chọn gói để nâng cấp: tạo đơn chờ thanh toán (hoặc dùng lại đơn đang chờ còn hạn, cùng gói, cùng giá)
 * rồi chuyển sang màn hình mã QR. Admin (wedding:grant_free) được nâng ngay, không tạo đơn. Giá tính ở server từ currentPlanPrices, không tin dữ liệu gửi lên.
 */
export async function startUpgrade(weddingId: string, target: Plan) {
  const user = await requireUser();
  const wedding = await getMyWedding(weddingId);
  const base = `/dashboard/${wedding.id}/upgrade`;
  if (!upgradesFrom(wedding.plan).includes(target)) redirect(base);
  if (hasPermission(user, "wedding:grant_free")) {
    if (await upgradeWeddingFree(user.id, wedding, target, wedding.ownerId === user.id ? "Thiệp của admin" : `Admin ${user.email} mở miễn phí`)) updateTag(weddingTag(wedding.slug));
    redirect(`/dashboard/${wedding.id}`);
  }
  if (!(await paymentAccount())) redirect(base);
  const amount = upgradePrice(await currentPlanPrices(), wedding.plan, target);

  const existing = await db.order.findFirst({
    where: {
      weddingId: wedding.id,
      plan: target,
      amount,
      status: "PENDING",
      createdAt: { gt: orderCutoff() },
    },
    orderBy: { createdAt: "desc" },
    select: { code: true },
  });
  let code = existing?.code;
  // Mã trùng (rất hiếm) thì thử mã khác
  for (let i = 0; !code && i < 5; i++) {
    try {
      const order = await db.order.create({
        data: { code: newOrderCode(), userId: user.id, weddingId: wedding.id, plan: target, amount },
        select: { code: true },
      });
      code = order.code;
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
  }
  if (!code) throw new Error("Không tạo được mã đơn");
  redirect(`${base}?don=${code}`);
}

/** Khách hủy đơn đang chờ (VD muốn chọn gói khác). Đơn đã thanh toán thì không đổi. */
export async function cancelMyOrder(weddingId: string, code: string) {
  const wedding = await getMyWedding(weddingId);
  await db.order.updateMany({
    where: { code, weddingId: wedding.id, status: "PENDING", OR: [{paidAmount:null},{paidAmount:0}] },
    data: { status: "CANCELLED" },
  });
  redirect(`/dashboard/${wedding.id}/upgrade`);
}
