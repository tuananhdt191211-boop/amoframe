/**
 * Gửi một lỗi trình duyệt về /api/loi (src/app/api/loi/route.ts). Dùng được ở mọi client component.
 * Mỗi trang gửi tối đa 5 lỗi và không gửi trùng một thông điệp, để vòng lặp lỗi không dội máy chủ.
 */
const sent = new Set<string>();

export function reportError(err: unknown, kind: "window" | "promise" | "boundary" | "global") {
  if (typeof window === "undefined" || sent.size >= 5) return;
  const e = err instanceof Error ? err : null;
  const message = e?.message || (typeof err === "string" ? err : "") || "Lỗi không rõ";
  if (sent.has(message)) return;
  sent.add(message);
  const digest = e && "digest" in e ? String((e as { digest?: unknown }).digest ?? "") : "";
  const body = JSON.stringify({ message: message.slice(0, 1000), stack: e?.stack?.slice(0, 4000), digest, kind, path: location.pathname });
  try {
    if (!navigator.sendBeacon?.("/api/loi", new Blob([body], { type: "application/json" }))) {
      void fetch("/api/loi", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } }).catch(() => {});
    }
  } catch {
    // bỏ qua: báo lỗi không được thì thôi
  }
}
