import type { Flower } from "@/templates/flowers";
import type { PhotoOpeningId } from "@/templates/photo-openings";
import type { Effect } from "@/templates";

/**
 * Danh mục thiệp thư tay: 16 dịp, mỗi dịp 12–16 chủ đề riêng (bộ hình) × 15 kiểu giấy = 3.120 mẫu.
 * Mỗi mẫu là một cặp (bộ hình, kiểu giấy) không lặp trong chủ đề; màu, nét chữ, cách bày hình và lời thư xoay theo mẫu.
 * LetterCard.templateId lưu id mẫu ("to-tinh.hong-do.ke"): đừng đổi khóa chủ đề, bộ hình, kiểu giấy đã có.
 * Thêm chủ đề: đặt ở cuối THEMES (nét chữ, lời thư xoay theo thứ tự chủ đề). Thêm mẫu cho chủ đề đã có: thêm bộ hình vào `more`, không thêm vào `arts` (màu và nét chữ tính theo độ dài `arts`, thêm vào đó thì thư đã gửi bị đổi màu). File này chạy được ở client.
 */

export const LAYOUTS = {
  ke: { vi: "Giấy kẻ dòng", en: "Ruled paper" },
  "buu-thiep": { vi: "Bưu thiếp", en: "Postcard" },
  gap: { vi: "Thư gấp, dấu sáp", en: "Folded, wax seal" },
  "o-ly": { vi: "Giấy ô ly", en: "Grid paper" },
  vom: { vi: "Khung vòm", en: "Arch frame" },
  dem: { vi: "Giấy đêm", en: "Night paper" },
  "so-tay": { vi: "Trang sổ tay", en: "Notebook page" },
  "may-bay": { vi: "Thư máy bay", en: "Airmail" },
  xe: { vi: "Mép xé tay", en: "Torn edges" },
  khung: { vi: "Khung cổ điển", en: "Classic frame" },
  kraft: { vi: "Giấy kraft", en: "Kraft paper" },
  mau: { vi: "Màu nước", en: "Watercolor" },
  cuon: { vi: "Cuộn thư", en: "Scroll" },
  cham: { vi: "Giấy chấm bi", en: "Dotted paper" },
  luon: { vi: "Viền lượn sóng", en: "Scalloped edge" },
} as const;
export type LayoutKey = keyof typeof LAYOUTS;
export const LAYOUT_KEYS = Object.keys(LAYOUTS) as LayoutKey[];

/** paper: giấy; ink: mực viết; accent: tiêu đề, họa tiết; desk: mặt bàn phía sau; deep: giấy tối của kiểu "dem"; open: ảnh lá thư ở màn mở */
export type Palette = { paper: string; ink: string; accent: string; desk: string; deep: string; open: PhotoOpeningId };
export const PALETTES = {
  hong: { paper: "#fff6f5", ink: "#5a2a3a", accent: "#c2365f", desk: "#f0c9d0", deep: "#5b1f38", open: "thu-gap-hong" },
  do: { paper: "#fffaf3", ink: "#4a1f1f", accent: "#b3202c", desk: "#a8323a", deep: "#5a0f1a", open: "thu-gap-do" },
  kem: { paper: "#fdf6e6", ink: "#4a3626", accent: "#a35a2a", desk: "#dcc7a6", deep: "#3d2a1d", open: "thu-gap-be" },
  dao: { paper: "#fff5ea", ink: "#5a3322", accent: "#c9502f", desk: "#f3c3a2", deep: "#6b2a1c", open: "thu-gap-dat-nung" },
  tim: { paper: "#faf6ff", ink: "#3f2d5c", accent: "#7443ad", desk: "#cfc0e6", deep: "#2f1f4d", open: "thu-gap-tim" },
  navy: { paper: "#f6f8fc", ink: "#22304e", accent: "#2a4b8d", desk: "#3b5078", deep: "#141f3a", open: "thu-gap-navy" },
  la: { paper: "#f8faf0", ink: "#2d4030", accent: "#3f7a4a", desk: "#b9ccaa", deep: "#1b3526", open: "thu-gap-sage" },
  thong: { paper: "#fbfaf3", ink: "#24392d", accent: "#a81f2d", desk: "#2f5a45", deep: "#12301f", open: "bo-cau-xanh-rung" },
  troi: { paper: "#f5fbff", ink: "#23405a", accent: "#2272a8", desk: "#b7d8ea", deep: "#143350", open: "bo-cau-xanh-khoi" },
  vang: { paper: "#fffaea", ink: "#4d3a14", accent: "#a86a00", desk: "#f0d48a", deep: "#4a3208", open: "thu-gap-mu-tat" },
  tet: { paper: "#fff8e8", ink: "#5a1712", accent: "#c01f1f", desk: "#c5261f", deep: "#7d0f12", open: "thu-hong-sap-do" },
  nude: { paper: "#fbf3ee", ink: "#4b352f", accent: "#a5574a", desk: "#dfc4b8", deep: "#46291f", open: "phong-bi-hong-dat" },
  than: { paper: "#f7f5f1", ink: "#2b2a28", accent: "#7a5a2e", desk: "#5c5852", deep: "#1f1d1b", open: "thu-gap-than" },
} satisfies Record<string, Palette>;
export type PaletteKey = keyof typeof PALETTES;

/**
 * Hình: "f:" hoa thật (public/hoa), "s:" nhãn dán 3D, "r:" hình dựng (public/thiep-tay).
 * CORNER bám góc giấy, GARLAND trải ngang mép trên, còn lại đặt tự do.
 */
export type Asset = `f:${Flower}` | `s:${string}` | `r:${string}`;
export const CORNER = new Set<Asset>(["r:canh-dao", "r:canh-mai", "r:canh-thong", "r:thong-qua-chau", "r:canh-phuong"]);
export const GARLAND = new Set<Asset>(["r:day-thong", "r:giay-vun", "r:giay-vun-vang"]);
/** Hình ánh kim, giấy vụn: dùng nguyên bản dựng. Mọi hình khác có bản vẽ màu nước trong thiep-tay/ve (scripts/paint-letter-art.py) */
const FOIL = new Set<Asset>(["r:sao-vang", "r:tim-vang", "r:tuyet-bac", "r:tuyet-vang", "r:phao-hoa", "r:nguyet-que", "r:giay-vun", "r:giay-vun-vang"]);
export const assetUrl = (a: Asset) => `/thiep-tay/${FOIL.has(a) ? "" : "ve/"}${a[0] === "f" ? "hoa-" : ""}${a.slice(2)}.webp`;
/** Trong intro 3D hoa vẫn là ảnh thật (bó hoa, quả cầu cần vật thật) */
export const sceneUrl = (a: Asset) => (a[0] === "f" ? `/hoa/${a.slice(2)}.webp` : assetUrl(a));

type P3 = [PaletteKey, PaletteKey, PaletteKey];
/** main: hình lớn; second: hình phụ; small: ba hình nhỏ rải quanh mép */
export type Art = { id: string; vi: string; en: string; main: Asset; second: Asset; small: [Asset, Asset, Asset]; pal: P3; fx: Effect };
const A = (id: string, vi: string, en: string, main: Asset, second: Asset, small: [Asset, Asset, Asset], pal: P3, fx: Effect): Art => ({ id, vi, en, main, second, small, pal, fx });

export type Theme = { key: ThemeKey; vi: string; en: string; noteVi: string; noteEn: string; arts: Art[]; /** Bộ hình thêm sau khi chủ đề đã lên web */ more?: Art[] };
export type ThemeKey = "to-tinh" | "nguoi-yeu" | "sinh-nhat" | "giang-sinh" | "chuc-tet" | "mung-8-3" | "valentine" | "ky-yeu"
  | "nam-moi" | "ngay-cua-me" | "ngay-cua-cha" | "thieu-nhi" | "vu-lan" | "trung-thu" | "phu-nu-20-10" | "nha-giao";

