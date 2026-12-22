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
        background: "radial-gradient(circle at 20% 10%, #ffe4e6, transparent 45%), radial-gradient(circle at 90% 20%, #ffedd5, transparent 40%), #fff7f5",
        color: "#1c1917",
        fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- biểu tượng đã lưu sẵn trong service worker */}
      <img src="/app/thiep-192.png" alt="" width={72} height={72} style={{ borderRadius: 20, boxShadow: "0 10px 30px rgb(60 40 30 / .28)" }} />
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
          borderRadius: 999,
          background: "linear-gradient(90deg, #f43f5e, #fb923c)",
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
