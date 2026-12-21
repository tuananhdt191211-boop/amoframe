import { after } from "next/server";
import { track } from "@/lib/analytics";
import { clientIp, hit } from "@/lib/rate-limit";

/**
 * Một lượt xem trang từ PageBeacon (sendBeacon, nội dung = đường dẫn). Ghi sau khi đã trả lời (after),
 * giới hạn theo IP để không ai bơm số. Luôn trả 204. src/lib/analytics.ts
 */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return new Response(null, { status: 204 });
  const ip = await clientIp();
  if (!hit(`pv:${ip}`, 120, 10 * 60_000)) return new Response(null, { status: 204 });
  const path = (await req.text().catch(() => "")).slice(0, 300);
  const ua = req.headers.get("user-agent");
  if (path) after(() => track(path, ip, ua));
  return new Response(null, { status: 204 });
}
