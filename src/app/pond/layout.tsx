import type { Metadata, Viewport } from "next";
import "../restaurant/game.css";
import "../farm/farm.css";
import "./pond.css";

export const metadata: Metadata = {
  title: "Ao Cá Nhà Mình",
  description: "Mini game nuôi cá: thả cá giống, cho ăn, dọn ao, vớt cá mang về bếp của quán và ghé ao bạn bè.",
};

export const viewport: Viewport = { themeColor: "#a5f3fc" };

/** Khung toàn màn hình riêng cho game: không header/footer của site, không .br-theme */
export default function PondLayout({ children }: LayoutProps<"/pond">) {
  return <main className="relative h-dvh w-full overflow-hidden bg-[#22d3ee] select-none">{children}</main>;
}
