import { LAYOUT_KEYS, type CardTemplate } from "./catalog";

/**
 * Nhạc nền của thiệp thư tay. Các bài không lời do scripts/gen-letter-music.py tạo (giai điệu thuộc phạm vi công cộng hoặc tự viết),
 * nằm ở public/nhac-thu/<khóa>.mp3. Mỗi bộ hình có hai bài hợp với nó, kiểu giấy chọn một; người viết đổi bài hoặc tắt nhạc được.
 * Khóa bài lưu trong LetterCard.music ("t:<khóa>"): không đổi tên, không xóa.
 */
export const TUNES = {
  canon: ["Canon cung Rê trưởng", "Canon in D", "Pachelbel"],
  elise: ["Für Elise", "Für Elise", "Beethoven"],
  gymnopedie: ["Gymnopédie số 1", "Gymnopédie No. 1", "Satie"],
  minuet: ["Minuet cung Son trưởng", "Minuet in G", "Petzold"],
  greensleeves: ["Greensleeves", "Greensleeves", "Dân ca Anh"],
  ru: ["Khúc hát ru", "Lullaby", "Brahms"],
  "nang-som": ["Nắng sớm", "Early Sun", "Amoframe"],
  "nhieu-sao": ["Đêm nhiều sao", "Starry Night", "Amoframe"],
  "vong-xoay": ["Vòng xoay nhỏ", "Little Carousel", "Amoframe"],
  "sinh-nhat": ["Mừng sinh nhật", "Happy Birthday", "Hill"],
  "bong-bong": ["Bong bóng bay", "Balloon Day", "Amoframe"],
  jingle: ["Jingle Bells", "Jingle Bells", "Pierpont"],
  "dem-thanh": ["Đêm thánh vô cùng", "Silent Night", "Gruber"],
  merry: ["We Wish You a Merry Christmas", "We Wish You a Merry Christmas", "Dân ca Anh"],
  tannenbaum: ["O Tannenbaum", "O Christmas Tree", "Dân ca Đức"],
  auld: ["Auld Lang Syne", "Auld Lang Syne", "Dân ca Scotland"],
  "xuan-sang": ["Xuân sang", "Spring Arrives", "Amoframe"],
  "tra-xuan": ["Trà xuân", "Spring Tea", "Amoframe"],
  "hoi-xuan": ["Hội xuân", "Spring Festival", "Amoframe"],
  "mua-phuong": ["Mùa phượng", "Flame Tree Season", "Amoframe"],
  "tan-truong": ["Tan trường", "After School", "Amoframe"],
} as const satisfies Record<string, readonly [vi: string, en: string, by: string]>;

export type TuneKey = keyof typeof TUNES;
export const TUNE_KEYS = Object.keys(TUNES) as TuneKey[];

