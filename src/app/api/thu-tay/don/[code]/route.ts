import { getCurrentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { getSiteLang } from "@/lib/site-lang-server";
import { msgIn } from "@/lib/site-messages";

/** Trạng thái đơn thư tay của chính người mua: trang mã QR hỏi định kỳ (PaymentWatcher) */
export async function GET(_req: Request, ctx: RouteContext<"/api/thu-tay/don/[code]">) {
  const user = await getCurrentUser();
  const { code } = await ctx.params;
  const order = user && (await db.letterOrder.findFirst({ where: { code, userId: user.id }, select: { status: true, paidAmount: true } }));
  if (!order) return Response.json({ error: msgIn(await getSiteLang(), "Không tìm thấy đơn") }, { status: 404 });
  return Response.json(order, { headers: { "Cache-Control": "no-store" } });
}
