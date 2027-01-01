"use client";

import { Icon } from "@/components/MenuIcon";
import { usePathname, useRouter } from "next/navigation";

/** Màn gốc của 4 tab: không có nút quay lại */
const ROOTS = new Set(["/", "/home", "/explore", "/community", "/dashboard/me"]);

/** Trang "cha" khi không có lịch sử để lùi (mở thẳng từ thông báo, link chia sẻ…) */
function parentOf(path: string) {
  if (/^\/dashboard(\/(studio|blog|vendors|account|new))?$/.test(path)) return "/dashboard/me";
  if (/^\/studio\/[^/]+$/.test(path) || path === "/moments") return "/explore";
  if (path === "/blog") return "/community";
  const up = path.replace(/\/[^/]+$/, "");
  return up || "/";
}

/**
 * Nút ‹ trên header của bản app (chỉ hiện khi <html data-app>): app cài từ web trên iPhone không có nút Back
 * của trình duyệt. Có lịch sử thì lùi lại đúng trang trước, không thì về trang cha.
 */
export function AppBack() {
  const path = usePathname();
  const router = useRouter();
  if (ROOTS.has(path)) return null;
  return (
    <span className="app-only">
      <button
        type="button"
        aria-label="Quay lại"
        className="app-back"
        onClick={() => (window.history.length > 1 ? router.back() : router.push(parentOf(path)))}
      >
        <Icon name="back" className="text-2xl" />
      </button>
    </span>
  );
}
