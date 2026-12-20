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
  async headers() {
    const cache = [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=604800" }];
    return [
      ...["/hoa/:path*", "/mau/:path*", "/giay/:path*", "/app/:path*"].map((source) => ({ source, headers: cache })),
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
    "/invite/*/opengraph-image": ["./src/assets/fonts/*.ttf"],
    // Biểu tượng dự phòng khi studio chưa có ảnh đại diện (album thành app)
    "/api/studio/album-app/*/icon": ["./public/app/icon-512.png"],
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
