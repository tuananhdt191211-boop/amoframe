"use server";

import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import type { Plan } from "@/generated/prisma/enums";
import { getMyWedding, requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { newOrderCode, orderCutoff, paymentAccount } from "@/lib/payments";
import { currentPlanPrices } from "@/lib/plan-prices";
import { upgradePrice, upgradesFrom } from "@/lib/plans";

/**
 * Chủ thiệp chọn gói để nâng cấp: tạo đơn chờ thanh toán (hoặc dùng lại đơn đang chờ còn hạn, cùng gói, cùng giá)
 * rồi chuyển sang màn hình mã QR. Giá tính ở server từ currentPlanPrices, không tin dữ liệu gửi lên.
 */
export async function startUpgrade(weddingId: string, target: Plan) {
  const user = await requireUser();
  const wedding = await getMyWedding(weddingId);
  const base = `/dashboard/${wedding.id}/upgrade`;
  if (!upgradesFrom(wedding.plan).includes(target) || !(await paymentAccount())) redirect(base);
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
    where: { code, weddingId: wedding.id, status: "PENDING" },
    data: { status: "CANCELLED" },
  });
  redirect(`/dashboard/${wedding.id}/upgrade`);
}
