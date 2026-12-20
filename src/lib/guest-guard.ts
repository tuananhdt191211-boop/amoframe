import "server-only";
import { clientIp, hit } from "./rate-limit";

/**
 * Chặn spam ở các form khách không cần đăng nhập (xác nhận tham dự, lời chúc, yêu cầu bài hát):
 * - ô bẫy ẩn `website` (HoneyPot.tsx): người thật không thấy nên để trống, bot điền vào → giả vờ thành công, không lưu;
 * - giới hạn số lần theo IP trên từng thiệp và trên toàn site. Ngưỡng rộng vì khách ở tiệc hay dùng chung wifi / IP nhà mạng.
 * Bộ đếm nằm trong bộ nhớ tiến trình (src/lib/rate-limit.ts).
 */
export const HONEYPOT_FIELD = "website";

const RULES = {
  rsvp: { perWedding: 30, perSite: 60 },
  wish: { perWedding: 20, perSite: 40 },
  song: { perWedding: 20, perSite: 40 },
} as const;
const WINDOW = 10 * 60_000;

export type GuardResult = "ok" | "bot" | "limited";

export async function guestGuard(kind: keyof typeof RULES, slug: string, formData: FormData): Promise<GuardResult> {
  const trap = formData.get(HONEYPOT_FIELD);
  if (typeof trap === "string" && trap.trim()) return "bot";
  const ip = await clientIp();
  const r = RULES[kind];
  // Đếm cả hai (không dừng ở cái đầu) để bot dồn dập vẫn bị tính
  const a = hit(`guest:${kind}:${slug}:${ip}`, r.perWedding, WINDOW);
  const b = hit(`guest:${kind}:*:${ip}`, r.perSite, WINDOW);
  return a && b ? "ok" : "limited";
}
