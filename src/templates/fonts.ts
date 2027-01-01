import {
  Alex_Brush,
  Allura,
  Bonheur_Royale,
  Corinthia,
  Cormorant_Garamond,
  Dancing_Script,
  EB_Garamond,
  Fraunces,
  Imperial_Script,
  Italianno,
  Josefin_Sans,
  Lobster,
  Lora,
  Mali,
  Montserrat,
  Noto_Serif_Display,
  Pacifico,
  Oswald,
  Patrick_Hand,
  Pinyon_Script,
  Playfair_Display_SC,
  Prata,
  Quicksand,
  Xanh_Mono,
  Yeseva_One,
} from "next/font/google";

// Ba font này dùng chung với giao diện site: khai báo một lần ở landing-fonts.ts để không tải trùng
export { beVietnam, playfair, script as greatVibes } from "@/app/landing-fonts";

// Mọi font đều có bộ ký tự tiếng Việt (font hệ thống làm vỡ dấu, đừng dùng).
// preload: false vì file này được import ở mọi trang có mẫu thiệp: trình duyệt chỉ tải font mà trang thực sự dùng.
// Lưu ý: next/font yêu cầu tham số viết trực tiếp (literal), không dùng biến.

export const dancing = Dancing_Script({ subsets: ["latin", "vietnamese"], display: "swap", preload: false });
export const pinyon = Pinyon_Script({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
export const cormorant = Cormorant_Garamond({ subsets: ["latin", "vietnamese"], weight: ["400", "600"], style: ["normal", "italic"], display: "swap", preload: false });
export const oswald = Oswald({ subsets: ["latin", "vietnamese"], display: "swap", preload: false });
export const patrickHand = Patrick_Hand({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
export const lobster = Lobster({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
export const montserrat = Montserrat({ subsets: ["latin", "vietnamese"], weight: ["300", "500", "800"], display: "swap", preload: false });
export const pacifico = Pacifico({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
export const lora = Lora({ subsets: ["latin", "vietnamese"], style: ["normal", "italic"], display: "swap", preload: false });

// Chữ viết tay
export const alexBrush = Alex_Brush({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
export const italianno = Italianno({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
export const imperial = Imperial_Script({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
export const allura = Allura({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
export const corinthia = Corinthia({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
export const bonheur = Bonheur_Royale({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
export const mali = Mali({ subsets: ["latin", "vietnamese"], weight: ["400", "600"], display: "swap", preload: false });

// Tiêu đề
export const prata = Prata({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
export const garamond = EB_Garamond({ subsets: ["latin", "vietnamese"], style: ["normal", "italic"], display: "swap", preload: false });
export const josefin = Josefin_Sans({ subsets: ["latin", "vietnamese"], weight: ["300", "400", "600"], display: "swap", preload: false });
export const quicksand = Quicksand({ subsets: ["latin", "vietnamese"], weight: ["400", "600"], display: "swap", preload: false });
export const notoDisplay = Noto_Serif_Display({ subsets: ["latin", "vietnamese"], weight: ["300", "500"], style: ["normal", "italic"], display: "swap", preload: false });
export const fraunces = Fraunces({ subsets: ["latin", "vietnamese"], style: ["normal", "italic"], display: "swap", preload: false });
export const yeseva = Yeseva_One({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
// Máy đánh chữ (thiệp cách tân): Xanh Mono do người Việt thiết kế, đủ dấu tiếng Việt
export const xanhMono = Xanh_Mono({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
export const playfairSC =Playfair_Display_SC({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
