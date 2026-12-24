import type { Flower } from "./flowers";
import { alexBrush, cormorant, garamond, greatVibes, notoDisplay, pinyon, playfair } from "./fonts";
import type { Template } from "./index";

/**
 * Bộ "Cung điện châu Âu" (tháng 12/2026, chủ web chọn thay cho bộ đĩa men lam): cửa vòm dát vàng mở ra thiệp,
 * bìa là khung vòm vàng kết hoa thật. `id` đã phát hành thì không đổi.
 */

type Row = {
  id: string;
  name: string;
  d: string;
  free?: true;
  e: Template["effect"];
  /** bg, surface, text, muted, accent, deep, panel */
  c: [string, string, string, string, string, string, string];
  wall: string;
  gold: string;
  fl: Flower[];
  f: [{ className: string }, { className: string }];
  r?: Template["reveal"];
};

const ROWS: Row[] = [
  { id: "cung-dien-nga", name: "Cung điện ngà", d: "Cửa vòm ngà dát vàng, hồng trắng và mẫu đơn thật, nắng qua ô cửa", free: true, e: "petals",
    c: ["#f6f0e6", "#fffcf6", "#402d1d", "#7a6650", "#a1722b", "#5b4327", "#74562f"], wall: "#efe6d8", gold: "#e3bd72",
    fl: ["rose-white", "peony-blush", "rose-cream", "rose-peach", "ranunculus-pink"], f: [pinyon, cormorant] },
  { id: "cung-dien-lam", name: "Cung điện lam", d: "Phòng khách Pháp xanh lam nhạt, phào vàng, hoa trắng và xanh bạc", e: "feathers", r: "blur",
    c: ["#edf2f6", "#fbfdfe", "#22344a", "#5b6c80", "#8a6a2f", "#2b415a", "#3f5a78"], wall: "#9db5cb", gold: "#e6c37c",
    fl: ["rose-white", "rose-blue", "anemone-white", "peony-blush", "rose-cream"], f: [alexBrush, garamond] },
  { id: "cung-dien-ngoc-luc", name: "Cung điện ngọc lục", d: "Xanh ngọc lục bảo sâu, vàng rực, hồng trắng nổi bật", e: "gold", r: "zoom",
    c: ["#f3f2e8", "#fdfdf7", "#17362d", "#556b61", "#94702a", "#0d3229", "#1a4b3e"], wall: "#14493d", gold: "#e6bd6c",
    fl: ["rose-white", "rose-cream", "peony-blush", "rose-peach", "rose-white"], f: [greatVibes, notoDisplay] },
  { id: "cung-dien-ruou-vang", name: "Cung điện rượu vang", d: "Đỏ rượu vang và vàng cổ như nhà hát opera, hồng nhung thật", e: "sparkles",
    c: ["#f8efe8", "#fffaf5", "#46161d", "#80595a", "#a8323f", "#4a0d18", "#70182a"], wall: "#6a1424", gold: "#e4b767",
    fl: ["rose-red-3", "rose-peach", "rose-red", "rose-cream", "peony-blush"], f: [pinyon, playfair] },
];

export const CATALOG_PALACE: Template[] = ROWS.map((r) => {
  const [bg, surface, text, muted, accent, deep, panel] = r.c;
  return {
    id: r.id,
    name: r.name,
    description: r.d,
    premium: !r.free,
    layout: "palace",
    opening: "palace",
    reveal: r.r ?? "up",
    textFx: "rise",
    effect: r.e,
    colors: { bg, surface, text, muted, accent, deep, panel },
    nameFont: r.f[0].className,
    headingFont: r.f[1].className,
    ornament: "flowers",
    decor: { flowers: r.fl, style: "corners" },
    palace: { wall: r.wall, gold: r.gold },
  };
});
