"use client";

/** Phần trình duyệt của thông báo đẩy, dùng chung cho PushSettings (trang Tài khoản) và PushPrompt (đầu khu quản lý) */

/** Khả năng của trình duyệt này: "ios-browser" = iPhone đang mở bằng Safari (phải cài app mới nhận được thông báo) */
export type Support = "server" | "ok" | "ios-browser" | "none";

export function pushSupport(): Support {
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const ok = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (ok) return "ok";
  return ios && !standalone ? "ios-browser" : "none";
}

/** Khóa công khai VAPID (base64url) → mảng byte cho pushManager.subscribe */
function keyBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export async function pushRegistration() {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) return existing;
  // PwaRegister chỉ đăng ký ở bản production; bật thông báo thì đăng ký ngay
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  return navigator.serviceWorker.ready;
}

/** Địa chỉ nhận tin hiện có của thiết bị này (null nếu chưa bật) */
export async function currentSubscription() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/**
 * Đăng ký nhận tin trên thiết bị này và lưu lên server (gắn vào tài khoản đang đăng nhập).
 * Chỉ gọi khi Notification.permission đã là "granted", hoặc ngay sau requestPermission trong một cú bấm.
 */
export async function subscribeHere(publicKey: string, fallbackError: string) {
  const reg = await pushRegistration();
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
  const res = await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? fallbackError);
}
