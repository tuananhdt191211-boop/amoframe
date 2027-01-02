import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/**
 * /robots.txt. Chặn khu quản lý, quản trị, API, trang xem thử và trang chỉ dùng một lần.
 * KHÔNG chặn /invite (thiệp) hay album Studio: chúng có noindex / quyền riêng, và Zalo, Facebook cần đọc được để hiện ảnh xem trước
 * khi khách chia sẻ link. Ảnh album (/api/studio/media) được mở riêng vì là ảnh xem trước của album công khai.
 */
export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/api/studio/media/"],
      disallow: [
        "/dashboard",
        "/admin",
        "/api/",
        "/preview",
        "/home",
        "/contract/",
        "/appointment/",
        "/film/",
        "/slideshow/",
        "/restaurant",
        "/farm",
        "/pond",
        "/offline",
        "/forgot-password",
        "/reset-password",
        "/en/forgot-password",
        "/en/reset-password",
        "/templates/*/frame",
        "/en/templates/*/frame",
        "/studio/*/*/unlock",
        "/community/*/edit",
      ],
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
