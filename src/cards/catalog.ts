import type { Flower } from "@/templates/flowers";
import type { PhotoOpeningId } from "@/templates/photo-openings";
import type { Effect } from "@/templates";

/**
 * Danh mục thiệp thư tay: 8 chủ đề × 12 bộ hình × 15 kiểu giấy = 1.440 mẫu.
 * Mỗi mẫu là một cặp (bộ hình, kiểu giấy) không lặp trong chủ đề; màu, nét chữ, cách bày hình và lời thư xoay theo mẫu.
 * LetterCard.templateId lưu id mẫu ("to-tinh.hong-do.ke"): đừng đổi khóa chủ đề, bộ hình, kiểu giấy đã có.
 * Thêm chủ đề: đặt ở cuối THEMES (nét chữ, lời thư xoay theo thứ tự chủ đề). Thêm mẫu: thêm một bộ hình (được 15 mẫu) hoặc một kiểu giấy (được 12 mẫu mỗi chủ đề). File này chạy được ở client.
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
export const assetUrl = (a: Asset) => (a[0] === "f" ? `/hoa/${a.slice(2)}.webp` : `/thiep-tay/${a.slice(2)}.webp`);

type P3 = [PaletteKey, PaletteKey, PaletteKey];
/** main: hình lớn; second: hình phụ; small: ba hình nhỏ rải quanh mép */
export type Art = { id: string; vi: string; en: string; main: Asset; second: Asset; small: [Asset, Asset, Asset]; pal: P3; fx: Effect };
const A = (id: string, vi: string, en: string, main: Asset, second: Asset, small: [Asset, Asset, Asset], pal: P3, fx: Effect): Art => ({ id, vi, en, main, second, small, pal, fx });

export type Theme = { key: ThemeKey; vi: string; en: string; noteVi: string; noteEn: string; arts: Art[] };
export type ThemeKey = "to-tinh" | "nguoi-yeu" | "sinh-nhat" | "giang-sinh" | "chuc-tet" | "mung-8-3" | "valentine" | "ky-yeu";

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
];

export const THEME_KEYS = THEMES.map((t) => t.key);
export const isThemeKey = (v: unknown): v is ThemeKey => THEME_KEYS.includes(v as ThemeKey);
export const themeOf = (key: ThemeKey) => THEMES.find((t) => t.key === key)!;

/** Số lời thư mẫu mỗi chủ đề (src/cards/letters) */
export const LETTERS_PER_THEME = 30;
export const HAND_COUNT = 11;

/** Mẫu gọn, chỉ gồm khóa và số: gửi được cả danh sách xuống trình duyệt */
export type CardTemplate = { id: string; theme: ThemeKey; art: string; layout: LayoutKey; palette: PaletteKey; hand: number; /** cách bày hình 0–3 */ pose: number; letter: number };

function build(theme: Theme, themeIndex: number): CardTemplate[] {
  const { arts } = theme;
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
      hand: (i * 3 + themeIndex * 2) % HAND_COUNT,
      pose: (l + Math.floor(i / arts.length)) % 4,
      letter: (i * 11 + themeIndex) % LETTERS_PER_THEME,
    };
  });
}

function lcm(a: number, b: number) {
  const gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : x);
  return (a * b) / gcd(a, b);
}

export const CARD_TEMPLATES: CardTemplate[] = THEMES.flatMap(build);
const BY_ID = new Map(CARD_TEMPLATES.map((t) => [t.id, t]));
export const getCardTemplate = (id: string) => BY_ID.get(id);
export const templatesOf = (theme: ThemeKey) => CARD_TEMPLATES.filter((t) => t.theme === theme);
export const artOf = (t: CardTemplate) => themeOf(t.theme).arts.find((a) => a.id === t.art)!;
/** "Hồng đỏ · Giấy kẻ dòng" */
export const cardName = (t: CardTemplate, lang: "vi" | "en" = "vi") => `${artOf(t)[lang]} · ${LAYOUTS[t.layout][lang]}`;

/** Độ dài tối đa của từng ô (form và server dùng chung) */
export const LIMITS = { toName: 40, title: 60, body: 2000, closing: 60, fromName: 40 } as const;
export type LetterText = { toName: string; title: string; body: string; closing: string; fromName: string };
