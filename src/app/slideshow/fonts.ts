import {
  alexBrush,
  allura,
  beVietnam,
  cormorant,
  dancing,
  garamond,
  greatVibes,
  josefin,
  montserrat,
  patrickHand,
  pinyon,
  playfair,
  prata,
  quicksand,
} from "@/templates/fonts";
import type { SlideFont } from "@/lib/slideshow-slides";

/** Font của chữ trên slide thiết kế (SLIDE_FONTS): next/font tải theo nhu cầu, mọi font có dấu tiếng Việt */
export const SLIDE_FONT_FAMILY: Record<SlideFont, string> = {
  playfair: playfair.style.fontFamily,
  cormorant: cormorant.style.fontFamily,
  prata: prata.style.fontFamily,
  garamond: garamond.style.fontFamily,
  greatVibes: greatVibes.style.fontFamily,
  dancing: dancing.style.fontFamily,
  pinyon: pinyon.style.fontFamily,
  alexBrush: alexBrush.style.fontFamily,
  allura: allura.style.fontFamily,
  patrickHand: patrickHand.style.fontFamily,
  montserrat: montserrat.style.fontFamily,
  josefin: josefin.style.fontFamily,
  quicksand: quicksand.style.fontFamily,
  beVietnam: beVietnam.style.fontFamily,
};
