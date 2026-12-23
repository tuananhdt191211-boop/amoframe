import {
  Allura,
  Birthstone,
  Charm,
  Charmonman,
  Dancing_Script,
  Edu_QLD_Hand,
  Itim,
  Lavishly_Yours,
  Lobster,
  Mali,
  Mynerve,
  Pacifico,
  Pangolin,
  Patrick_Hand,
  Playpen_Sans,
  Praise,
  Sriracha,
  Style_Script,
} from "next/font/google";

// Nét chữ của thiệp thư tay. Mọi font đều có bộ ký tự tiếng Việt; preload: false để trình duyệt chỉ tải font mà lá thư đang xem dùng.
// next/font yêu cầu tham số viết trực tiếp (literal), không dùng biến.
const dancing = Dancing_Script({ subsets: ["latin", "vietnamese"], display: "swap", preload: false });
const patrick = Patrick_Hand({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
const mali = Mali({ subsets: ["latin", "vietnamese"], weight: ["400", "600"], display: "swap", preload: false });
const mynerve = Mynerve({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
const itim = Itim({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
const sriracha = Sriracha({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
const pangolin = Pangolin({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
const charm = Charm({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
const playpen = Playpen_Sans({ subsets: ["latin", "vietnamese"], display: "swap", preload: false });
const edu = Edu_QLD_Hand({ subsets: ["latin", "vietnamese"], adjustFontFallback: false, display: "swap", preload: false });

const pacifico = Pacifico({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
const lobster = Lobster({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
const allura = Allura({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
const birthstone = Birthstone({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
const charmonman = Charmonman({ subsets: ["latin", "vietnamese"], weight: "700", display: "swap", preload: false });
const lavishly = Lavishly_Yours({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
const praise = Praise({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
const style = Style_Script({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });

/** Bộ chữ: tiêu đề + nội dung. ts / bs: hệ số cỡ chữ để các font trông to bằng nhau */
export type Hand = { vi: string; title: string; body: string; ts: number; bs: number };

/** Đừng đổi thứ tự hay xóa: mẫu thiệp trỏ tới theo số thứ tự (catalog.ts) */
export const HANDS: Hand[] = [
  { vi: "Nét mềm", title: pacifico.className, body: dancing.className, ts: 0.84, bs: 1.12 },
  { vi: "Nét học trò", title: patrick.className, body: patrick.className, ts: 1.12, bs: 1.06 },
  { vi: "Nét tròn", title: lobster.className, body: mali.className, ts: 0.94, bs: 0.9 },
  { vi: "Nét bay", title: allura.className, body: charm.className, ts: 1.24, bs: 0.98 },
  { vi: "Nét bút bi", title: style.className, body: mynerve.className, ts: 1.12, bs: 0.96 },
  { vi: "Nét thân thương", title: charmonman.className, body: itim.className, ts: 0.92, bs: 1 },
  { vi: "Nét lãng mạn", title: lavishly.className, body: dancing.className, ts: 1.28, bs: 1.12 },
  { vi: "Nét vui", title: praise.className, body: pangolin.className, ts: 1.14, bs: 1 },
  { vi: "Nét tự nhiên", title: birthstone.className, body: sriracha.className, ts: 1.24, bs: 0.96 },
  { vi: "Nét gọn gàng", title: dancing.className, body: edu.className, ts: 1.08, bs: 1.02 },
  { vi: "Nét dễ thương", title: playpen.className, body: playpen.className, ts: 0.84, bs: 0.88 },
];
