import { getCurrentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { getSiteLang } from "@/lib/site-lang-server";
import { msgIn } from "@/lib/site-messages";

/** Trạng thái đơn gói Studio của chính chủ: trang mã QR hỏi định kỳ (PaymentWatcher) */
export async function GET(_req: Request, ctx: RouteContext<"/api/studio/goi/[code]">) {
  const user = await getCurrentUser();
  const { code } = await ctx.params;
  const order = user && (await db.studioPlanOrder.findFirst({ where: { code, profile: { userId: user.id } }, select: { status: true, paidAmount: true } }));
  if (!order) return Response.json({ error: msgIn(await getSiteLang(), "Không tìm thấy đơn") }, { status: 404 });
  return Response.json(order, { headers: { "Cache-Control": "no-store" } });
}
