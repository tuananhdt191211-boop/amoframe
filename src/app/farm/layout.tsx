import type { Metadata, Viewport } from "next";
import "../restaurant/game.css";
import "./farm.css";

export const metadata: Metadata = {
  title: "Nông Trại Nhà Mình",
  description: "Mini game nông trại: gieo hạt, chăm cây, nuôi gà vịt bò cừu, thu hoạch mang về bếp của quán và ghé vườn bạn bè.",
};

export const viewport: Viewport = { themeColor: "#bbf7d0" };

/** Khung toàn màn hình riêng cho game: không header/footer của site, không .br-theme */
export default function FarmLayout({ children }: LayoutProps<"/farm">) {
  return <main className="relative h-dvh w-full overflow-hidden bg-[#a3e635] select-none">{children}</main>;
}
