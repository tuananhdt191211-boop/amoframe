import { alexBrush, bonheur, cormorant, corinthia, dancing, garamond, greatVibes, lora, notoDisplay, pinyon, playfair, prata, yeseva } from "./fonts";
import type { CraftKind } from "./craft-paint";
import type { Template } from "./index";

/**
 * Bộ sưu tập "Nghề Việt" (tháng 12/2026): chủ web muốn màn mở và bìa có gu riêng chỉ Amoframe có.
 * Mỗi thiệp mang hoa văn sinh từ tên hai bạn và ngày cưới (motif.ts), làm bằng một nghề thủ công Việt:
 * thêu lụa, khảm trai, in mộc bản Đông Hồ, vẽ men lam. `id` đã phát hành thì không đổi.
 */

type Row = {
  id: string;
  name: string;
  d: string;
  free?: true;
  k: CraftKind;
  e: Template["effect"];
  /** bg, surface, text, muted, accent, deep, panel */
  c: [string, string, string, string, string, string, string];
  /** 8 màu theo vai: hoa chú rể nhạt / đậm, hoa cô dâu nhạt / đậm, lá, cành, nhụy, chim én */
  tones: [string, string, string, string, string, string, string, string];
  ground: string;
  f: [{ className: string }, { className: string }];
  r?: Template["reveal"];
};

