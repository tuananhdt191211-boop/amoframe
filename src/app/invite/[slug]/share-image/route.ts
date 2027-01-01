import { sideFromParam } from "@/lib/events";
import { getPublicWedding } from "@/lib/public-data";
import { renderInviteShare } from "@/lib/share-invite";
import { pickLang } from "@/templates/i18n";

/** Ảnh xem trước khi gửi link thiệp (thẻ openGraph trong trang thiệp trỏ tới đây) */
export async function GET(request: Request, { params }: RouteContext<"/invite/[slug]/share-image">) {
  const { slug } = await params;
  const wedding = await getPublicWedding(slug);
  if (!wedding) return new Response(null, { status: 404 });
  const q = new URL(request.url).searchParams;
  return renderInviteShare(wedding, { side: sideFromParam(q.get("ben") ?? undefined), lang: pickLang(wedding.lang, q.get("lang") ?? undefined) });
}
