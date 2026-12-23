import { after } from "next/server";
import { AD_COOKIE, AD_DAYS, cleanAdSource } from "@/lib/ad-source";
import { track, trackAd } from "@/lib/analytics";
import { clientIp, hit } from "@/lib/rate-limit";

/**
 * Một lượt xem trang từ PageBeacon (sendBeacon, nội dung = đường dẫn, dòng hai là nhãn nguồn quảng cáo nếu có). Ghi sau khi đã trả lời (after),
 * giới hạn theo IP để không ai bơm số. Luôn trả 204. src/lib/analytics.ts
 */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return new Response(null, { status: 204 });
  const ip = await clientIp();
  if (!hit(`pv:${ip}`, 120, 10 * 60_000)) return new Response(null, { status: 204 });
  const [line = "", tag = ""] = (await req.text().catch(() => "")).split("\n");
  const path = line.slice(0, 300);
  const ua = req.headers.get("user-agent");
  const ad = cleanAdSource(tag.replace(/^\+/, ""));
  if (path)
    after(async () => {
      await track(path, ip, ua);
      if (ad && !tag.startsWith("+")) await trackAd(ad, ua);
    });
  const headers = new Headers();
  // Không httpOnly: nút "mở bằng Safari / Chrome" cần đọc để mang nguồn theo (InAppNotice). Nhãn không phải thông tin cá nhân.
  if (ad) headers.set("Set-Cookie", `${AD_COOKIE}=${encodeURIComponent(ad)}; Path=/; Max-Age=${AD_DAYS * 86400}; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
  return new Response(null, { status: 204, headers });
}
