import { Anton, VT323 } from "next/font/google";
import { cormorant, dancing, garamond, greatVibes, mali, montserrat, pacifico, patrickHand, playfair, prata, quicksand, xanhMono } from "@/templates/fonts";
import type { FontKey } from "./designs";

const anton = Anton({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });
const vt323 = VT323({ subsets: ["latin", "vietnamese"], weight: "400", display: "swap", preload: false });

/** Lớp chữ + hệ số cỡ để các font trông to bằng nhau */
export const FONTS: Record<FontKey, { cls: string; k: number }> = {
  playfair: { cls: playfair.className, k: 1 },
  cormorant: { cls: cormorant.className, k: 1.16 },
  anton: { cls: anton.className, k: 1 },
  patrick: { cls: patrickHand.className, k: 1.14 },
  mali: { cls: mali.className, k: 0.96 },
  dancing: { cls: dancing.className, k: 1.18 },
  vt323: { cls: vt323.className, k: 1.24 },
  garamond: { cls: garamond.className, k: 1.1 },
  pacifico: { cls: pacifico.className, k: 0.94 },
  montserrat: { cls: montserrat.className, k: 0.86 },
  xanh: { cls: xanhMono.className, k: 0.94 },
  greatVibes: { cls: greatVibes.className, k: 1.3 },
  quicksand: { cls: quicksand.className, k: 0.98 },
  prata: { cls: prata.className, k: 0.96 },
};
