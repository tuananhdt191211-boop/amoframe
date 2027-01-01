import { Be_Vietnam_Pro, Great_Vibes, Imbue, Playfair_Display } from "next/font/google";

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

const imbue = Imbue({
  variable: "--font-imbue",
  subsets: ["latin", "vietnamese"],
  axes: ["opsz"],
  display: "swap",
});

/**
 * Tiêu đề của site: Imbue, chữ có chân nét mảnh, dáng cao và hẹp nên đặt được rất lớn mà câu tiếng Việt vẫn gọn trên điện thoại.
 * Font biến thiên có trục opsz: cỡ nhỏ tự đậm nét mảnh lên cho dễ đọc. Lớp `ft-display` (globals.css) chỉnh cỡ, độ đậm, dòng cao.
 */
export const display = { className: `${imbue.className} ft-display`, style: imbue.style, variable: imbue.variable };

/**
 * Playfair: chữ AMOFRAME của logo, slide chiếu tiệc và mẫu thiệp "playfair".
 * Không preload: trình duyệt chỉ tải kiểu chữ trang thực sự dùng.
 */
export const playfair = Playfair_Display({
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
