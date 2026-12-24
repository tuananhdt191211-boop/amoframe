/** Danh sách chức năng cá nhân dùng chung (không phụ thuộc server, dùng được ở client và server) */

import type { MenuIconName } from "./MenuIcon";

/** Một câu hai ngôn ngữ (như L trong T.tsx, khai báo lại để file này không kéo React) */
export type MenuText = { vi: string; en: string };

export type MenuUser = {
  name: string;
  email: string;
  avatarUrl: string | null;
  isAdmin: boolean;
  /** Hồ sơ Studio nếu đã tạo: role CLIENT không có lịch làm việc */
  studio: { username: string; role: "PHOTOGRAPHER" | "ARTIST" | "CLIENT"; isPublic: boolean } | null;
};

export type MenuItem = { href: string; icon: MenuIconName; label: MenuText; note?: MenuText; match?: (p: string) => boolean; /** Việc của thợ: app Amoframe Thiệp ẩn đi (đã có app Amoframe Studio), web vẫn hiện */ studioWork?: boolean };

/** Các nhóm chức năng cá nhân: dùng cho menu ảnh đại diện (web) và tab "Tôi" (app) */
export function menuGroups(u: MenuUser): { title: MenuText; items: MenuItem[] }[] {
  const creator = !!u.studio && u.studio.role !== "CLIENT";
  return [
    {
      title: { vi: "Thiệp cưới", en: "Invitations" },
      items: [
        { href: "/dashboard", icon: "invite", label: { vi: "Thiệp của tôi", en: "My invitations" }, note: { vi: "Sửa thiệp, khách mời, lời chúc", en: "Edit, guests, wishes" }, match: (p) => p === "/dashboard" || /^\/dashboard\/(?!new|studio|blog|vendors|account|budget|plan|cards|photobook)[^/]+/.test(p) },
        { href: "/dashboard/new", icon: "plus", label: { vi: "Tạo thiệp mới", en: "New invitation" } },
        { href: "/dashboard/cards", icon: "pen", label: { vi: "Thư tay của tôi", en: "My letters" }, note: { vi: "Tỏ tình, sinh nhật, Giáng Sinh, Tết, 8/3, 14/2, kỷ yếu", en: "Love, birthday, Christmas, Tet, Valentine, yearbook" }, match: (p) => p.startsWith("/dashboard/cards") },
        { href: "/dashboard/plan", icon: "clipboard", label: { vi: "Kế hoạch cưới", en: "Wedding plan" }, note: { vi: "Việc cần làm theo từng giai đoạn, có gợi ý", en: "To-dos by stage, with suggestions" }, match: (p) => p === "/dashboard/plan" },
        { href: "/dashboard/budget", icon: "wallet", label: { vi: "Thu chi & tiền mừng", en: "Budget & gifts" }, note: { vi: "Chi tiêu, đặt cọc, ai mừng bao nhiêu", en: "Costs, deposits, who gave what" }, match: (p) => p === "/dashboard/budget" },
        { href: "/dashboard/budget?so=tien-mung", icon: "gift", label: { vi: "Ghi tiền mừng", en: "Record gifts" }, note: { vi: "Tiền, vàng, quà: ghi nhanh từng phong bì", en: "Money, gold, presents: one envelope at a time" }, match: () => false },
      ],
    },
    {
      // Photobook dành cho mọi cặp đôi, không thuộc nhóm thiệp cưới (chủ web yêu cầu)
      title: { vi: "Photobook cặp đôi", en: "Couple photobook" },
      items: [
        { href: "/dashboard/photobook", icon: "book", label: { vi: "Photobook của tôi", en: "My photobooks" }, note: { vi: "Sách ảnh lật trang của hai bạn", en: "Flip-through books of your photos" }, match: (p) => p.startsWith("/dashboard/photobook") },
        { href: "/photobook", icon: "plus", label: { vi: "Làm photobook mới", en: "New photobook" } },
      ],
    },
    {
      title: { vi: "Studio & sáng tạo", en: "Studio & creative" },
      items: [
        {
          href: "/dashboard/studio",
          // Hồ sơ khách tìm thợ là của cặp đôi nên app Thiệp vẫn giữ
          studioWork: u.studio?.role !== "CLIENT",
          icon: "camera",
          label: u.studio ? { vi: "Studio của tôi", en: "My Studio" } : { vi: "Tạo Studio", en: "Create a Studio" },
          note: u.studio
            ? { vi: "Album, hồ sơ, thống kê tuần", en: "Albums, profile, weekly stats" }
            : { vi: "Portfolio miễn phí cho thợ chụp, họa sĩ", en: "Free portfolio for photographers and artists" },
          match: (p) => p === "/dashboard/studio" || /^\/dashboard\/studio\/(?!calendar|saved|contracts|domain|reviews|clients|finance|prints)/.test(p),
        },
        ...(creator
          ? ([
              { href: "/dashboard/studio/calendar", studioWork: true, icon: "calendar", label: { vi: "Lịch làm việc", en: "Bookings calendar" } },
              { href: "/dashboard/studio/contracts", studioWork: true, icon: "contract", label: { vi: "Hợp đồng & thanh toán", en: "Contracts & payments" }, note: { vi: "Báo giá, khách ký online, PDF, thu tiền nhiều đợt", en: "Quotes, online signing, PDF, installments" } },
              { href: "/dashboard/studio/clients", studioWork: true, icon: "users", label: { vi: "Khách hàng", en: "Clients" }, note: { vi: "Hồ sơ khách: lịch, hợp đồng, album, tiền", en: "Client records: bookings, contracts, albums, money" } },
              { href: "/dashboard/studio/finance", studioWork: true, icon: "wallet", label: { vi: "Thu chi & công nợ", en: "Income & debts" }, note: { vi: "Lãi từng tháng, khách còn nợ", en: "Monthly profit, money owed" } },
              { href: "/dashboard/studio/prints", studioWork: true, icon: "printer", label: { vi: "Đơn in ảnh", en: "Print orders" }, note: { vi: "Khách đặt in ảnh, khung, album trong album", en: "Clients order prints, frames, photo books" } },
              { href: "/dashboard/studio/reviews", studioWork: true, icon: "star", label: { vi: "Đánh giá từ khách", en: "Client reviews" }, note: { vi: "Gửi link mời, sao hiện trên trang Studio", en: "Invite links, stars on your Studio page" } },
              { href: "/dashboard/studio/domain", studioWork: true, icon: "domain", label: { vi: "Tên miền riêng", en: "Custom domain" }, note: { vi: "album.tenstudio.vn mở thẳng Studio của bạn", en: "album.yourstudio.com opens your Studio" } },
            ] satisfies MenuItem[])
          : []),
        ...(u.studio?.role !== "CLIENT" ? ([{ href: "/apps#studio", icon: "install", label: { vi: "Tải app Amoframe Studio", en: "Get the Amoframe Studio app" }, note: { vi: "App riêng cho studio, thợ ảnh, họa sĩ", en: "For studios, photographers, artists" }, match: () => false }] satisfies MenuItem[]) : []),
        { href: "/dashboard/studio/saved", icon: "bookmark", label: { vi: "Tác phẩm đã lưu", en: "Saved works" } },
        ...(u.studio?.isPublic ? ([{ href: `/studio/${u.studio.username}`, icon: "external", label: { vi: "Trang Studio công khai", en: "Public Studio page" } }] satisfies MenuItem[]) : []),
      ],
    },
    {
      title: { vi: "Nội dung của tôi", en: "My content" },
      items: [
        { href: "/dashboard/blog", icon: "pen", label: { vi: "Bài blog của tôi", en: "My blog posts" } },
        { href: "/dashboard/vendors", icon: "store", label: { vi: "Trang dịch vụ cưới", en: "Wedding vendor pages" }, note: { vi: "Đăng ký, nhận quản lý trang", en: "Register or claim a page" } },
      ],
    },
    {
      title: { vi: "Cài đặt", en: "Settings" },
      items: [{ href: "/dashboard/account#thong-bao", icon: "bell", label: { vi: "Thông báo trên điện thoại", en: "Phone notifications" }, note: { vi: "Lịch chụp, theo dõi, lượt thích, bình luận", en: "Bookings, follows, likes, comments" } }],
    },
  ];
}

