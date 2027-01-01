import { Dancing_Script } from "next/font/google";
import type { CollageFont } from "@/lib/studio-collage";

const dancing = Dancing_Script({ subsets: ["latin", "vietnamese"], display: "swap", preload: false });

/** Font dòng chữ của ảnh ghép; serif và sans là font sẵn có của site (layout.tsx) */
export const COLLAGE_FONT_FAMILY: Record<CollageFont, string> = {
  serif: "var(--font-playfair), Georgia, serif",
  sans: "var(--font-be-vietnam), system-ui, sans-serif",
  script: dancing.style.fontFamily,
};
