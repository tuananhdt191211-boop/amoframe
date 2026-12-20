import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { clientIp, hit } from "@/lib/rate-limit";
import { isTemplateId } from "@/templates";
import { getOrCreateVisitorId, readVisitorId } from "@/lib/studio-access";
import { TEMPLATE_LIKES_TAG, isVisitorId, likedBy, setTemplateLike, templateLikeCounts } from "@/lib/template-likes";

/**
 * Tim của thư viện mẫu thiệp (TemplateHeart.tsx).
 * GET: số tim của mọi mẫu + các mẫu trình duyệt này đã thả tim.
 * POST { id, on }: thả / bỏ tim, cần cùng nguồn; giới hạn theo IP để khó dồn phiếu.
 */
const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET() {
  const vid = await readVisitorId();
  const [counts, mine] = await Promise.all([templateLikeCounts(), isVisitorId(vid) ? likedBy(vid) : Promise.resolve([])]);
  return NextResponse.json({ counts, mine }, { headers: NO_STORE });
}

export async function POST(req: Request) {
  // Chỉ nhận từ chính trang web (trình duyệt luôn gửi Origin với fetch POST)
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.headers.get("host")) {
    return NextResponse.json({ error: "Yêu cầu không hợp lệ" }, { status: 403, headers: NO_STORE });
  }
  const ip = await clientIp();
  if (!hit(`tpl-like:${ip}`, 40, 10 * 60_000) || !hit(`tpl-like-day:${ip}`, 300, 24 * 60 * 60_000)) {
    return NextResponse.json({ error: "Bạn thả tim nhanh quá, thử lại sau ít phút nhé" }, { status: 429, headers: NO_STORE });
  }

  const body = (await req.json().catch(() => null)) as { id?: unknown; on?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id : "";
  if (!isTemplateId(id) || typeof body?.on !== "boolean") {
    return NextResponse.json({ error: "Mẫu không tồn tại" }, { status: 400, headers: NO_STORE });
  }

  // Cookie `vid` dùng chung cả site (studio-access.ts); chưa có thì tạo mới
  const vid = await getOrCreateVisitorId();
  if (!isVisitorId(vid)) return NextResponse.json({ error: "Yêu cầu không hợp lệ" }, { status: 400, headers: NO_STORE });
  const count = await setTemplateLike(id, vid, body.on);
  revalidateTag(TEMPLATE_LIKES_TAG, { expire: 0 });
  return NextResponse.json({ count, liked: body.on }, { headers: NO_STORE });
}