const BY_ART: Record<CardTemplate["theme"], Record<string, readonly [TuneKey, TuneKey]>> = {
  "to-tinh": {
    "hong-do": ["canon", "elise"], "thu-tim": ["nang-som", "vong-xoay"], "gau-bong": ["vong-xoay", "ru"], "tulip-tim": ["gymnopedie", "canon"],
    "hai-quy": ["canon", "nang-som"], "meo-con": ["vong-xoay", "minuet"], "tra-sua": ["nang-som", "nhieu-sao"], "xe-dap": ["nang-som", "vong-xoay"],
    "canh-dao": ["gymnopedie", "nang-som"], "dem-sao": ["nhieu-sao", "gymnopedie"], "hong-phan": ["elise", "canon"], "ban-nhac": ["elise", "minuet"],
  },
  "nguoi-yeu": {
    "mau-don": ["canon", "gymnopedie"], "ca-phe": ["nhieu-sao", "nang-som"], sen: ["gymnopedie", "tra-xuan"], "rai-ca": ["vong-xoay", "ru"],
    "tho-gau": ["ru", "vong-xoay"], "chuyen-bay": ["nang-som", "greensleeves"], "hong-cam": ["elise", "nang-som"], "thien-nga": ["gymnopedie", "elise"],
    "may-anh": ["nhieu-sao", "nang-som"], "tim-vang": ["canon", "nhieu-sao"], "huong-duong": ["nang-som", "minuet"], "hong-xanh": ["greensleeves", "canon"],
  },
  "sinh-nhat": {
    "banh-kem": ["sinh-nhat", "bong-bong"], "bong-bay": ["bong-bong", "sinh-nhat"], "giay-mau": ["bong-bong", "sinh-nhat"], cupcake: ["sinh-nhat", "vong-xoay"],
    "gau-qua": ["sinh-nhat", "vong-xoay"], "vuong-mien": ["sinh-nhat", "minuet"], "nang-ly": ["bong-bong", "sinh-nhat"], "vuon-hoa": ["sinh-nhat", "nang-som"],
    "ten-lua": ["bong-bong", "sinh-nhat"], "kem-mat": ["bong-bong", "sinh-nhat"], "vong-quay": ["vong-xoay", "sinh-nhat"], "nhu-vang": ["sinh-nhat", "canon"],
  },
  "giang-sinh": {
    "canh-thong": ["dem-thanh", "tannenbaum"], "qua-chau": ["jingle", "merry"], "day-thong": ["tannenbaum", "merry"], "cay-thong": ["tannenbaum", "jingle"],
    "ong-gia-noel": ["jingle", "merry"], "nguoi-tuyet": ["merry", "jingle"], "tuan-loc": ["jingle", "merry"], "bong-tuyet": ["dem-thanh", "greensleeves"],
    "nen-am": ["dem-thanh", "tannenbaum"], "nha-banh": ["merry", "tannenbaum"], "canh-cut": ["merry", "jingle"], "dem-thanh": ["dem-thanh", "greensleeves"],
  },
  "chuc-tet": {
    "canh-dao": ["xuan-sang", "tra-xuan"], "canh-mai": ["xuan-sang", "hoi-xuan"], "long-den": ["hoi-xuan", "tra-xuan"], "phao-hoa": ["hoi-xuan", "auld"],
    "quyt-vang": ["xuan-sang", "hoi-xuan"], "de-con": ["hoi-xuan", "xuan-sang"], "tra-xuan": ["tra-xuan", "xuan-sang"], "phao-do": ["hoi-xuan", "xuan-sang"],
    "tra-mi": ["tra-xuan", "xuan-sang"], "nhu-vang": ["auld", "xuan-sang"], "lan-trang": ["tra-xuan", "auld"], "nguyet-que": ["xuan-sang", "tra-xuan"],
  },
  "mung-8-3": {
    "bo-hong": ["canon", "nang-som"], tulip: ["minuet", "nang-som"], "mau-don": ["gymnopedie", "canon"], "bo-hoa": ["nang-som", "minuet"],
    "son-moi": ["vong-xoay", "nhieu-sao"], "sen-trang": ["tra-xuan", "gymnopedie"], "hong-kem": ["elise", "canon"], "hong-hac": ["nang-som", "bong-bong"],
    "dong-tien": ["minuet", "nang-som"], "buom-xuan": ["vong-xoay", "minuet"], "vuong-mien": ["minuet", "canon"], "hue-tay": ["gymnopedie", "elise"],
  },
  valentine: {
    "so-co-la": ["nhieu-sao", "vong-xoay"], "hong-nhung": ["canon", "elise"], "mui-ten": ["vong-xoay", "nang-som"], "tim-nhu": ["elise", "gymnopedie"],
    "nhan-doi": ["canon", "gymnopedie"], "nu-hon": ["nhieu-sao", "canon"], "dau-tay": ["nang-som", "vong-xoay"], "ruou-vang": ["gymnopedie", "nhieu-sao"],
    "chia-khoa": ["vong-xoay", "elise"], cherry: ["nang-som", "nhieu-sao"], "hong-leo": ["greensleeves", "canon"], "trang-sao": ["nhieu-sao", "gymnopedie"],
  },
  "ky-yeu": {
    "canh-phuong": ["mua-phuong", "auld"], "mu-cu-nhan": ["tan-truong", "canon"], "san-truong": ["tan-truong", "mua-phuong"], "cuon-phim": ["auld", "mua-phuong"],
    "chong-sach": ["mua-phuong", "nang-som"], "hoa-tot-nghiep": ["canon", "mua-phuong"], "ba-lo": ["tan-truong", "nang-som"], "ghi-ta": ["mua-phuong", "tan-truong"],
    "doi-cu-nhan": ["tan-truong", "canon"], "huong-duong": ["nang-som", "tan-truong"], "cup-vang": ["tan-truong", "auld"], "bay-xa": ["nhieu-sao", "tan-truong"],
  },
};

export function tuneOf(t: CardTemplate): TuneKey {
  return (BY_ART[t.theme][t.art] ?? (["canon", "nang-som"] as const))[LAYOUT_KEYS.indexOf(t.layout) % 2];
}

export const isTune = (k: string): k is TuneKey => Object.hasOwn(TUNES, k);
export const tuneSrc = (k: TuneKey) => `/nhac-thu/${k}.mp3`;

/** Lựa chọn nhạc của người viết: null = theo mẫu, "off" = tắt, "t:<bài>", "k:<id bài trong kho>" */
export type MusicChoice = string | null;

/** Bài dùng cho một lá thư khi không chọn từ kho nhạc; null = không phát nhạc */
export function tuneFor(choice: MusicChoice, t: CardTemplate): TuneKey | null {
  if (choice === "off") return null;
  const k = choice?.startsWith("t:") ? choice.slice(2) : "";
  return isTune(k) ? k : tuneOf(t);
}
