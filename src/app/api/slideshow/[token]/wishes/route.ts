import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { PLANS } from "@/lib/plans";
import { SLIDESHOW_TOKEN_RE, slideshowWishes } from "@/lib/slideshow";

/** Màn chiếu hỏi lời chúc mới vài giây một lần; trả cả danh sách hiện tại để lời chúc chủ thiệp vừa ẩn cũng biến mất */
export async function GET(_req: Request, ctx: RouteContext<"/api/slideshow/[token]/wishes">) {
  const { token } = await ctx.params;
  if (!SLIDESHOW_TOKEN_RE.test(token)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const w = await db.wedding.findFirst({ where: { slideshowToken: token, hiddenAt: null }, select: { id: true, plan: true, slideshowWishes: true } });
  if (!w || !PLANS[w.plan].slideshow) return NextResponse.json({ error: "not found" }, { status: 404 });
  const wishes = w.slideshowWishes ? await slideshowWishes(w.id) : [];
  return NextResponse.json({ wishes }, { headers: { "Cache-Control": "no-store" } });
}
