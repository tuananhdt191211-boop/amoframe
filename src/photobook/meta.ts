import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";

/** Ảnh xem trước khi gửi link sách (public/og/photobook.jpg, tạo bằng scripts/gen-photobook-og.mjs). Không lộ tên hay ảnh của cặp đôi. */
export const bookGraph = (title: string, description: string): NonNullable<Metadata["openGraph"]> => ({
  type: "website",
  siteName: SITE_NAME,
  title,
  description,
  images: [{ url: "/og/photobook.jpg", width: 1200, height: 630, type: "image/jpeg", alt: "Photobook cặp đôi" }],
});
