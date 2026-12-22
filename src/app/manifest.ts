import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/site";

/**
 * App thứ hai, Amoframe Studio, có manifest riêng (mobile/public/manifest.webmanifest, chạy ở /studio-app); trang tải cả hai: /apps.
 * Khai báo web app (PWA): cài lên màn hình chính điện thoại (Android: nút "Cài ứng dụng";
 * iPhone: Safari → Chia sẻ → Thêm vào MH chính). Mở thẳng vào khu quản lý, toàn màn hình.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/dashboard",
    name: APP_NAME,
    short_name: APP_NAME,
    description: "Tạo thiệp cưới online, album ảnh, Studio cho nhiếp ảnh gia và cộng đồng cưới.",
    lang: "vi",
    dir: "ltr",
    start_url: "/?nguon=app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fff7f5",
    theme_color: "#f43f5e",
    categories: ["lifestyle", "photo", "social"],
    icons: [
      { src: "/app/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Nhấn giữ biểu tượng app (Android) hiện các lối tắt này
    shortcuts: [
      { name: "Tạo thiệp mới", short_name: "Tạo thiệp", url: "/dashboard/new", icons: [{ src: "/app/shortcut-96.png", sizes: "96x96" }] },
      { name: "Studio của tôi", short_name: "Studio", url: "/dashboard/studio", icons: [{ src: "/app/shortcut-96.png", sizes: "96x96" }] },
      { name: "Lịch làm việc", short_name: "Lịch", url: "/dashboard/studio/calendar", icons: [{ src: "/app/shortcut-96.png", sizes: "96x96" }] },
      { name: "Cộng đồng", short_name: "Cộng đồng", url: "/community", icons: [{ src: "/app/shortcut-96.png", sizes: "96x96" }] },
    ],
  };
}