export const THEMES: Theme[] = [
  {
    key: "to-tinh",
    vi: "Thiệp tỏ tình",
    en: "Confession",
    noteVi: "Nói câu khó nói nhất, bằng nét chữ của mình",
    noteEn: "Say the hardest words, in your own hand",
    arts: [
      A("hong-do", "Hồng đỏ", "Red roses", "f:rose-red-3", "f:roses-red", ["s:tim", "s:thu-tim", "s:tim"], ["do", "kem", "nude"], "petals"),
      A("thu-tim", "Thư có trái tim", "Heart letter", "s:thu-tim", "s:tim-mui-ten", ["s:tim", "s:hai-tim", "s:but-may"], ["hong", "troi", "kem"], "hearts"),
      A("gau-bong", "Gấu bông", "Teddy bear", "s:gau-bong", "s:no", ["s:hai-tim", "s:hoa-hong", "s:tim"], ["nude", "hong", "vang"], "hearts"),
      A("tulip-tim", "Tulip tím", "Purple tulip", "f:tulip", "f:anemone-purple", ["s:buom", "s:thu-tim", "s:hoa-cuc"], ["tim", "la", "kem"], "petals"),
      A("hai-quy", "Hải quỳ trắng", "White anemones", "f:anemones-white", "f:anemone-white", ["s:thu-tim", "s:buom", "s:bo-cau"], ["troi", "la", "than"], "petals"),
      A("meo-con", "Mèo con", "Kitten", "s:meo", "s:ca-phe", ["s:hai-tim", "s:hoa-cuc", "s:thu-tim"], ["vang", "dao", "hong"], "hearts"),
      A("tra-sua", "Trà sữa chiều", "Milk tea", "s:tra-sua", "s:xe-may", ["s:tim", "s:dau-tay", "s:thu-tim"], ["dao", "nude", "kem"], "hearts"),
      A("xe-dap", "Xe đạp qua phố", "Bicycle", "s:xe-dap", "f:cosmos", ["s:hoa-cuc", "s:la", "s:tim"], ["la", "troi", "hong"], "leaves"),
      A("canh-dao", "Cành đào", "Blossom branch", "r:canh-dao", "s:thu-tim", ["s:hoa-anh-dao", "s:buom", "s:tim"], ["hong", "kem", "tim"], "petals"),
      A("dem-sao", "Đêm đầy sao", "Starry night", "r:sao-vang", "s:trang", ["s:ngoi-sao", "s:may", "s:thu-tim"], ["navy", "tim", "than"], "stars"),
      A("hong-phan", "Hồng phấn", "Blush roses", "f:rose-pink-3", "f:rose-pink-2", ["s:thu-tim", "s:hai-tim", "s:nhan"], ["hong", "nude", "tim"], "petals"),
      A("ban-nhac", "Bản nhạc của cậu", "Your playlist", "s:tai-nghe", "s:not-nhac", ["s:tim", "s:ngoi-sao", "s:thu-tim"], ["navy", "hong", "troi"], "sparkles"),
    ],
  },
  {
    key: "nguoi-yeu",
    vi: "Thiệp gửi người yêu",
    en: "For my love",
    noteVi: "Nhớ, thương, xin lỗi, kỷ niệm: chẳng cần dịp gì",
    noteEn: "Missing you, thank you, sorry: no occasion needed",
    arts: [
      A("mau-don", "Mẫu đơn hồng", "Pink peonies", "f:peony-pink", "f:peony-blush", ["s:hai-tim", "s:thu-tim", "s:tim"], ["nude", "hong", "dao"], "petals"),
      A("ca-phe", "Cà phê sáng", "Morning coffee", "s:ca-phe", "s:sach", ["s:tim", "s:banh-quy", "s:la"], ["kem", "nude", "than"], "gold"),
      A("sen", "Sen hồng", "Lotus", "f:lotus", "f:waterlily", ["s:buom", "s:la", "s:sen-3d"], ["la", "hong", "troi"], "petals"),
      A("rai-ca", "Rái cá nắm tay", "Sea otter", "s:rai-ca", "s:hai-tim", ["s:tim", "s:thu-tim", "s:may"], ["troi", "nude", "kem"], "bubbles"),
      A("tho-gau", "Thỏ và gấu", "Bunny and bear", "s:tho", "s:gau", ["s:hai-tim", "s:dau-tay", "s:hoa-cuc"], ["hong", "vang", "la"], "hearts"),
      A("chuyen-bay", "Chuyến bay về em", "Flight to you", "s:may-bay", "s:thung-thu", ["s:may", "s:thu-tim", "s:tim"], ["troi", "do", "navy"], "sparkles"),
      A("hong-cam", "Hồng cam", "Coral roses", "f:roses-coral", "f:rose-orange", ["s:thu-tim", "s:tim", "s:buom"], ["dao", "kem", "nude"], "petals"),
      A("thien-nga", "Thiên nga", "Swan", "s:thien-nga", "f:orchid-white", ["s:tim", "s:trang", "s:hai-tim"], ["tim", "troi", "than"], "feathers"),
      A("may-anh", "Ảnh chụp chung", "Our photos", "s:may-anh", "s:nhan", ["s:hai-tim", "s:hoa-hong", "s:ngoi-sao"], ["than", "kem", "nude"], "gold"),
      A("tim-vang", "Tim nhũ vàng", "Gold hearts", "r:tim-vang", "f:rose-white", ["s:tim-no", "s:tim", "s:nhan"], ["do", "navy", "kem"], "gold"),
      A("huong-duong", "Hướng dương", "Sunflowers", "f:gerbera", "s:huong-duong", ["s:huong-duong", "s:tim", "s:buom"], ["vang", "la", "troi"], "leaves"),
      A("hong-xanh", "Hồng xanh", "Blue rose", "f:rose-blue", "f:rose-silver", ["s:buom", "s:thu-tim", "s:trang"], ["troi", "navy", "tim"], "petals"),
    ],
  },
  {
    key: "sinh-nhat",
    vi: "Thiệp sinh nhật",
    en: "Birthday",
    noteVi: "Cho bố mẹ, bạn thân, người yêu, đồng nghiệp, em bé",
    noteEn: "For parents, friends, partners, colleagues and kids",
    arts: [
      A("banh-kem", "Bánh kem", "Birthday cake", "s:banh-kem", "s:hop-qua", ["s:bong-bay", "s:ngoi-sao", "s:dau-tay"], ["hong", "vang", "troi"], "confetti"),
      A("bong-bay", "Bóng bay", "Balloons", "s:bong-bay", "s:phao-giay", ["s:may", "s:hop-qua", "s:cau-vong"], ["troi", "hong", "vang"], "confetti"),
      A("giay-mau", "Giấy vụn sắc màu", "Confetti", "r:giay-vun", "s:banh-kem", ["s:phao-giay", "s:bong-bay", "s:hop-qua"], ["kem", "troi", "hong"], "confetti"),
      A("cupcake", "Cupcake dâu", "Cupcake", "s:cupcake", "s:keo-mut", ["s:dau-tay", "s:keo", "s:cherry"], ["hong", "nude", "tim"], "hearts"),
      A("gau-qua", "Gấu ôm quà", "Bear with gifts", "s:gau-bong", "s:hop-qua", ["s:bong-bay", "s:ngoi-sao", "s:keo"], ["vang", "kem", "la"], "confetti"),
      A("vuong-mien", "Vương miện", "Crown", "s:vuong-mien", "f:rose-pink-3", ["s:ngoi-sao", "s:no", "s:nhan"], ["tim", "hong", "than"], "gold"),
      A("nang-ly", "Nâng ly", "Cheers", "s:cung-ly", "r:sao-vang", ["s:ngoi-sao", "s:hop-qua", "s:phao-giay"], ["than", "navy", "do"], "gold"),
      A("vuon-hoa", "Bó hoa mừng tuổi", "Birthday bouquet", "f:bouquet-pink", "f:ranunculus-orange", ["s:buom", "s:hop-qua", "s:hoa-cuc"], ["nude", "la", "kem"], "petals"),
      A("ten-lua", "Tên lửa tuổi mới", "Rocket", "s:ten-lua", "s:trang", ["s:ngoi-sao", "s:may", "s:banh-kem"], ["navy", "troi", "tim"], "stars"),
      A("kem-mat", "Tiệc kem", "Ice cream party", "s:kem", "s:dua-hau", ["s:cherry", "s:keo-mut", "s:dau-tay"], ["troi", "dao", "la"], "confetti"),
      A("vong-quay", "Công viên vui chơi", "Fairground", "s:vong-quay", "s:keo-mut", ["s:bong-bay", "s:ga-con", "s:cau-vong"], ["dao", "troi", "vang"], "confetti"),
      A("nhu-vang", "Tiệc nhũ vàng", "Gold party", "r:giay-vun-vang", "f:peony-yellow", ["s:hop-qua", "s:cung-ly", "s:ngoi-sao"], ["than", "vang", "navy"], "gold"),
    ],
  },
  {
    key: "giang-sinh",
    vi: "Thiệp Giáng Sinh",
    en: "Christmas",
    noteVi: "Cành thông, tuyết, nến ấm và lời chúc an lành",
    noteEn: "Pine, snow, candlelight and warm wishes",
    arts: [
      A("canh-thong", "Cành thông", "Pine branch", "r:canh-thong", "s:hop-qua", ["s:chuong", "s:ngoi-sao", "r:tuyet-vang"], ["thong", "kem", "do"], "snow"),
      A("qua-chau", "Quả châu", "Baubles", "r:thong-qua-chau", "s:tat", ["r:chau-do", "r:chau-vang", "s:ngoi-sao"], ["do", "thong", "than"], "snow"),
      A("day-thong", "Vòng lá thông", "Pine garland", "r:day-thong", "s:nen", ["r:chau-do", "r:tuyet-vang", "s:chuong"], ["kem", "thong", "navy"], "snow"),
      A("cay-thong", "Cây thông", "Christmas tree", "s:cay-thong", "s:hop-qua", ["s:ngoi-sao", "s:chuong", "s:keo"], ["thong", "do", "troi"], "snow"),
      A("ong-gia-noel", "Ông già Noel", "Santa", "s:ong-gia-noel", "s:tuan-loc", ["s:hop-qua", "s:chuong", "s:ngoi-sao"], ["do", "troi", "kem"], "snow"),
      A("nguoi-tuyet", "Người tuyết", "Snowman", "s:nguoi-tuyet", "s:khan-len", ["r:tuyet-bac", "s:cay-thong", "r:tuyet-bac"], ["troi", "navy", "do"], "snow"),
      A("tuan-loc", "Tuần lộc", "Reindeer", "s:tuan-loc", "r:canh-thong", ["s:chuong", "r:tuyet-vang", "s:ngoi-sao"], ["nude", "thong", "kem"], "snow"),
      A("bong-tuyet", "Bông tuyết vàng", "Golden snowflakes", "r:tuyet-vang", "r:tuyet-vang", ["r:tuyet-bac", "s:ngoi-sao", "r:tuyet-bac"], ["navy", "thong", "do"], "snow"),
      A("nen-am", "Nến ấm", "Candlelight", "s:nen", "f:rose-red-2", ["r:chau-do", "s:ngoi-sao", "s:chuong"], ["than", "do", "thong"], "fireflies"),
      A("nha-banh", "Ngôi nhà mùa đông", "Winter house", "s:nha", "s:banh-quy", ["s:cay-thong", "s:keo", "r:tuyet-bac"], ["dao", "troi", "thong"], "snow"),
      A("canh-cut", "Chim cánh cụt", "Penguin", "s:canh-cut", "s:hop-qua", ["r:tuyet-bac", "s:khan-len", "s:ngoi-sao"], ["troi", "do", "navy"], "snow"),
      A("dem-thanh", "Đêm an lành", "Silent night", "r:sao-vang", "s:bo-cau", ["s:trang", "s:nen", "s:chuong"], ["navy", "than", "kem"], "stars"),
    ],
    more: [
      A("chuong-ngan", "Chuông ngân", "Ringing bells", "s:chuong", "r:canh-thong", ["s:no", "s:ngoi-sao", "r:tuyet-vang"], ["do", "thong", "vang"], "snow"),
      A("khan-len", "Khăn len ấm", "Warm scarf", "s:khan-len", "s:ca-phe", ["r:tuyet-bac", "s:tat", "s:banh-quy"], ["nude", "troi", "do"], "snow"),
      A("hop-qua", "Quà dưới gốc thông", "Gifts by the tree", "s:hop-qua", "s:cay-thong", ["s:keo", "r:chau-do", "s:no"], ["thong", "do", "kem"], "snow"),
      A("tra-mi", "Trà mi mùa đông", "Winter camellia", "f:camellia", "r:tuyet-bac", ["s:nen", "r:chau-vang", "r:tuyet-bac"], ["than", "do", "thong"], "snow"),
    ],
  },
  {
    key: "chuc-tet",
    vi: "Thiệp chúc Tết",
    en: "Lunar New Year",
    noteVi: "Mai, đào, pháo hoa và lời chúc đầu xuân",
    noteEn: "Blossoms, fireworks and wishes for the new year",
    arts: [
      A("canh-dao", "Cành đào", "Peach blossom", "r:canh-dao", "s:long-den", ["s:hoa-anh-dao", "s:phao", "s:quyt"], ["tet", "hong", "kem"], "petals"),
      A("canh-mai", "Cành mai", "Yellow apricot", "r:canh-mai", "s:long-den", ["s:phao", "s:quyt", "s:co-bon-la"], ["tet", "vang", "la"], "petals"),
      A("long-den", "Lồng đèn", "Lanterns", "s:long-den", "r:canh-dao", ["s:quyt", "s:phao", "s:long-den"], ["tet", "do", "navy"], "gold"),
      A("phao-hoa", "Pháo hoa", "Fireworks", "r:phao-hoa", "s:cung-ly", ["s:ngoi-sao", "s:long-den", "s:phao"], ["navy", "tet", "than"], "gold"),
      A("quyt-vang", "Quýt vàng", "Tangerines", "s:quyt", "s:am-tra", ["s:la", "s:quyt", "s:long-den"], ["vang", "la", "tet"], "leaves"),
      A("de-con", "Dê năm Mùi", "Year of the Goat", "s:de", "s:long-den", ["s:quyt", "s:co-bon-la", "s:hoa-anh-dao"], ["vang", "tet", "la"], "gold"),
      A("tra-xuan", "Trà xuân", "Spring tea", "s:am-tra", "f:lotus", ["s:tra", "s:la", "s:hoa-anh-dao"], ["la", "kem", "hong"], "petals"),
      A("phao-do", "Tràng pháo", "Firecrackers", "s:phao", "s:long-den", ["s:ngoi-sao", "s:quyt", "s:phao"], ["tet", "vang", "do"], "confetti"),
      A("tra-mi", "Trà mi đỏ", "Red camellia", "f:camellia", "f:peony-yellow", ["s:long-den", "s:buom", "s:quyt"], ["kem", "tet", "than"], "petals"),
      A("nhu-vang", "Kim tuyến vàng", "Golden confetti", "r:giay-vun-vang", "f:peony-magenta", ["s:phao", "s:quyt", "s:long-den"], ["tet", "do", "navy"], "gold"),
      A("lan-trang", "Lan trắng", "White orchid", "f:orchid-white", "f:lotus-bud", ["s:tra", "s:buom", "s:long-den"], ["la", "tim", "tet"], "petals"),
      A("nguyet-que", "Vòng nguyệt quế", "Golden laurel", "r:nguyet-que", "f:hibiscus", ["s:hoa-anh-dao", "s:quyt", "s:ngoi-sao"], ["tet", "than", "vang"], "gold"),
    ],
    more: [
      A("banh-chung", "Bánh chưng xanh", "Chung cake", "s:banh-chung", "r:canh-mai", ["s:quyt", "s:phao", "s:li-xi"], ["la", "tet", "vang"], "petals"),
      A("li-xi", "Bao lì xì", "Lucky envelope", "s:li-xi", "s:long-den", ["s:co-bon-la", "s:quyt", "s:ngoi-sao"], ["tet", "vang", "do"], "gold"),
      A("trong-hoi", "Trống hội", "Festival drum", "s:trong", "s:su-tu", ["s:phao", "s:long-den", "s:phao-giay"], ["do", "tet", "navy"], "confetti"),
      A("tat-nien", "Bữa cơm tất niên", "New Year's Eve dinner", "s:noi-canh", "s:banh-chung", ["s:bat-com", "s:nen", "s:tra"], ["kem", "dao", "tet"], "gold"),
    ],
  },
  {
    key: "mung-8-3",
    vi: "Thiệp mừng 8/3",
    en: "Women's Day",
    noteVi: "Gửi mẹ, vợ, cô giáo, bạn gái, đồng nghiệp",
    noteEn: "For mothers, wives, teachers, friends and colleagues",
    arts: [
      A("bo-hong", "Bó hồng", "Rose bouquet", "f:roses-pink", "f:rose-pink", ["s:no", "s:buom", "s:tim"], ["hong", "nude", "kem"], "petals"),
      A("tulip", "Tulip", "Tulips", "f:tulip", "s:tulip-3d", ["s:buom", "s:tulip-3d", "s:hoa-cuc"], ["tim", "hong", "la"], "petals"),
      A("mau-don", "Mẫu đơn ngọc", "Pearl peony", "f:peony-pearl", "f:peony-magenta", ["s:buom", "s:no", "s:hoa-anh-dao"], ["tim", "troi", "hong"], "petals"),
      A("bo-hoa", "Bó hoa tươi", "Fresh bouquet", "s:bo-hoa", "s:no", ["s:hoa-cuc", "s:tim", "s:tulip-3d"], ["vang", "hong", "troi"], "hearts"),
      A("son-moi", "Son và váy", "Lipstick and dress", "s:vay", "s:son", ["s:tui-xach", "s:nu-hon", "s:no"], ["hong", "troi", "do"], "sparkles"),
      A("sen-trang", "Súng trắng", "Water lily", "f:waterlily", "f:lotus", ["s:buom", "s:la", "s:sen-3d"], ["la", "troi", "kem"], "petals"),
      A("hong-kem", "Hồng kem", "Cream rose", "f:rose-cream", "f:rose-peach", ["s:buom", "s:hoa-cuc", "s:nhan"], ["kem", "vang", "nude"], "petals"),
      A("hong-hac", "Hồng hạc", "Flamingo", "s:hong-hac", "f:hibiscus", ["s:hoa-cuc", "s:dua-hau", "s:cherry"], ["dao", "hong", "troi"], "petals"),
      A("dong-tien", "Đồng tiền", "Gerbera", "f:gerbera", "f:poppy-pink", ["s:hoa-cuc", "s:buom", "s:thu-tim"], ["hong", "la", "dao"], "petals"),
      A("buom-xuan", "Bướm xuân", "Spring butterflies", "s:buom", "f:cosmos", ["s:hoa-anh-dao", "s:buom", "s:hoa-cuc"], ["troi", "tim", "vang"], "petals"),
      A("vuong-mien", "Nữ hoàng", "Queen", "s:vuong-mien", "f:ranunculus-orange", ["s:ngoi-sao", "s:nhan", "s:no"], ["than", "do", "tim"], "gold"),
      A("hue-tay", "Diên vĩ tím", "Purple iris", "f:iris-pink", "f:crocus", ["s:buom", "s:la", "s:hoa-cuc"], ["tim", "la", "navy"], "petals"),
    ],
    more: [
      A("non-la", "Nón lá quê nhà", "Conical hat", "s:non-la", "f:lotus", ["s:sen-3d", "s:buom", "s:la"], ["la", "hong", "kem"], "petals"),
      A("me-con", "Mẹ và con", "Mother and child", "s:me-con", "s:hoa-hong", ["s:tim", "s:hoa-cuc", "s:thu-tim"], ["dao", "hong", "troi"], "hearts"),
      A("mu-rong-vanh", "Mũ rộng vành", "Sun hat", "s:mu-rong-vanh", "f:daylily", ["s:buom", "s:hoa-cuc", "s:giay-cao-got"], ["vang", "dao", "nude"], "petals"),
      A("loa-ken", "Loa kèn trắng", "White lilies", "f:lily-white", "f:tuberose", ["s:buom", "s:nhan", "s:la"], ["la", "than", "troi"], "petals"),
    ],
  },
  {
    key: "valentine",
    vi: "Thiệp Valentine 14/2",
    en: "Valentine's Day",
    noteVi: "Sô-cô-la, hoa hồng và một lá thư viết tay",
    noteEn: "Chocolate, roses and a handwritten letter",
    arts: [
      A("so-co-la", "Sô-cô-la", "Chocolate", "s:so-co-la", "s:tim-no", ["s:dau-tay", "s:tim", "s:hai-tim"], ["nude", "do", "kem"], "hearts"),
      A("hong-nhung", "Hồng nhung", "Velvet rose", "f:rose-red", "f:rose-red-4", ["s:tim", "s:hai-tim", "s:thu-tim"], ["do", "than", "hong"], "petals"),
      A("mui-ten", "Mũi tên tình yêu", "Cupid's arrow", "s:tim-mui-ten", "s:thu-tim", ["s:hai-tim", "s:tim", "s:ngoi-sao"], ["hong", "do", "tim"], "hearts"),
      A("tim-nhu", "Tim nhũ vàng", "Gold hearts", "r:tim-vang", "s:hoa-hong", ["s:tim", "s:nhan", "s:tim"], ["do", "than", "hong"], "gold"),
      A("nhan-doi", "Chiếc nhẫn", "The ring", "s:nhan", "f:rose-white", ["s:tim-lap-lanh", "s:ngoi-sao", "s:hai-tim"], ["troi", "kem", "do"], "sparkles"),
      A("nu-hon", "Nụ hôn", "Kiss", "s:nu-hon", "f:rose-pink", ["s:tim", "s:thu-tim", "s:cherry"], ["hong", "than", "do"], "hearts"),
      A("dau-tay", "Dâu tây ngọt", "Strawberries", "s:dau-tay", "s:banh-lat", ["s:tim", "s:cherry", "s:hai-tim"], ["hong", "la", "dao"], "hearts"),
      A("ruou-vang", "Bữa tối có nến", "Candlelit dinner", "s:cung-ly", "s:nen", ["s:hoa-hong", "s:tim", "s:ngoi-sao"], ["than", "do", "navy"], "fireflies"),
      A("chia-khoa", "Chìa khóa trái tim", "Key to my heart", "s:tim-lap-lanh", "s:chia-khoa", ["s:tim", "s:hai-tim", "s:thu-tim"], ["tim", "hong", "vang"], "hearts"),
      A("cherry", "Đôi cherry", "Cherries", "s:cherry", "s:no", ["s:tim", "s:hai-tim", "s:dau-tay"], ["do", "la", "hong"], "hearts"),
      A("hong-leo", "Hồng leo", "Climbing roses", "f:rose-pink-stem", "f:rose-peach-2", ["s:thu-tim", "s:buom", "s:tim"], ["dao", "hong", "kem"], "petals"),
      A("trang-sao", "Trăng và sao", "Moon and stars", "s:trang", "r:sao-vang", ["s:hai-tim", "s:ngoi-sao", "s:may"], ["navy", "tim", "do"], "stars"),
    ],
    more: [
      A("gau-bong", "Gấu bông tỏ tình", "Teddy bear", "s:gau-bong", "s:tim-no", ["s:so-co-la", "s:hai-tim", "s:tim"], ["hong", "nude", "do"], "hearts"),
      A("tinh-ca", "Bản tình ca", "Love song", "s:ghi-ta", "s:not-nhac", ["s:tim", "s:hoa-hong", "s:hai-tim"], ["dao", "than", "tim"], "hearts"),
      A("hong-trang", "Hồng trắng", "White rose", "f:rose-white", "f:rose-silver", ["s:nhan", "s:tim", "s:bo-cau"], ["troi", "than", "do"], "petals"),
      A("hen-ho", "Hẹn ở công viên", "Date at the fair", "s:vong-quay", "s:kem", ["s:bong-bay", "s:tim", "s:keo-mut"], ["troi", "hong", "vang"], "hearts"),
    ],
  },
  {
    key: "ky-yeu",
    vi: "Thư kỷ yếu, tốt nghiệp",
    en: "Yearbook and graduation",
    noteVi: "Lưu bút cho bạn bè, thầy cô, bố mẹ ngày ra trường",
    noteEn: "Yearbook notes for classmates, teachers and parents",
    arts: [
      A("canh-phuong", "Cành phượng", "Flame tree", "r:canh-phuong", "s:xe-dap", ["s:buom", "s:luu-but", "s:sach"], ["kem", "do", "la"], "petals"),
      A("mu-cu-nhan", "Mũ cử nhân", "Graduation cap", "s:mu-tot-nghiep", "s:bang-khen", ["s:ngoi-sao", "s:phao-giay", "s:huy-chuong"], ["navy", "vang", "kem"], "confetti"),
      A("san-truong", "Sân trường", "Schoolyard", "s:truong-hoc", "s:xe-dap", ["s:may", "s:la-phong", "s:buom"], ["troi", "vang", "la"], "leaves"),
      A("cuon-phim", "Cuộn phim cũ", "Old film roll", "s:may-anh", "s:cuon-phim", ["s:ghim", "s:hai-tim", "s:ngoi-sao"], ["than", "kem", "nude"], "gold"),
      A("chong-sach", "Chồng sách", "Stack of books", "s:chong-sach", "s:but-chi", ["s:thuoc-ke", "s:la-phong", "s:ca-phe"], ["la", "kem", "troi"], "leaves"),
      A("hoa-tot-nghiep", "Bó hoa ngày ra trường", "Graduation bouquet", "f:bouquet-pastel", "s:mu-tot-nghiep", ["s:buom", "s:ngoi-sao", "s:no"], ["hong", "troi", "nude"], "petals"),
      A("ba-lo", "Ba lô ngày ấy", "The old backpack", "s:ba-lo", "s:luu-but", ["s:but-chi", "s:thuoc-ke", "s:tra-sua"], ["hong", "troi", "dao"], "hearts"),
      A("ghi-ta", "Khúc hát cuối cấp", "Last-year song", "s:ghi-ta", "s:not-nhac", ["s:bang-hinh", "s:ngoi-sao", "s:hai-tim"], ["dao", "tim", "than"], "sparkles"),
      A("doi-cu-nhan", "Đôi bạn cử nhân", "Two graduates", "s:co-cu-nhan", "s:cau-cu-nhan", ["s:mu-tot-nghiep", "s:phao-giay", "s:hai-tim"], ["troi", "tim", "vang"], "confetti"),
      A("huong-duong", "Hướng dương", "Sunflowers", "f:sunflowers", "s:chong-sach", ["s:huong-duong", "s:mu-tot-nghiep", "s:buom"], ["vang", "la", "troi"], "leaves"),
      A("cup-vang", "Chiếc cúp vàng", "Golden trophy", "s:cup-vang", "s:bong-ro", ["s:huy-chuong", "s:ngoi-sao", "s:phao-giay"], ["than", "do", "navy"], "gold"),
      A("bay-xa", "Ước mơ bay xa", "Dreams take off", "s:ten-lua", "s:mu-tot-nghiep", ["s:may", "s:ngoi-sao", "s:may-bay"], ["navy", "troi", "dao"], "stars"),
    ],
  },
  {
    key: "nam-moi",
    vi: "Thiệp Tết Dương lịch 1/1",
    en: "New Year's Day",
    noteVi: "Đếm ngược, nâng ly và lời chúc cho năm mới",
    noteEn: "Countdowns, a toast and wishes for the year ahead",
    arts: [
      A("phao-hoa", "Pháo hoa giao thừa", "Midnight fireworks", "r:phao-hoa", "s:ruou-no", ["s:ngoi-sao", "s:phao-giay", "s:dong-ho"], ["navy", "than", "do"], "gold"),
      A("dong-ho", "Phút giao thừa", "The last minute", "s:dong-ho", "s:phao-giay", ["s:ngoi-sao", "s:cung-ly", "s:trang"], ["than", "navy", "vang"], "confetti"),
      A("binh-minh", "Bình minh đầu năm", "First sunrise", "s:binh-minh", "s:bo-cau", ["s:may", "s:mat-troi", "s:buom"], ["dao", "vang", "troi"], "feathers"),
      A("nang-ly", "Nâng ly", "Raise a glass", "s:ruou-no", "s:cung-ly", ["s:ngoi-sao", "s:phao-giay", "s:nhan"], ["la", "than", "do"], "gold"),
      A("giay-mau", "Giấy vụn sắc màu", "Confetti", "r:giay-vun", "s:bong-bay", ["s:phao-giay", "s:hop-qua", "s:cau-vong"], ["troi", "kem", "hong"], "confetti"),
      A("dem-tiec", "Đêm tiệc", "Party night", "s:bong-guong", "s:not-nhac", ["s:ngoi-sao", "s:cung-ly", "s:tim-lap-lanh"], ["tim", "navy", "hong"], "sparkles"),
      A("phao-que", "Pháo que", "Sparkler", "s:phao-que", "r:sao-vang", ["s:ngoi-sao", "s:trang", "s:hai-tim"], ["navy", "tim", "do"], "stars"),
      A("nhu-vang", "Kim tuyến vàng", "Golden confetti", "r:giay-vun-vang", "f:rose-white", ["s:ngoi-sao", "s:cung-ly", "s:no"], ["than", "vang", "do"], "gold"),
      A("dong-am", "Mùa đông ấm", "Cosy winter", "s:ca-phe", "s:khan-len", ["r:tuyet-bac", "s:banh-quy", "s:tim"], ["nude", "troi", "kem"], "snow"),
      A("hoa-trang", "Hoa trắng đầu năm", "White flowers", "f:lily-white", "f:tuberose", ["s:bo-cau", "s:buom", "s:la"], ["la", "troi", "kem"], "petals"),
      A("bay-xa", "Năm mới bay xa", "Fly further", "s:ten-lua", "s:trang", ["s:ngoi-sao", "s:may", "s:co-bon-la"], ["navy", "troi", "tim"], "stars"),
      A("co-bon-la", "Cỏ bốn lá", "Four-leaf clover", "s:co-bon-la", "s:cau-vong", ["s:hoa-cuc", "s:buom", "s:ngoi-sao"], ["la", "vang", "kem"], "leaves"),
    ],
  },
  {
    key: "ngay-cua-me",
    vi: "Thiệp Ngày của Mẹ",
    en: "Mother's Day",
    noteVi: "Chủ nhật thứ hai của tháng 5, nói với mẹ điều vẫn để trong lòng",
    noteEn: "The second Sunday of May, for everything left unsaid to Mum",
    arts: [
      A("hong-phan", "Hồng phấn", "Blush roses", "f:rose-pink-2", "f:rose-pink", ["s:tim", "s:thu-tim", "s:buom"], ["hong", "nude", "kem"], "petals"),
      A("me-con", "Mẹ và con", "Mother and child", "s:me-con", "s:tim-no", ["s:hoa-cuc", "s:hai-tim", "s:hoa-hong"], ["dao", "hong", "vang"], "hearts"),
      A("noi-canh", "Nồi canh của mẹ", "Mum's soup", "s:noi-canh", "s:bat-com", ["s:la", "s:dau-tay", "s:tim"], ["kem", "dao", "la"], "leaves"),
      A("cuon-len", "Cuộn len đan dở", "Half-knitted", "s:cuon-len", "s:khan-len", ["s:hai-tim", "s:tra", "s:no"], ["troi", "nude", "tim"], "hearts"),
      A("mau-don", "Mẫu đơn hồng", "Pink peony", "f:peony-blush", "f:peony-pink", ["s:buom", "s:tim", "s:nhan"], ["hong", "tim", "nude"], "petals"),
      A("vuon-nha", "Vườn sau nhà", "Back garden", "s:chau-cay", "f:cosmos", ["s:hoa-cuc", "s:buom", "s:la"], ["la", "vang", "troi"], "leaves"),
      A("gio-cho", "Giỏ đi chợ", "Market basket", "s:gio-may", "s:bo-hoa", ["s:quyt", "s:dua-hau", "s:la"], ["vang", "la", "dao"], "leaves"),
      A("sen", "Sen hồng", "Pink lotus", "f:lotus-2", "f:lotus-bud", ["s:sen-3d", "s:la", "s:bo-cau"], ["la", "kem", "hong"], "petals"),
      A("tra-chieu", "Ấm trà chiều", "Afternoon tea", "s:am-tra", "s:banh-quy", ["s:tra", "s:hoa-anh-dao", "s:tim"], ["kem", "la", "nude"], "petals"),
      A("bo-hoa", "Bó hoa tặng mẹ", "A bouquet for Mum", "f:bouquet-pink", "s:no", ["s:tim", "s:thu-tim", "s:hoa-cuc"], ["nude", "hong", "troi"], "petals"),
      A("non-me", "Chiếc nón của mẹ", "Mum's hat", "s:non-la", "f:waterlily", ["s:xe-dap", "s:buom", "s:sen-3d"], ["la", "kem", "tim"], "leaves"),
      A("hong-cam", "Hồng cam", "Coral rose", "f:rose-orange", "f:peony-coral", ["s:tim", "s:buom", "s:thu-tim"], ["dao", "vang", "hong"], "petals"),
    ],
  },
  {
    key: "ngay-cua-cha",
    vi: "Thiệp Ngày của Cha",
    en: "Father's Day",
    noteVi: "Chủ nhật thứ ba của tháng 6, gửi người ít nói nhất nhà",
    noteEn: "The third Sunday of June, for the quietest one at home",
    arts: [
      A("bo-con", "Bố và con", "Father and child", "s:bo-con", "s:xe-dap", ["s:tim", "s:ngoi-sao", "s:bong-bay"], ["troi", "vang", "la"], "hearts"),
      A("cau-ca", "Buổi câu cá", "Gone fishing", "s:cau-ca", "s:ca-phe", ["s:la", "s:may", "s:mat-troi"], ["troi", "la", "kem"], "bubbles"),
      A("ca-vat", "Cà vạt của bố", "Dad's tie", "s:ca-vat", "s:dong-ho-tay", ["s:ngoi-sao", "s:kinh", "s:huy-chuong"], ["navy", "troi", "than"], "gold"),
      A("do-nghe", "Hộp đồ nghề", "Toolbox", "s:hop-do-nghe", "s:bua", ["s:nha", "s:chia-khoa", "s:o-to"], ["do", "kem", "than"], "leaves"),
      A("ca-phe", "Cà phê và báo sáng", "Coffee and the paper", "s:ca-phe", "s:bao-giay", ["s:kinh", "s:la", "s:tim"], ["kem", "nude", "than"], "gold"),
      A("quan-co", "Ván cờ", "A game of chess", "s:quan-co", "s:am-tra", ["s:tra", "s:ngoi-sao", "s:kinh"], ["than", "navy", "kem"], "gold"),
      A("bong-da", "Trận bóng cuối tuần", "Weekend match", "s:bong-da", "s:cup-vang", ["s:huy-chuong", "s:ngoi-sao", "s:co-bon-la"], ["la", "troi", "navy"], "confetti"),
      A("o-to", "Những chuyến xe", "On the road", "s:o-to", "s:dia-cau", ["s:may", "s:ngoi-sao", "s:la"], ["dao", "troi", "vang"], "leaves"),
      A("dai-radio", "Chiếc đài cũ", "The old radio", "s:dai-radio", "s:not-nhac", ["s:bang-hinh", "s:ca-phe", "s:may-anh"], ["nude", "than", "la"], "gold"),
      A("cup-vang", "Người hùng của con", "My hero", "s:cup-vang", "s:vuong-mien", ["s:ngoi-sao", "s:tim", "s:huy-chuong"], ["vang", "navy", "do"], "gold"),
      A("mu-non", "Mùa nắng của bố", "Dad's sunny days", "s:non-la", "f:sunflowers", ["s:mat-troi", "s:buom", "s:la"], ["vang", "la", "kem"], "leaves"),
      A("huong-duong", "Hướng dương", "Sunflowers", "f:sunflowers", "f:ranunculus-orange", ["s:tim", "s:buom", "s:hoa-cuc"], ["vang", "dao", "troi"], "petals"),
    ],
  },
  {
    key: "thieu-nhi",
    vi: "Thiệp Quốc tế Thiếu nhi 1/6",
    en: "Children's Day",
    noteVi: "Bong bóng, cánh diều và lời chúc cho các bạn nhỏ",
    noteEn: "Balloons, kites and wishes for little ones",
    arts: [
      A("canh-dieu", "Cánh diều", "Kite", "s:dieu", "s:may", ["s:mat-troi", "s:buom", "s:cau-vong"], ["troi", "vang", "la"], "feathers"),
      A("ky-lan", "Kỳ lân cầu vồng", "Rainbow unicorn", "s:ky-lan", "s:cau-vong", ["s:ngoi-sao", "s:may", "s:tim"], ["tim", "hong", "troi"], "sparkles"),
      A("khung-long", "Khủng long xanh", "Green dinosaur", "s:khung-long", "s:la", ["s:ngoi-sao", "s:dua-hau", "s:mat-troi"], ["la", "vang", "dao"], "leaves"),
      A("bong-bay", "Bóng bay", "Balloons", "s:bong-bay", "s:keo-mut", ["s:may", "s:hop-qua", "s:ngoi-sao"], ["hong", "troi", "vang"], "confetti"),
      A("ngua-go", "Vòng ngựa gỗ", "Carousel", "s:ngua-go", "s:rap-xiec", ["s:ngoi-sao", "s:keo", "s:bong-bay"], ["dao", "kem", "hong"], "confetti"),
      A("ro-bot", "Bạn rô-bốt", "Robot friend", "s:ro-bot", "s:xep-hinh", ["s:ngoi-sao", "s:but-sap", "s:yo-yo"], ["troi", "navy", "dao"], "sparkles"),
      A("but-sap", "Hộp bút sáp", "Crayons", "s:but-sap", "s:cau-vong", ["s:mat-troi", "s:hoa-cuc", "s:ngoi-sao"], ["vang", "troi", "hong"], "confetti"),
      A("gau-truc", "Gấu trúc", "Panda", "s:gau-truc", "s:keo-mut", ["s:la", "s:ga-con", "s:tim"], ["la", "than", "kem"], "leaves"),
      A("thu-bong", "Thú bông", "Plush friends", "s:gau-bong", "s:tho", ["s:ngoi-sao", "s:tim", "s:keo"], ["nude", "hong", "vang"], "hearts"),
      A("ten-lua", "Phi hành gia nhí", "Little astronaut", "s:ten-lua", "s:trang", ["s:ngoi-sao", "s:dia-cau", "s:may"], ["navy", "tim", "troi"], "stars"),
      A("tiec-kem", "Tiệc kem", "Ice cream party", "s:kem", "s:dua-hau", ["s:cherry", "s:dau-tay", "s:keo"], ["dao", "hong", "troi"], "confetti"),
      A("giay-mau", "Giấy vụn sắc màu", "Confetti", "r:giay-vun", "s:rap-xiec", ["s:bong-bay", "s:phao-giay", "s:yo-yo"], ["kem", "troi", "vang"], "confetti"),
    ],
  },
  {
    key: "vu-lan",
    vi: "Thiệp Vu Lan báo hiếu",
    en: "Vu Lan, for our parents",
    noteVi: "Rằm tháng Bảy, bông hồng cài áo và lời biết ơn cha mẹ",
    noteEn: "The seventh full moon, a rose on the chest and thanks to our parents",
    arts: [
      A("hong-do", "Bông hồng đỏ", "The red rose", "f:rose-red-2", "f:roses-red", ["s:tim", "s:buom", "s:thu-tim"], ["do", "kem", "nude"], "petals"),
      A("hong-trang", "Bông hồng trắng", "The white rose", "f:rose-white", "f:rose-silver", ["s:bo-cau", "s:nen", "s:may"], ["troi", "than", "kem"], "feathers"),
      A("sen-hong", "Sen hồng", "Pink lotus", "f:lotus", "f:lotus-bud", ["s:sen-3d", "s:la", "s:buom"], ["hong", "la", "kem"], "petals"),
      A("sung-trang", "Súng trắng", "Water lily", "f:waterlily", "s:la", ["s:bo-cau", "s:buom", "s:sen-3d"], ["la", "troi", "tim"], "petals"),
      A("hoa-dang", "Hoa đăng", "River lanterns", "s:den-dau", "s:sen-3d", ["s:ngoi-sao", "s:nen", "s:trang"], ["navy", "than", "tim"], "fireflies"),
      A("nen-am", "Ngọn nến", "Candle", "s:nen", "f:lotus-2", ["s:ngoi-sao", "s:sen-3d", "s:la"], ["than", "kem", "do"], "fireflies"),
      A("bo-cau", "Chim bồ câu", "Dove", "s:bo-cau", "f:lily-white", ["s:may", "s:la", "s:hoa-cuc"], ["troi", "kem", "la"], "feathers"),
      A("me-con", "Mẹ và con", "Mother and child", "s:me-con", "s:hoa-hong", ["s:tim", "s:hoa-cuc", "s:nen"], ["dao", "nude", "hong"], "petals"),
      A("bo-con", "Bố và con", "Father and child", "s:bo-con", "s:xe-dap", ["s:tim", "s:la", "s:mat-troi"], ["troi", "la", "vang"], "leaves"),
      A("non-la", "Chiếc nón lá", "Conical hat", "s:non-la", "f:lotus-3", ["s:la", "s:bat-com", "s:buom"], ["kem", "la", "vang"], "leaves"),
      A("chen-tra", "Chén trà mời cha", "Tea for Father", "s:am-tra", "s:tra", ["s:la", "s:hoa-anh-dao", "s:sen-3d"], ["kem", "la", "than"], "petals"),
      A("trang-ram", "Trăng rằm tháng Bảy", "Full moon of July", "s:trang-ram", "f:lotus-bud", ["s:may", "s:ngoi-sao", "s:den-dau"], ["navy", "tim", "than"], "stars"),
    ],
  },
  {
    key: "trung-thu",
    vi: "Thiệp Trung thu",
    en: "Mid-Autumn Festival",
    noteVi: "Đèn ông sao, bánh nướng bánh dẻo và đêm trăng đoàn viên",
    noteEn: "Star lanterns, mooncakes and a full-moon reunion",
    arts: [
      A("den-ong-sao", "Đèn ông sao", "Star lantern", "s:den-ong-sao", "s:trang-ram", ["s:ngoi-sao", "s:trong", "s:keo"], ["do", "navy", "vang"], "gold"),
      A("trang-ram", "Trăng rằm", "Full moon", "s:trang-ram", "s:tho-ngoc", ["s:may", "s:ngoi-sao", "s:den-ong-sao"], ["navy", "tim", "than"], "stars"),
      A("banh-nuong", "Bánh nướng", "Mooncake", "s:banh-trung-thu", "s:am-tra", ["s:tra", "s:ngoi-sao", "s:la"], ["vang", "kem", "dao"], "gold"),
      A("tho-ngoc", "Thỏ ngọc", "Jade rabbit", "s:tho-ngoc", "s:trang-ram", ["s:may", "s:hoa-cuc", "s:banh-trung-thu"], ["tim", "troi", "hong"], "stars"),
      A("mua-lan", "Múa lân", "Lion dance", "s:su-tu", "s:trong", ["s:phao-giay", "s:long-den", "s:ngoi-sao"], ["do", "vang", "tet"], "confetti"),
      A("trong-com", "Tiếng trống", "Festival drum", "s:trong", "s:den-ong-sao", ["s:phao-giay", "s:ngoi-sao", "s:banh-trung-thu"], ["tet", "dao", "vang"], "confetti"),
      A("long-den", "Lồng đèn đỏ", "Red lanterns", "s:long-den", "s:banh-trung-thu", ["s:ngoi-sao", "s:trang", "s:long-den"], ["do", "than", "tet"], "gold"),
      A("mam-co", "Mâm cỗ trông trăng", "Moonlight feast", "s:banh-trung-thu", "s:quyt", ["s:dua-hau", "s:keo", "s:den-ong-sao"], ["la", "vang", "dao"], "leaves"),
      A("sen-thu", "Sen cuối mùa", "Late lotus", "f:lotus-3", "s:am-tra", ["s:tra", "s:la", "s:sen-3d"], ["la", "kem", "hong"], "petals"),
      A("dem-sao", "Đêm đầy sao", "Starry night", "r:sao-vang", "s:trang-ram", ["s:ngoi-sao", "s:may", "s:long-den"], ["navy", "than", "tim"], "stars"),
      A("doan-vien", "Đoàn viên", "Reunion", "s:nha", "s:trang-ram", ["s:tra", "s:banh-trung-thu", "s:tim"], ["dao", "kem", "nude"], "fireflies"),
      A("gau-ruoc-den", "Gấu rước đèn", "Bear with a lantern", "s:gau-bong", "s:den-ong-sao", ["s:ngoi-sao", "s:keo-mut", "s:may"], ["vang", "hong", "troi"], "sparkles"),
    ],
  },
  {
    key: "phu-nu-20-10",
    vi: "Thiệp 20/10",
    en: "Vietnamese Women's Day",
    noteVi: "Ngày Phụ nữ Việt Nam: gửi mẹ, vợ, người yêu, cô giáo, đồng nghiệp",
    noteEn: "For mothers, wives, girlfriends, teachers and colleagues in Vietnam",
    arts: [
      A("non-la", "Nón lá", "Conical hat", "s:non-la", "f:lotus-2", ["s:sen-3d", "s:buom", "s:hoa-cuc"], ["hong", "la", "kem"], "petals"),
      A("hong-nhung", "Hồng nhung", "Velvet rose", "f:rose-red-4", "f:rose-red-2", ["s:tim", "s:no", "s:nhan"], ["do", "than", "hong"], "petals"),
      A("bo-pastel", "Bó hoa nhạt màu", "Pastel bouquet", "f:bouquet-pastel", "s:no", ["s:buom", "s:tim", "s:hoa-cuc"], ["nude", "tim", "troi"], "petals"),
      A("sen-hong", "Sen hồng", "Pink lotus", "f:lotus", "f:waterlily", ["s:sen-3d", "s:la", "s:buom"], ["la", "hong", "kem"], "petals"),
      A("mu-rong-vanh", "Mũ rộng vành", "Sun hat", "s:mu-rong-vanh", "f:cosmos", ["s:buom", "s:hoa-cuc", "s:mat-troi"], ["vang", "dao", "la"], "petals"),
      A("giay-do", "Giày đỏ", "Red heels", "s:giay-cao-got", "s:tui-xach", ["s:son", "s:no", "s:ngoi-sao"], ["do", "hong", "than"], "sparkles"),
      A("dam-but", "Dâm bụt", "Hibiscus", "f:hibiscus", "f:daylily", ["s:dam-but", "s:buom", "s:la"], ["dao", "vang", "hong"], "petals"),
      A("cuc-hoa-mi", "Cúc họa mi", "Daisies", "s:hoa-cuc", "f:cosmos", ["s:hoa-cuc", "s:buom", "s:may"], ["troi", "kem", "la"], "petals"),
      A("mau-don", "Mẫu đơn đậm", "Magenta peony", "f:peony-magenta", "f:peony-pearl", ["s:nhan", "s:buom", "s:tim"], ["tim", "hong", "navy"], "petals"),
      A("hong-dao", "Hồng đào", "Peach rose", "f:rose-peach", "f:rose-cream", ["s:thu-tim", "s:tim", "s:buom"], ["dao", "nude", "kem"], "petals"),
      A("lan-trang", "Lan trắng", "White orchid", "f:orchid-white", "f:iris-blue", ["s:buom", "s:nhan", "s:la"], ["troi", "than", "tim"], "petals"),
      A("vuong-mien", "Nữ hoàng của nhà", "Queen of the house", "s:vuong-mien", "s:hoa-hong", ["s:tim-lap-lanh", "s:ngoi-sao", "s:no"], ["vang", "do", "tim"], "gold"),
    ],
  },
  {
    key: "nha-giao",
    vi: "Thiệp 20/11 tặng thầy cô",
    en: "Teachers' Day",
    noteVi: "Ngày Nhà giáo Việt Nam: bảng đen, phấn trắng và lời tri ân",
    noteEn: "Vietnamese Teachers' Day: blackboards, chalk and thanks",
    arts: [
      A("bang-phan", "Bảng đen phấn trắng", "Blackboard and chalk", "s:bang-phan", "s:sach", ["s:but-chi", "s:tao-do", "s:hoa-cuc"], ["la", "kem", "nude"], "leaves"),
      A("co-giao", "Cô giáo", "Her class", "s:co-giao", "f:rose-pink", ["s:tim", "s:sach", "s:hoa-cuc"], ["hong", "dao", "vang"], "petals"),
      A("thay-giao", "Thầy giáo", "His class", "s:thay-giao", "s:chong-sach", ["s:kinh", "s:but-may", "s:ngoi-sao"], ["troi", "kem", "la"], "leaves"),
      A("chong-sach", "Chồng sách", "Stack of books", "s:chong-sach", "s:tao-do", ["s:kinh", "s:but-chi", "s:la-phong"], ["kem", "do", "nude"], "leaves"),
      A("bo-hoa", "Bó hoa tri ân", "Bouquet of thanks", "f:bouquet-pastel", "s:thu-tim", ["s:no", "s:buom", "s:hoa-cuc"], ["nude", "hong", "tim"], "petals"),
      A("hoa-hong", "Hồng cam", "Coral roses", "f:roses-coral", "s:sach", ["s:tim", "s:buom", "s:but-may"], ["dao", "kem", "hong"], "petals"),
      A("huong-duong", "Hướng dương", "Sunflowers", "f:sunflowers", "s:but-chi", ["s:huong-duong", "s:sach", "s:buom"], ["vang", "la", "troi"], "leaves"),
      A("cu-meo", "Cú mèo thông thái", "Wise owl", "s:cu-meo", "s:sach", ["s:kinh", "s:la-phong", "s:ngoi-sao"], ["dao", "than", "navy"], "leaves"),
      A("con-do", "Người đưa đò", "The ferryman", "s:non-la", "f:lotus", ["s:sach", "s:la", "s:bo-cau"], ["la", "kem", "troi"], "leaves"),
      A("san-truong", "Sân trường", "Schoolyard", "s:truong-hoc", "s:xe-dap", ["s:but-chi", "s:la-phong", "s:may"], ["troi", "vang", "do"], "leaves"),
      A("dia-cau", "Quả địa cầu", "The globe", "s:dia-cau", "s:kinh-hien-vi", ["s:thuoc-ke", "s:may-bay", "s:ngoi-sao"], ["navy", "troi", "la"], "stars"),
      A("cup-vang", "Người thầy số một", "Best teacher", "s:cup-vang", "s:bang-khen", ["s:ngoi-sao", "s:huy-chuong", "s:tao-do"], ["vang", "do", "than"], "gold"),
    ],
  },
];

