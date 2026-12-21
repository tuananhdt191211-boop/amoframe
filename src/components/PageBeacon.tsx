"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Đếm một lượt xem mỗi khi đổi trang (gắn một lần ở layout gốc): gửi đường dẫn về /api/thong-ke bằng sendBeacon.
 * Không cookie, không gửi query. Bỏ qua trang admin.
 */
export function PageBeacon() {
  const path = usePathname();
  useEffect(() => {
    if (!path || path.startsWith("/admin")) return;
    try {
      if (!navigator.sendBeacon?.("/api/thong-ke", path)) void fetch("/api/thong-ke", { method: "POST", body: path, keepalive: true }).catch(() => {});
    } catch {
      // không gửi được thì thôi
    }
  }, [path]);
  return null;
}
