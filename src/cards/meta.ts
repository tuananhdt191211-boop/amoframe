import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";

/** Ảnh xem trước khi gửi link thư (public/og/thiep-tay-2.jpg, tạo bằng scripts/gen-letter-og.mjs). Không in tên hay nội dung thư lên ảnh. */
export const letterGraph = (title: string, description: string): NonNullable<Metadata["openGraph"]> => ({
  type: "website",
  siteName: SITE_NAME,
  title,
  description,
  images: [{ url: "/og/thiep-tay-2.jpg", width: 1200, height: 630, type: "image/jpeg", alt: "Thiệp thư tay" }],
});