/** Cách xếp trên trang: dịp có ngày đi theo lịch, còn lại gửi lúc nào cũng được. Chỉ đổi thứ tự hiện, khác với thứ tự THEMES (không được đổi). */
export const THEME_GROUPS: { vi: string; en: string; keys: ThemeKey[] }[] = [
  { vi: "Các dịp trong năm", en: "Through the year", keys: ["nam-moi", "chuc-tet", "valentine", "mung-8-3", "ngay-cua-me", "thieu-nhi", "ngay-cua-cha", "vu-lan", "trung-thu", "phu-nu-20-10", "nha-giao", "giang-sinh"] },
  { vi: "Gửi ngày nào cũng được", en: "Any day", keys: ["to-tinh", "nguoi-yeu", "sinh-nhat", "ky-yeu"] },
];

export const THEME_KEYS = THEMES.map((t) => t.key);
export const isThemeKey = (v: unknown): v is ThemeKey => THEME_KEYS.includes(v as ThemeKey);
export const themeOf = (key: ThemeKey) => THEMES.find((t) => t.key === key)!;

/** Số lời thư mẫu mỗi chủ đề (src/cards/letters) */
export const LETTERS_PER_THEME = 30;
export const HAND_COUNT = 11;

/** Mẫu gọn, chỉ gồm khóa và số: gửi được cả danh sách xuống trình duyệt */
export type CardTemplate = { id: string; theme: ThemeKey; art: string; layout: LayoutKey; palette: PaletteKey; hand: number; /** cách bày hình 0–3 */ pose: number; letter: number };

