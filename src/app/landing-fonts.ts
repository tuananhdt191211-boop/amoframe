import { Be_Vietnam_Pro, Great_Vibes, Playfair_Display } from "next/font/google";

/*
 * Font dùng chung giữa giao diện site và mẫu thiệp (src/templates/fonts.ts re-export lại các font này).
 * Mỗi font chỉ được khai báo một lần: hai lần gọi next/font cho cùng một font là hai bộ file,
 * trình duyệt sẽ tải trùng.
 */

/** Chữ chính của toàn site (body), preload vì trang nào cũng dùng */
export const beVietnam = Be_Vietnam_Pro({
  variable: "--font-be-vietnam",
  subsets: ["latin", "vietnamese"],
  weight: ["300", "400", "500", "600", "700"],
});

/**
 * Tiêu đề có chân (trang chủ, đăng nhập, mẫu thiệp "playfair"). Font biến thiên: một file cho mọi độ đậm.
 * Không preload: trình duyệt chỉ tải kiểu chữ trang thực sự dùng.
 */
export const display = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin", "vietnamese"],
  style: ["normal", "italic"],
  display: "swap",
  preload: false,
});

/** Chữ viết tay của logo và mẫu thiệp "greatVibes" */
export const script = Great_Vibes({
  subsets: ["latin", "vietnamese"],
  weight: "400",
  display: "swap",
  preload: false,
});
