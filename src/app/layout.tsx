import { Suspense } from "react";
import { SiteMusic } from "@/components/HomeMusic";
import { getHomeTracks } from "@/lib/home-music";
import type { Metadata, Viewport } from "next";
import { PwaRegister } from "@/components/pwa/PwaRegister";
import { AppTabBar } from "@/components/app/AppTabBar";
import { ErrorReporter } from "@/components/ErrorReporter";
import { MotionRoot } from "@/components/motion/MotionRoot";
import { PageBeacon } from "@/components/PageBeacon";
import { UploadDock } from "@/components/studio/UploadDock";
import { APP_MODE_SCRIPT } from "@/components/app/app-mode";
import { APP_NAME, SITE_NAME, siteUrl } from "@/lib/site";
import { shareGraph } from "@/lib/share-image";
import { HOME_DESCRIPTION, HOME_TITLE } from "@/lib/site";
import { SITE_LANG_SCRIPT } from "@/lib/site-lang";
import { beVietnam, display, playfair } from "./landing-fonts";
import "./globals.css";
import "./site.css";
import "./bright-theme.css";
import "./motion.css";
import "./app-shell.css";
import "./app-theme.css";

export const metadata: Metadata = {
  // Link tuyệt đối cho hreflang / canonical (bản tiếng Anh /en, src/lib/site-lang.ts)
  metadataBase: new URL(siteUrl()),
  title: { default: HOME_TITLE, template: `%s | ${SITE_NAME}` },
  description: HOME_DESCRIPTION,
  applicationName: SITE_NAME,
  // iPhone: "Thêm vào MH chính" mở toàn màn hình với tên ngắn này
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
  formatDetection: { telephone: false },
  // Ảnh xem trước mặc định khi chia sẻ; trang có ảnh riêng (thiệp, album, bài viết, mẫu thiệp) tự khai báo
  openGraph: shareGraph("home", "vi", { title: HOME_TITLE, description: HOME_DESCRIPTION }),
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  // App đã cài: thanh trạng thái trắng liền với header (app-theme.css); trong trình duyệt cũng nền trắng
  themeColor: [{ media: "(display-mode: standalone)", color: "#ffffff" }, { color: "#ffffff" }],
  // Bản app vẽ tràn cả vùng tai thỏ / thanh home; app-shell.css chừa khoảng bằng env(safe-area-inset-*)
  viewportFit: "cover",
};

async function BackgroundMusic() {
  const tracks = await getHomeTracks().catch((error) => {
    console.error("Unable to load background music", error);
    return [];
  });
  return tracks.length ? <SiteMusic tracks={tracks} /> : null;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-app do script trong <head> đặt trước khi vẽ (chỉ khi chạy như app), nên React không so thuộc tính này
    <html lang="vi" className={`${beVietnam.variable} ${display.variable} ${playfair.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: APP_MODE_SCRIPT }} />
        {/* Ngôn ngữ giao diện (trang /en hoặc nút VI / EN): đặt trước khi vẽ để <T> không nháy chữ */}
        <script dangerouslySetInnerHTML={{ __html: SITE_LANG_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        {children}
        <Suspense fallback={null}>
          <BackgroundMusic />
        </Suspense>
        <AppTabBar />
        <PwaRegister />
        <ErrorReporter />
        <PageBeacon />
        {/* Chuyển động khi cuộn của các trang site */}
        <MotionRoot />
        {/* Ô tiến độ tải ảnh Studio chạy ngầm (chỉ hiện khi có ảnh trong hàng đợi) */}
        <UploadDock />
      </body>
    </html>
  );
}