/** Mọi bộ hình của một chủ đề; người dùng thấy như các chủ đề riêng trong dịp đó */
export const artsOf = (t: Theme) => (t.more ? [...t.arts, ...t.more] : t.arts);

function build(theme: Theme, themeIndex: number): CardTemplate[] {
  const list = batch(theme, theme.arts, themeIndex * 2, themeIndex);
  return theme.more ? mix(list, batch(theme, theme.more, themeIndex * 2 + 1, themeIndex + LETTERS_PER_THEME / 2)) : list;
}

function batch(theme: Theme, arts: Art[], hand0: number, letter0: number): CardTemplate[] {
  const total = arts.length * LAYOUT_KEYS.length;
  // Đi chéo bảng (bộ hình × kiểu giấy) để hai mẫu cạnh nhau luôn khác cả hình lẫn giấy; hết một vòng thì dịch kiểu giấy một ô
  const round = lcm(arts.length, LAYOUT_KEYS.length);
  return Array.from({ length: total }, (_, i) => {
    const art = arts[i % arts.length];
    const l = (i + Math.floor(i / round)) % LAYOUT_KEYS.length;
    return {
      id: `${theme.key}.${art.id}.${LAYOUT_KEYS[l]}`,
      theme: theme.key,
      art: art.id,
      layout: LAYOUT_KEYS[l],
      palette: art.pal[(l + Math.floor(i / arts.length)) % art.pal.length],
      hand: (i * 3 + hand0) % HAND_COUNT,
      pose: (l + Math.floor(i / arts.length)) % 4,
      letter: (i * 11 + letter0) % LETTERS_PER_THEME,
    };
  });
}

