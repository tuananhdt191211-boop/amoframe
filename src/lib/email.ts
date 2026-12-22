import "server-only";
import { getSettings } from "./settings";
import { SITE_NAME } from "./site";

/**
 * Gửi email qua Resend (https://resend.com), gọi thẳng HTTP API, không cần thư viện.
 * Khóa và địa chỉ gửi nhập ở /admin/settings (tab Đăng nhập & hỗ trợ) hoặc biến môi trường RESEND_API_KEY, EMAIL_FROM.
 */

export class EmailError extends Error {
  constructor(
    message: string,
    /** Mã HTTP và tên lỗi Resend trả về (vd 429 "rate_limit_exceeded", "daily_quota_exceeded") */
    readonly status?: number,
    readonly code?: string,
    /** Header retry-after (giây) */
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

/** Địa chỉ gửi: "Tên <a@b.c>" hoặc "a@b.c" */
export const isEmailFrom = (v: string) => /^(?:[^<>]{1,80}<[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>|[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)$/.test(v.trim());

export async function emailConfig() {
  const s = await getSettings();
  return s.RESEND_API_KEY && isEmailFrom(s.EMAIL_FROM) ? { key: s.RESEND_API_KEY, from: s.EMAIL_FROM } : null;
}

export async function sendEmail(msg: { to: string; subject: string; html: string; text: string; /** Resend không gửi lại nếu trùng khóa trong 24 giờ */ idempotencyKey?: string }, config?: { key: string; from: string }) {
  const cfg = config ?? (await emailConfig());
  if (!cfg) throw new EmailError("Chưa cấu hình gửi email");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json", ...(msg.idempotencyKey && { "Idempotency-Key": msg.idempotencyKey }) },
    body: JSON.stringify({ from: cfg.from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string; name?: string } | null;
    throw new EmailError(body?.message ? `Resend: ${body.message}` : `Resend trả lỗi ${res.status}`, res.status, body?.name, Number(res.headers.get("retry-after")) || undefined);
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Khung email đơn giản (bảng + style inline để hiện đúng trên Gmail, Outlook) */
export function emailLayout(opts: { title: string; lines: string[]; button?: { href: string; label: string }; footer: string }) {
  const paras = opts.lines.map((l) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#44403c">${esc(l)}</p>`).join("");
  const button = opts.button
    ? `<p style="margin:22px 0"><a href="${esc(opts.button.href)}" style="display:inline-block;background:#e11d48;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 26px;border-radius:999px">${esc(opts.button.label)}</a></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#fff7f5;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:20px;padding:32px">
<tr><td>
<p style="margin:0 0 22px;font-size:22px;font-weight:700;color:#1c1917">${esc(SITE_NAME)}</p>
<h1 style="margin:0 0 16px;font-size:20px;color:#1c1917">${esc(opts.title)}</h1>
${paras}${button}
<p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#a8a29e">${esc(opts.footer)}</p>
</td></tr></table></td></tr></table></body></html>`;
}
