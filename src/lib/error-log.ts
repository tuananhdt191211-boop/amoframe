import "server-only";
import { createHash } from "node:crypto";
import { db } from "./db";

/*
 * Nhật ký lỗi tự lưu (không dịch vụ ngoài): lỗi máy chủ từ src/instrumentation.ts (onRequestError) và lỗi trình duyệt
 * từ /api/loi. Lỗi giống nhau (cùng nguồn, loại, thông điệp đã bỏ số / mã, đường dẫn) gộp thành một dòng có `count`,
 * nên một lỗi lặp nghìn lần chỉ là một dòng. Xem ở /admin/errors. Dòng không lặp lại sau 30 ngày bị dọn trong cron.
 */

export type ErrorInput = {
  source: "server" | "client";
  message: string;
  digest?: string | null;
  path?: string | null;
  kind?: string | null;
  stack?: string | null;
  userAgent?: string | null;
};

const cut = (s: string | null | undefined, n: number) => (s ? s.slice(0, n) : null);

/** Bỏ phần thay đổi giữa các lần (số, mã hex, id) để các lỗi cùng loại gộp chung */
export const normalize = (msg: string) =>
  msg
    // id (cuid, uuid, mã hex): chuỗi từ 8 ký tự có cả chữ số
    .replace(/\b(?=[\w-]*\d)[\w-]{8,}\b/g, "#")
    .replace(/\d+/g, "0")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);

/** Bỏ query và #anchor: /invite/abc?k=1 → /invite/abc */
const cleanPath = (p: string | null | undefined) => (p ? p.split(/[?#]/)[0].slice(0, 200) : null);

/** Lỗi do trình duyệt / tiện ích gây ra, không phải lỗi của site */
const NOISE = [/ResizeObserver loop/i, /^Script error\.?$/i, /chrome-extension:|moz-extension:|safari-extension:/i, /Non-Error promise rejection captured/i, /Load failed$/i, /NetworkError when attempting to fetch/i, /^Failed to fetch$/i];

export function isNoise(e: Pick<ErrorInput, "message" | "stack">) {
  return NOISE.some((r) => r.test(e.message) || (e.stack ? r.test(e.stack) : false));
}

/** Ghi (hoặc cộng dồn) một lỗi. Không bao giờ ném lỗi: ghi nhật ký hỏng thì chỉ in ra console. */
export async function logError(e: ErrorInput) {
  try {
    const message = (e.message || "Lỗi không có thông điệp").slice(0, 1000);
    if (isNoise({ message, stack: e.stack })) return;
    const path = cleanPath(e.path);
    const fingerprint = createHash("sha1").update([e.source, e.kind ?? "", normalize(message), path ?? ""].join("|")).digest("hex");
    const data = { digest: cut(e.digest, 100), stack: cut(e.stack, 4000), userAgent: cut(e.userAgent, 300), lastAt: new Date() };
    await db.errorLog.upsert({
      where: { fingerprint },
      create: { fingerprint, source: e.source, kind: cut(e.kind, 30), message, path, ...data },
      update: { ...data, message, count: { increment: 1 } },
    });
  } catch (err) {
    console.warn("[error-log] không ghi được", (err as Error).message);
  }
}

/** Số lỗi (tính cả lần lặp) và số loại lỗi trong `hours` giờ gần nhất, cho ô ở /admin/system */
export async function errorSummary(hours = 24) {
  const since = new Date(Date.now() - hours * 3600_000);
  const rows = await db.errorLog.findMany({ where: { lastAt: { gte: since } }, select: { count: true } });
  return { kinds: rows.length, total: rows.reduce((a, r) => a + r.count, 0) };
}

export async function pruneErrors(days = 30) {
  const r = await db.errorLog.deleteMany({ where: { lastAt: { lt: new Date(Date.now() - days * 86400_000) } } });
  return r.count;
}
