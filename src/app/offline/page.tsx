import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = { title: "Mất kết nối", robots: { index: false } };

/**
 * Trang service worker (public/sw.js) hiện khi mở app lúc mất mạng. Tĩnh, kiểu viết thẳng trong thẻ
 * để vẫn đẹp kể cả khi file CSS chưa được lưu trên máy.
 */
export default function OfflinePage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
        padding: 24,
        textAlign: "center",
        background: "#ffffff",
        color: "#1c1917",
        fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- biểu tượng đã lưu sẵn trong service worker */}
      <img src="/app/thiep-192.png" alt="" width={72} height={72} style={{ borderRadius: 20 }} />
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Bạn đang mất kết nối mạng</h1>
      <p style={{ margin: 0, maxWidth: 320, lineHeight: 1.6, color: "#57534e" }}>
        {SITE_NAME} cần Internet để tải thiệp và ảnh. Kiểm tra Wi‑Fi hoặc 4G rồi thử lại nhé.
      </p>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- cần tải lại cả trang khi có mạng lại, không điều hướng mềm */}
      <a
        href="/"
        style={{
          marginTop: 8,
          padding: "12px 24px",
          borderRadius: 8,
          background: "#1c1917",
          color: "#fff",
          fontWeight: 600,
          textDecoration: "none",
        }}
      >
        Thử lại
      </a>
    </main>
  );
}