/** Xen mẫu thêm sau vào giữa mẫu cũ cho trang đầu có cả hai; không để hai mẫu cùng kiểu giấy đứng cạnh nhau */
function mix(base: CardTemplate[], extra: CardTemplate[]) {
  const out: CardTemplate[] = [];
  const every = Math.floor(base.length / extra.length);
  let e = 0;
  base.forEach((t, i) => {
    out.push(t);
    const next = extra[e];
    if (next && i + 1 >= (e + 1) * every - 1 && next.layout !== t.layout && next.layout !== base[i + 1]?.layout) {
      out.push(next);
      e++;
    }
  });
  return [...out, ...extra.slice(e)];
}

function lcm(a: number, b: number) {
  const gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : x);
  return (a * b) / gcd(a, b);
}

export const CARD_TEMPLATES: CardTemplate[] = THEMES.flatMap(build);
const BY_ID = new Map(CARD_TEMPLATES.map((t) => [t.id, t]));
export const getCardTemplate = (id: string) => BY_ID.get(id);
export const templatesOf = (theme: ThemeKey) => CARD_TEMPLATES.filter((t) => t.theme === theme);
export const artOf = (t: CardTemplate) => artsOf(themeOf(t.theme)).find((a) => a.id === t.art)!;
/** "Hồng đỏ · Giấy kẻ dòng" */
export const cardName = (t: CardTemplate, lang: "vi" | "en" = "vi") => `${artOf(t)[lang]} · ${LAYOUTS[t.layout][lang]}`;

/** Độ dài tối đa của từng ô (form và server dùng chung) */
export const LIMITS = { toName: 40, title: 60, body: 2000, closing: 60, fromName: 40 } as const;
export type LetterText = { toName: string; title: string; body: string; closing: string; fromName: string };
