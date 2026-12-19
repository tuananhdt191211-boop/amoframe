"use client";

import { useEffect } from "react";

/** Báo khách đã mở link riêng (một lần mỗi phiên trình duyệt, sau 2 giây để bỏ qua lượt lướt qua) */
export function GuestBeacon({ token }: { token: string }) {
  useEffect(() => {
    const key = `guest-open:${token}`;
    if (sessionStorage.getItem(key)) return;
    const t = setTimeout(() => {
      sessionStorage.setItem(key, "1");
      fetch("/api/thiep/mo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ k: token }), keepalive: true }).catch(() => {});
    }, 2000);
    return () => clearTimeout(t);
  }, [token]);
  return null;
}
