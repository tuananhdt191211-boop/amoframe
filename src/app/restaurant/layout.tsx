import type { Metadata, Viewport } from "next";
import "./game.css";

export const metadata: Metadata = {
  title: "Quán Nhỏ Phố Mình",
  description: "Mini game quản lý quán ăn: nấu món Việt, phục vụ khách, trang trí quán và ghé phụ quán hàng xóm.",
};

export const viewport: Viewport = { themeColor: "#fffbeb" };

/** Khung toàn màn hình riêng cho game: không header/footer của site, không .br-theme */
export default function GameLayout({ children }: LayoutProps<"/restaurant">) {
  return <main className="relative h-dvh w-full overflow-hidden bg-[#fdf3e3] select-none">{children}</main>;
}
