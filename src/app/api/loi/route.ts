import { clientIp, hit } from "@/lib/rate-limit";
import { logError } from "@/lib/error-log";

/**
 * Lỗi trình duyệt (src/components/ErrorReporter.tsx, error.tsx, global-error.tsx) gửi bằng sendBeacon.
 * Chỉ nhận từ chính trang, giới hạn theo IP, ghi vào ErrorLog (src/lib/error-log.ts). Luôn trả 204.
 */
const KINDS = new Set(["window", "promise", "boundary", "global"]);

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return new Response(null, { status: 204 });
  if (!hit(`client-error:${await clientIp()}`, 20, 10 * 60_000)) return new Response(null, { status: 204 });

  const text = await req.text().catch(() => "");
  if (!text || text.length > 20_000) return new Response(null, { status: 204 });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 204 });
  }
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  const message = str(body.message);
  if (!message) return new Response(null, { status: 204 });
  const kind = str(body.kind);
  await logError({
    source: "client",
    message,
    stack: str(body.stack),
    digest: str(body.digest),
    path: str(body.path),
    kind: kind && KINDS.has(kind) ? kind : "window",
    userAgent: req.headers.get("user-agent"),
  });
  return new Response(null, { status: 204 });
}
