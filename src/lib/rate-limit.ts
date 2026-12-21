import "server-only";
import { headers } from "next/headers";
import { db } from "./db";

/**
 * Hai loại giới hạn số lần thử:
 * - hit / blocked / reset: trong bộ nhớ của tiến trình, nhanh, không ghi DB. Mỗi máy chủ (mỗi instance Vercel) đếm riêng,
 *   nên chỉ dùng cho chống spam, lượt xem, lượt tim, nơi lọt vài lần cũng không sao.
 * - hitShared / blockedShared / resetShared: bảng RateLimit trong Postgres, mọi máy chủ đếm chung. Dùng cho chỗ liên quan
 *   bảo mật (đăng nhập, đăng ký, quên mật khẩu, mã PIN album, ký hợp đồng) để không ai đoán mật khẩu bằng cách
 *   rải yêu cầu qua nhiều instance.
 */
const hits = new Map<string, number[]>();

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/** Ghi một lần thử cho `key`; trả về false nếu đã vượt `limit` lần trong `windowMs`. */
export function hit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 10_000) {
    // Dọn bớt khóa cũ để bộ nhớ không phình mãi
    for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k);
  }
  return recent.length <= limit;
}

/** Đã vượt giới hạn chưa (không ghi thêm lần thử). Dùng cùng hit() khi chỉ muốn đếm lần thất bại. */
export function blocked(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  return (hits.get(key) ?? []).filter((t) => now - t < windowMs).length >= limit;
}

export function reset(key: string) {
  hits.delete(key);
}

// ============ Dùng chung qua Postgres ============

/**
 * Ghi một lần thử cho `key` (cửa sổ cố định `windowMs`); false nếu đã vượt `limit`.
 * Một câu lệnh nguyên tử: hết hạn thì đếm lại từ 1, còn hạn thì cộng 1. Lỗi DB thì cho qua (không chặn người dùng thật).
 */
export async function hitShared(key: string, limit: number, windowMs: number) {
  try {
    const rows = await db.$queryRaw<{ count: number }[]>`
      INSERT INTO "RateLimit" ("key", "count", "resetAt")
      VALUES (${key}, 1, now() + ${windowMs} * interval '1 millisecond')
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "RateLimit"."resetAt" <= now() THEN 1 ELSE "RateLimit"."count" + 1 END,
        "resetAt" = CASE WHEN "RateLimit"."resetAt" <= now() THEN EXCLUDED."resetAt" ELSE "RateLimit"."resetAt" END
      RETURNING "count"`;
    return (rows[0]?.count ?? 1) <= limit;
  } catch (e) {
    console.warn("[rate-limit] lỗi DB, cho qua", (e as Error).message);
    return true;
  }
}

/** Đã vượt giới hạn chưa (không ghi thêm lần thử). Dùng cùng hitShared khi chỉ đếm lần thất bại. */
export async function blockedShared(key: string, limit: number) {
  try {
    const row = await db.rateLimit.findUnique({ where: { key }, select: { count: true, resetAt: true } });
    return !!row && row.resetAt > new Date() && row.count >= limit;
  } catch (e) {
    console.warn("[rate-limit] lỗi DB, cho qua", (e as Error).message);
    return false;
  }
}

export async function resetShared(key: string) {
  await db.rateLimit.deleteMany({ where: { key } }).catch(() => {});
}

/** Dọn các khóa đã hết hạn (cron /api/cron/nhac-lich) */
export async function pruneRateLimits() {
  const r = await db.rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } });
  return r.count;
}
