import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Trang động vừa xem được giữ 30 giây trong bộ nhớ của trình duyệt: chuyển qua lại giữa các tab
    // (Trang chủ, Khám phá, Cộng đồng, Tôi) hiện ngay như app, không chờ máy chủ render lại mỗi lần.
    // Server action gọi updateTag/refresh vẫn làm mới ngay, nên thay đổi của chính mình không bị cũ.
    staleTimes: { dynamic: 30 },
  },
  // Ảnh tĩnh trong public/ (hoa, ảnh mẫu, giấy) mặc định bị Vercel gửi "max-age=0": trình duyệt hỏi lại máy chủ mỗi lần.
  // Cho cache 30 ngày (+ dùng bản cũ trong lúc kiểm tra lại); đổi ảnh thì đặt tên file mới.
  // App Studio cài từ web: file có thật trong public/studio-app được trả trước, mọi màn còn lại về index.html.
  // Bỏ qua _expo / assets để file cũ đã xóa trả 404 thay vì trang HTML.
  async rewrites() {
    return ["/studio-app", "/studio-app/:path((?!_expo/|assets/|pwa/).*)"].map((source) => ({ source, destination: "/studio-app/index.html" }));
  },
  async headers() {
    const cache = [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=604800" }];
    return [
      ...["/hoa/:path*", "/phim/:path*", "/mau/:path*", "/giay/:path*", "/thiep-tay/:path*", "/nhac-thu/:path*", "/photobook/:file*.webp", "/app/:path*"].map((source) => ({ source, headers: cache })),
      // Tên file có mã băm: không bao giờ đổi nội dung
      ...["/studio-app/_expo/:path*", "/studio-app/assets/:path*"].map((source) => ({ source, headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] })),
      // Service worker của web app: trình duyệt luôn hỏi bản mới để cập nhật kịp
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
  // Font tiếng Việt nhúng vào PDF hợp đồng (đọc bằng fs lúc chạy, trình gom file không tự thấy)
  outputFileTracingIncludes: {
    "/api/hop-dong/*/pdf": ["./src/assets/fonts/*.ttf"],
    // Ảnh xem trước khi chia sẻ link thiệp
    "/invite/*/share-image": ["./src/assets/fonts/**/*.ttf", "./public/mo-thiep/*/still.webp"],
    "/templates/*/share-image": ["./src/assets/fonts/**/*.ttf", "./public/thiep-mau/*.webp"],
    // Biểu tượng dự phòng khi studio chưa có ảnh đại diện (album thành app)
    "/api/studio/album-app/*/icon": ["./public/app/thiep-512.png"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
