"use client";

import { useEffect } from "react";
import { SITE_NAME } from "@/lib/site";
import { reportError } from "@/lib/report-error";

/**
 * Lỗi ở chính layout gốc: thay cả trang, không có globals.css, font hay script ngôn ngữ của site,
 * nên dùng style viết thẳng và in cả hai ngôn ngữ.
 */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    if (!error.digest) reportError(error, "global");
  }, [error]);

  const btn = { padding: "12px 24px", borderRadius: 999, fontSize: 15, fontWeight: 600, cursor: "pointer", textDecoration: "none" } as const;
  return (
    <html lang="vi">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#faf7f3", color: "#1c1917", fontFamily: "-apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif", textAlign: "center", padding: 24 }}>
        <title>Có lỗi · Something went wrong</title>
        <main style={{ maxWidth: 420 }}>
          <p style={{ margin: 0, fontSize: 13, letterSpacing: "0.4em", textTransform: "uppercase", color: "#9f1239" }}>{SITE_NAME}</p>
          <h1 style={{ margin: "28px 0 8px", fontSize: 28, lineHeight: 1.25 }}>Có lỗi khi tải trang</h1>
          <p style={{ margin: 0, fontSize: 15, color: "#78716c" }}>Something went wrong</p>
          <p style={{ margin: "20px 0 0", fontSize: 15, lineHeight: 1.6, color: "#57534e" }}>
            Lỗi này thường chỉ thoáng qua, bạn bấm Thử lại nhé.
            <br />
            This is usually temporary, please try again.
          </p>
          {error.digest && <p style={{ margin: "12px 0 0", fontSize: 12, color: "#a8a29e" }}>Mã lỗi · Error code: {error.digest}</p>}
          <div style={{ marginTop: 28, display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <button type="button" onClick={() => retry()} style={{ ...btn, border: "none", background: "#1c1917", color: "#fff" }}>
              Thử lại · Try again
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- layout gốc đang lỗi: tải lại hẳn trang chủ */}
            <a href="/" style={{ ...btn, border: "1px solid #d6d3d1", color: "#1c1917", background: "#fff" }}>
              Trang chủ · Home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