const ROWS: Row[] = [
  // ───────── Thêu lụa ─────────
  { id: "theu-lua-nga", name: "Thêu lụa ngà", d: "Kim chỉ thêu tên hai bạn lên lụa ngà, hoa văn riêng cho từng cặp đôi", free: true, k: "theu", e: "petals",
    c: ["#f5ecdc", "#fdf8ee", "#43281f", "#7d6353", "#b8455c", "#6b2a35", "#8f3547"], ground: "#f3e9d6",
    tones: ["#f9d5d6", "#c94f68", "#fdf0d5", "#dd9a45", "#93ac7a", "#54703f", "#d8a840", "#33466e"], f: [greatVibes, cormorant] },
  { id: "theu-lua-dieu", name: "Thêu lụa điều", d: "Lụa đỏ điều thêu chỉ vàng và chỉ hồng, hợp lễ vu quy", k: "theu", e: "gold",
    c: ["#8f1720", "#a3222b", "#fff0d8", "#f0c9b0", "#f0c264", "#4f0a10", "#74101a"], ground: "#98151f",
    tones: ["#ffe9b8", "#e0a02f", "#ffd9d2", "#ee7f78", "#e3c878", "#b98a35", "#fff1c4", "#ffe2a0"], f: [pinyon, garamond] },
  { id: "theu-lua-cham", name: "Thêu lụa chàm", d: "Lụa chàm đêm, chỉ bạc và chỉ hồng phấn, đôi én bạc", k: "theu", e: "stars", r: "blur",
    c: ["#1d2a44", "#27365a", "#f3ecdf", "#b9c0d0", "#e3b6b0", "#101a2e", "#31426b"], ground: "#1f2d4c",
    tones: ["#fbe3e1", "#d98e95", "#eef3fb", "#9db4d8", "#9fb8a4", "#6f8f7d", "#ecd08e", "#dfe6f2"], f: [alexBrush, cormorant] },
  { id: "theu-lua-ngoc", name: "Thêu lụa ngọc", d: "Lụa xanh ngọc non thêu sen trắng, mẫu đơn hồng đào", k: "theu", e: "butterflies", r: "zoom",
    c: ["#e4eee4", "#f6fbf5", "#23382e", "#5b7365", "#c0655a", "#27493a", "#3d6652"], ground: "#d7e6d8",
    tones: ["#ffffff", "#efb9b4", "#ffe3cf", "#e07f62", "#6f9d76", "#3b6b50", "#e0a93f", "#2f5a55"], f: [corinthia, lora] },

  // ───────── Khảm trai ─────────
  { id: "kham-son-then", name: "Khảm trai sơn then", d: "Vỏ trai óng ánh khảm trên sơn then đen, tên thếp vàng", free: true, k: "kham", e: "gold",
    c: ["#14100f", "#211a18", "#f6ecdb", "#b9a994", "#dcb566", "#0b0807", "#2c221e"], ground: "#120d0c",
    tones: ["#ffe3ea", "#d7b4d9", "#e3fbef", "#a9d4d6", "#cfeedd", "#8fc3b0", "#e9c46a", "#dfe9ff"], f: [playfair, cormorant] },
  { id: "kham-son-son", name: "Khảm trai sơn son", d: "Sơn son đỏ thắm, hoa vỏ trai ánh hồng và ngọc", k: "kham", e: "sparkles",
    c: ["#5e0d10", "#731518", "#fdeed9", "#e2b9a0", "#efc36b", "#360508", "#851c1d"], ground: "#6a0c10",
    tones: ["#fff0ea", "#ffc7c4", "#f3fff4", "#bfe6d2", "#f3ecc9", "#d6bf86", "#f0c96f", "#fff3dc"], f: [pinyon, notoDisplay] },
  { id: "kham-son-luc", name: "Khảm trai sơn lục", d: "Sơn xanh lục bảo sâu, vỏ trai ánh tím, dát vàng", k: "kham", e: "fireflies", r: "zoom",
    c: ["#0c2a23", "#12382f", "#eef6ea", "#a5bfb2", "#d9ba6e", "#061814", "#1a473b"], ground: "#07241d",
    tones: ["#f3e2ff", "#c3a9e6", "#fff0f3", "#eab3c4", "#c8f0dc", "#7fc4a4", "#e6c572", "#e6f6ff"], f: [bonheur, garamond] },
  { id: "kham-dem-lam", name: "Khảm trai đêm lam", d: "Sơn lam đêm như mặt hồ, hoa trai ánh bạc", k: "kham", e: "stars", r: "blur",
    c: ["#0f1a33", "#182647", "#eef2fb", "#aab6d0", "#d8c08a", "#080f20", "#22335c"], ground: "#0b1630",
    tones: ["#e4efff", "#9fc0ec", "#ffeaf4", "#dcaed0", "#d2f2ee", "#8bc0c8", "#e8d39a", "#f2f6ff"], f: [greatVibes, prata] },

  // ───────── Mộc bản ─────────
  { id: "moc-giay-diep", name: "Mộc bản giấy điệp", d: "Tranh khắc gỗ kiểu Đông Hồ, in từng bản màu lên giấy điệp óng ánh", free: true, k: "moc", e: "none",
    c: ["#f3e7cd", "#faf2df", "#2b1c16", "#75604f", "#c23a2b", "#5b2418", "#9c2f22"], ground: "#f4e8cf",
    tones: ["#e8806a", "#cf3a2c", "#f3c24f", "#e39a26", "#7fa06a", "#3f6b4f", "#e8b53c", "#2f5d7c"], f: [yeseva, lora] },
  { id: "moc-hoa-hoe", name: "Mộc bản hoa hòe", d: "Giấy nhuộm vàng hoa hòe, mực đỏ sỏi son và xanh chàm", k: "moc", e: "petals",
    c: ["#f2cf7c", "#fae3a8", "#33200f", "#6f5327", "#b3331f", "#6b3a10", "#8f2c1a"], ground: "#f1cb73",
    tones: ["#f2937a", "#c43520", "#fff1cf", "#f4e0ae", "#6f9a77", "#2f6350", "#c43520", "#27506e"], f: [yeseva, playfair] },
  { id: "moc-hong-dieu", name: "Mộc bản hồng điều", d: "Giấy hồng điều ngày Tết, hoa vàng ngà, nét in màu ngà", k: "moc", e: "lanterns", r: "zoom",
    c: ["#a8231f", "#b93029", "#fff0d6", "#f6cdae", "#f5c55c", "#5f0f0e", "#8a1a18"], ground: "#a9211d",
    tones: ["#ffd98a", "#f0b23e", "#fff0d6", "#f6d9a8", "#5f8a63", "#2f5f4a", "#ffe6a6", "#fff0d6"], f: [yeseva, cormorant] },
  { id: "moc-cham-tram", name: "Mộc bản chàm trầm", d: "Giấy ngà in hai sắc chàm và hồng đất, trầm và hiện đại", k: "moc", e: "leaves", r: "slide",
    c: ["#ece8dd", "#f8f5ed", "#1f2a3a", "#5d6675", "#b2553f", "#22334a", "#2f4866"], ground: "#ebe6d8",
    tones: ["#dc9a86", "#b2553f", "#8fa9c4", "#34557d", "#8a9a86", "#4a6158", "#c98f4a", "#24405f"], f: [prata, garamond] },

  // ───────── Men lam ─────────
  { id: "lam-bat-trang", name: "Men lam Bát Tràng", d: "Đĩa sứ trắng vẽ men lam, bút lông viết tên hai bạn khi đĩa xoay", free: true, k: "lam", e: "none",
    c: ["#eef1f3", "#fbfcfc", "#17284a", "#596884", "#1f4a9c", "#1b2c4e", "#1d3f86"], ground: "#f6f7f5",
    tones: ["#7fa3d8", "#1f4aa0", "#8fb0de", "#17408f", "#4a78bf", "#16367c", "#1f4aa0", "#122f70"], f: [dancing, cormorant] },
  { id: "lam-chu-dau", name: "Gốm hoa nâu", d: "Men ngà vẽ hoa nâu và hoa lam, chất gốm Chu Đậu xưa", k: "lam", e: "leaves",
    c: ["#f0e6d4", "#fbf5e9", "#3b2417", "#7a6350", "#93431f", "#46291a", "#70361c"], ground: "#f3ead8",
    tones: ["#cf8a5c", "#93431f", "#7d9cc4", "#2c5290", "#8d8a52", "#565a2c", "#93431f", "#5a2a16"], f: [bonheur, garamond] },
  { id: "lam-men-ngoc", name: "Men ngọc", d: "Đĩa men ngọc xanh dịu, nét vẽ lục đậm, dáng thanh", k: "lam", e: "feathers", r: "blur",
    c: ["#e3ece4", "#f5faf5", "#1d352d", "#587066", "#2f7360", "#1c3a31", "#2b5f50"], ground: "#d9e8dc",
    tones: ["#7fb59f", "#2a6b58", "#94bfae", "#1f5a4a", "#5c9a80", "#1f5243", "#2a6b58", "#173f35"], f: [alexBrush, lora] },
  { id: "lam-phan-hong", name: "Sứ phấn hồng", d: "Sứ trắng vẽ phấn hồng và lam nhạt, ngọt và cổ", k: "lam", e: "petals", r: "zoom",
    c: ["#f8efee", "#fffafa", "#43262e", "#836570", "#b5476a", "#4e2836", "#96395a"], ground: "#fbf7f5",
    tones: ["#eda3b6", "#b5476a", "#9fb8e0", "#4a6db0", "#86ad8c", "#3f7460", "#d59a3a", "#4a5f9c"], f: [corinthia, playfair] },
];

export const CATALOG_CRAFT: Template[] = ROWS.map((r) => {
  const [bg, surface, text, muted, accent, deep, panel] = r.c;
  return {
    id: r.id,
    name: r.name,
    description: r.d,
    premium: !r.free,
    layout: r.k,
    opening: r.k,
    reveal: r.r ?? "up",
    textFx: "rise",
    effect: r.e,
    colors: { bg, surface, text, muted, accent, deep, panel },
    nameFont: r.f[0].className,
    headingFont: r.f[1].className,
    ornament: "line",
    craft: { tones: r.tones, ground: r.ground },
  };
});
