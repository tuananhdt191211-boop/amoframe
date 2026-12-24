import type { SceneKind } from "@/templates/three/kinds";
import { GARLAND, LAYOUT_KEYS, artOf, assetUrl, type CardTemplate } from "./catalog";

/**
 * Intro (màn mở thư) theo từng mẫu, không theo chủ đề (chủ web yêu cầu, 12/2026).
 * Mỗi bộ hình có ba cảnh 3D hợp với nó, kiểu giấy chọn một trong ba; trong cảnh, vật thể mang màu, hình, giấy và nét chữ của chính mẫu.
 * Cảnh nằm ở src/templates/three; bỏ hay đổi cảnh ở đây chỉ đổi màn mở, không ảnh hưởng thư đã gửi.
 */
export type IntroKind = Extract<SceneKind, "heart" | "vinyl" | "balloons" | "gift" | "snowglobe" | "lanterns" | "cake" | "bouquet" | "flight">;

const CODE = { h: "heart", v: "vinyl", b: "balloons", g: "gift", o: "snowglobe", l: "lanterns", c: "cake", q: "bouquet", f: "flight" } as const;

/** Bó hoa (q) chỉ dành cho bộ hình có hoa thật ("f:") làm hình chính */
const SCENES: Record<CardTemplate["theme"], Record<string, string>> = {
  "to-tinh": {
    "hong-do": "qhg", "thu-tim": "hgf", "gau-bong": "ogh", "tulip-tim": "qvh", "hai-quy": "qhv", "meo-con": "ogh",
    "tra-sua": "gof", "xe-dap": "fog", "canh-dao": "hvl", "dem-sao": "flv", "hong-phan": "qhg", "ban-nhac": "vfo",
  },
  "nguoi-yeu": {
    "mau-don": "qhg", "ca-phe": "vog", sen: "qvl", "rai-ca": "ogf", "tho-gau": "ogh", "chuyen-bay": "fog",
    "hong-cam": "qhg", "thien-nga": "ofl", "may-anh": "vgo", "tim-vang": "hgv", "huong-duong": "qvh", "hong-xanh": "qhv",
  },
  "sinh-nhat": {
    "banh-kem": "cbg", "bong-bay": "bfc", "giay-mau": "cbg", cupcake: "cgb", "gau-qua": "gcb", "vuong-mien": "cgb",
    "nang-ly": "cbg", "vuon-hoa": "qcb", "ten-lua": "fcb", "kem-mat": "cbg", "vong-quay": "bcf", "nhu-vang": "cbg",
  },
  "giang-sinh": {
    "canh-thong": "ogl", "qua-chau": "ogv", "day-thong": "ogl", "cay-thong": "ogf", "ong-gia-noel": "fog", "nguoi-tuyet": "ogf",
    "tuan-loc": "ofg", "bong-tuyet": "olg", "nen-am": "olv", "nha-banh": "ogl", "canh-cut": "ogf", "dem-thanh": "flo",
  },
  "chuc-tet": {
    "canh-dao": "lgv", "canh-mai": "lgv", "long-den": "lfg", "phao-hoa": "lfb", "quyt-vang": "lgo", "de-con": "ogl",
    "tra-xuan": "vlg", "phao-do": "lgf", "tra-mi": "qlg", "nhu-vang": "lgb", "lan-trang": "qlv", "nguyet-que": "lgf",
  },
  "mung-8-3": {
    "bo-hong": "qgh", tulip: "qgv", "mau-don": "qhg", "bo-hoa": "gbo", "son-moi": "gbv", "sen-trang": "qvg",
    "hong-kem": "qgh", "hong-hac": "fog", "dong-tien": "qgb", "buom-xuan": "fog", "vuong-mien": "gbh", "hue-tay": "qvg",
  },
  valentine: {
    "so-co-la": "ghv", "hong-nhung": "qhv", "mui-ten": "hfg", "tim-nhu": "hgv", "nhan-doi": "goh", "nu-hon": "hgv",
    "dau-tay": "gho", "ruou-vang": "vgl", "chia-khoa": "hgo", cherry: "gho", "hong-leo": "qhg", "trang-sao": "flv",
  },
  "ky-yeu": {
    "canh-phuong": "vgf", "mu-cu-nhan": "gbf", "san-truong": "bof", "cuon-phim": "vgo", "chong-sach": "gvo", "hoa-tot-nghiep": "qgb",
    "ba-lo": "gfb", "ghi-ta": "vfl", "doi-cu-nhan": "bog", "huong-duong": "qvb", "cup-vang": "gbl", "bay-xa": "fbl",
  },
};

export function introOf(t: CardTemplate): IntroKind {
  const codes = SCENES[t.theme][t.art] ?? "hgv";
  return CODE[codes[LAYOUT_KEYS.indexOf(t.layout) % codes.length] as keyof typeof CODE];
}

/** Hình đưa vào cảnh: hình chính trước, không lặp; dải trải ngang mép giấy (dây thông, giấy vụn) không dựng thành vật được */
export function introArt(t: CardTemplate) {
  const a = artOf(t);
  return [...new Set([a.main, a.second, ...a.small])].filter((x) => !GARLAND.has(x)).map(assetUrl);
}
