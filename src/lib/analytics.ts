import "server-only";
import { createHash } from "node:crypto";
import { addDays, dayKey } from "./booking";
import { db } from "./db";

/*
 * Thống kê truy cập tự lưu, không cookie, không dịch vụ ngoài (src/components/PageBeacon.tsx → /api/thong-ke).
 * Mỗi ngày (giờ Việt Nam) đếm: "pv" lượt xem trang, "uv" người xem khác nhau, "p:<nhóm trang>" lượt xem theo nhóm,
 * "ad:<nguồn>" lượt mở từ link quảng cáo (src/lib/ad-source.ts).
 * Người xem nhận ra bằng hash một chiều (ngày + IP + trình duyệt + SESSION_SECRET), đổi mỗi ngày, xóa sau 2 ngày:
 * không theo dõi được ai qua nhiều ngày và không lưu IP. Xem ở /admin/analytics.
 */

// Lượt đếm gửi từ JavaScript trên trang nên trình thu thập không chạy JS (xem trước link Zalo / Facebook) vốn không tới đây.
// Không chặn chữ "Zalo": trình duyệt trong app Zalo, nơi phần lớn khách mở thiệp, có chữ đó trong user agent.
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|headless|lighthouse|curl|wget|python|axios|node-fetch|vercel/i;

export const isBot = (ua: string | null) => !ua || BOT.test(ua);

/** Gộp đường dẫn thành nhóm trang: /invite/abc → /invite/*, /en/templates → /templates, /dashboard/x → /dashboard */
export function pathGroup(raw: string): string | null {
  let p = raw.split(/[?#]/)[0] || "/";
  if (!p.startsWith("/") || p.length > 300) return null;
  if (p === "/en" || p.startsWith("/en/")) p = p.slice(3) || "/";
  if (p.startsWith("/admin") || p.startsWith("/api") || p.startsWith("/_next")) return null;
  const seg = p.split("/").filter(Boolean);
  if (!seg.length) return "/";
  const [first] = seg;
  if (first === "dashboard") return "/dashboard";
  const WITH_ID = new Set(["invite", "templates", "studio", "blog", "community", "vendors", "slideshow", "contract", "cards", "letter", "photobook", "book"]);
  if (WITH_ID.has(first)) return seg.length > 1 ? `/${first}/*` : `/${first}`;
  return `/${first}`.slice(0, 40);
}

/** Một lượt xem trang. Không bao giờ ném lỗi. */
export async function track(path: string, ip: string, ua: string | null) {
  try {
    if (isBot(ua)) return;
    const group = pathGroup(path);
    if (!group) return;
    const day = dayKey(new Date());
    const hash = createHash("sha256")
      .update(`${day}|${ip}|${ua}|${process.env.SESSION_SECRET ?? ""}`)
      .digest("hex")
      .slice(0, 32);
    const fresh = await db.dailyVisitor.createMany({ data: [{ day, hash }], skipDuplicates: true });
    const keys = ["pv", `p:${group}`, ...(fresh.count ? ["uv"] : [])];
    await db.$executeRaw`
      INSERT INTO "DailyStat" ("day", "key", "count")
      SELECT ${day}, k, 1 FROM unnest(${keys}::text[]) AS k
      ON CONFLICT ("day", "key") DO UPDATE SET "count" = "DailyStat"."count" + 1`;
  } catch (e) {
    console.warn("[analytics] lỗi", (e as Error).message);
  }
}

/** Số nguồn quảng cáo khác nhau được đếm mỗi ngày; nhiều hơn (ai đó gửi nhãn bậy) thì gộp vào "khac" */
const MAX_AD_KEYS = 100;

/** Một lượt mở trang từ link quảng cáo. Không bao giờ ném lỗi. */
export async function trackAd(label: string, ua: string | null) {
  try {
    if (isBot(ua)) return;
    const day = dayKey(new Date());
    const known = await db.dailyStat.findMany({ where: { day, key: { startsWith: "ad:" } }, select: { key: true } });
    const own = `ad:${label}`;
    const key = known.length < MAX_AD_KEYS || known.some((k) => k.key === own) ? own : "ad:khac";
    await db.dailyStat.upsert({ where: { day_key: { day, key } }, create: { day, key, count: 1 }, update: { count: { increment: 1 } } });
  } catch (e) {
    console.warn("[analytics] lỗi", (e as Error).message);
  }
}

/** Xóa hash người xem cũ (chỉ cần cho hôm nay) và giữ số liệu tổng 400 ngày */
export async function pruneAnalytics() {
  const today = dayKey(new Date());
  const [v, s] = await Promise.all([
    db.dailyVisitor.deleteMany({ where: { day: { lt: addDays(today, -1) } } }),
    db.dailyStat.deleteMany({ where: { day: { lt: addDays(today, -400) } } }),
  ]);
  return v.count + s.count;
}

/** Các ngày từ `days - 1` ngày trước tới hôm nay (giờ VN) */
export function dayRange(days: number) {
  const today = dayKey(new Date());
  return Array.from({ length: days }, (_, i) => addDays(today, i - days + 1));
}

/** Số liệu theo ngày cho một khoảng: map key → (day → count) */
export async function statsFor(days: string[]) {
  const rows = await db.dailyStat.findMany({ where: { day: { gte: days[0], lte: days[days.length - 1] } } });
  const out = new Map<string, Map<string, number>>();
  for (const r of rows) {
    if (!out.has(r.key)) out.set(r.key, new Map());
    out.get(r.key)!.set(r.day, r.count);
  }
  return out;
}
