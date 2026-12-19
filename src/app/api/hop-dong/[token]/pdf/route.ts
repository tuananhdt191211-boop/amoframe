import { contractPdf } from "@/lib/contract-pdf";
import { db } from "@/lib/db";
import { clientIp, hit } from "@/lib/rate-limit";
import { ROLE_LABEL } from "@/lib/studio-tags";

const TOKEN_RE = /^[A-Za-z0-9_-]{20,40}$/;

/** PDF của hợp đồng: ai có link (khóa riêng) đều tải được, giống trang /contract/[token] */
export async function GET(req: Request, ctx: RouteContext<"/api/hop-dong/[token]/pdf">) {
  const { token } = await ctx.params;
  if (!TOKEN_RE.test(token)) return new Response("Không tìm thấy", { status: 404 });
  if (!hit(`contract-pdf:${await clientIp()}`, 30, 10 * 60_000)) return new Response("Bạn tải quá nhanh, thử lại sau ít phút.", { status: 429 });
  const c = await db.studioContract.findUnique({
    where: { token },
    include: {
      payments: { orderBy: { sortOrder: "asc" } },
      profile: {
        select: {
          displayName: true,
          role: true,
          contactZalo: true,
          contractPhone: true,
          contractAddress: true,
          bankBin: true,
          bankAccountNo: true,
          bankAccountName: true,
          user: { select: { blockedAt: true } },
        },
      },
    },
  });
  if (!c || c.profile.user.blockedAt) return new Response("Không tìm thấy", { status: 404 });
  const p = c.profile;
  const bytes = await contractPdf(c, {
    displayName: p.displayName,
    roleLabel: ROLE_LABEL[p.role],
    phone: p.contractPhone ?? p.contactZalo,
    address: p.contractAddress,
    bankBin: p.bankBin,
    bankAccountNo: p.bankAccountNo,
    bankAccountName: p.bankAccountName,
  });
  const name = `hop-dong-${c.number}.pdf`;
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${new URL(req.url).searchParams.has("xem") ? "inline" : "attachment"}; filename="${name}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
