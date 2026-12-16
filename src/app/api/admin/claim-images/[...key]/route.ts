import { getCurrentUser } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import { getFile } from "@/lib/storage";
import { CLAIM_KEY_RE } from "@/lib/vendors";

/** Ảnh chứng minh nhận trang: chỉ admin xem, không bao giờ cache */
export async function GET(_req: Request, ctx: RouteContext<"/api/admin/claim-images/[...key]">) {
  const user = await getCurrentUser();
  if (!hasPermission(user, "vendor:moderate")) return new Response("Not found", { status: 404 });
  const key = (await ctx.params).key.join("/");
  if (!CLAIM_KEY_RE.test(key)) return new Response("Not found", { status: 404 });
  const data = await getFile(key);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store" } });
}
