import { ViewTransition } from "react";

/**
 * Chuyển trang trong khu quản lý (tab Trang chủ ↔ Tôi…): như src/app/template.tsx, header của layout đứng yên.
 * template.tsx được dựng lại mỗi lần đổi trang nên enter/exit chạy; router.refresh() không dựng lại nên không nháy.
 * Header được neo đứng yên (site.css, view-transition-name: site-header). Trình duyệt chưa hỗ trợ thì đổi trang như cũ.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      {children}
    </ViewTransition>
  );
}
