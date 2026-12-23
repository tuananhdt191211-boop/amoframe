"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { adSourceFrom } from "@/lib/ad-source";

/** Địa chỉ quảng cáo đã báo trong lần tải trang này: đổi trang rồi quay lại không tính thêm lượt bấm */
let reported = "";

/**
 * Đếm một lượt xem mỗi khi đổi trang (gắn một lần ở layout gốc): gửi đường dẫn về /api/thong-ke bằng sendBeacon.
 * Không gửi query; mở từ link quảng cáo thì kèm nhãn nguồn ở dòng thứ hai ("+" ở đầu: chỉ nhớ, không đếm). Bỏ qua trang admin.
 */
export function PageBeacon() {
  const path = usePathname();
  useEffect(() => {
    if (!path || path.startsWith("/admin")) return;
    let body = path;
    const ad = adSourceFrom(path, window.location.search);
    if (ad && ad.label !== reported) {
      reported = ad.label;
      body += `\n${ad.carried ? "+" : ""}${ad.label}`;
    }
    try {
      if (!navigator.sendBeacon?.("/api/thong-ke", body)) void fetch("/api/thong-ke", { method: "POST", body, keepalive: true }).catch(() => {});
    } catch {
      // không gửi được thì thôi
    }
  }, [path]);
  return null;
}
