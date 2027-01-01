import { REBUILT, familySets } from "./photo-families";
import { PHOTO_OPENINGS, type PhotoOpeningId } from "./photo-openings";
import type { HideKey } from "./design";
import {
  beVietnam,
  cormorant,
  dancing,
  greatVibes,
  lobster,
  lora,
  montserrat,
  oswald,
  pacifico,
  patrickHand,
  pinyon,
  playfair,
} from "./fonts";
import { CATALOG } from "./catalog";
import { CATALOG_CRAFT } from "./catalog-craft";
import { CATALOG_MORE } from "./catalog-more";
import { CATALOG_NEW } from "./catalog-new";
import { CATALOG_SCENES } from "./catalog-scenes";
import { CATALOG_SHOT } from "./catalog-shot";
import type { CraftColors, CraftKind } from "./craft-paint";
import type { Shot } from "./HeroShot";
import type { SamplePhotoId } from "./sample-photo";
import { sceneMap } from "./shot-kinds";
import type { ShotKind } from "./ShotOpening";
import type { Flower } from "./flowers";
import type { SealDesign, SealFinish } from "./Europe";

/**
 * Mẫu thiệp được định nghĩa trong code (không phải DB). Wedding.templateId trỏ tới `id` ở đây.
 * Thêm mẫu mới: thêm một phần tử vào TEMPLATES. Đổi `id` của mẫu đã có sẽ làm hỏng thiệp cũ.
 *
 * Một mẫu = bố cục (layout) + bảng màu + font + hiệu ứng. Bố cục quyết định phần mở đầu
 * (Heroes.tsx), kiểu khung nội dung (skins.css: .skin-{layout}) và kiểu album (Gallery.tsx).
 */
export type Layout =
  | "classic"
  | "cinema"
  | "polaroid"
  | "magazine"
  | "oriental"
  | "botanical"
  | "deco"
  | "ocean"
  | "forest"
  | "neon"
  | "vintage"
  | "watercolor"
  | "split"
  | "floral"
  | "minimal"
  | "luxe"
  | "atelier"
  // Thiệp cưới Việt hiện đại (HeroesVN.tsx): ảnh vòm + lá thật, Song Hỷ đỏ vàng, ảnh bìa tràn màn hình
  | "arch"
  | "songhy"
  | "cover"
  // HeroesStyle.tsx: tạp chí Hàn Quốc, sổ tay scrapbook, vé boarding pass, dải phim + lịch tháng
  | "seoul"
  | "scrapbook"
  | "boarding"
  | "filmcal"
  // HeroesPhoto.tsx: lấy ảnh cưới làm chủ đạo: nơ lụa, khung tim, rèm hỷ, tem thư, kính mờ, đôi ảnh
  | "ribbon"
  | "heartframe"
  | "hyred"
  | "stamp"
  | "glass"
  | "diptych"
  // HeroesCollage.tsx: bìa nhiều ảnh (tới 6 ảnh): lưới bento, ba khung vòm, dây kẹp ảnh, lưới 6 ô, ảnh chồng lớp
  | "mosaic"
  | "triptych"
  | "clothesline"
  | "grid6"
  | "layered"
  // HeroShot.tsx: ảnh cưới làm chủ, mười kiểu bìa (Template.shot)
  | "anhcuoi"
  // Nghề Việt (Craft.tsx): thêu lụa, khảm trai, mộc bản Đông Hồ; hoa văn riêng từng cặp (motif.ts)
  | CraftKind;

/**
 * Kiểu thân thiệp (các mục sau phần mở đầu), Invitation.tsx + bodies.css:
 * - cards: khung bo góc (kiểu cũ)
 * - suite: từng mục là một tấm thiệp giấy in rời đặt trên nền vải lanh
 * - editorial: kiểu tạp chí, không khung, đánh số mục, chữ căn trái, ngày cưới chữ lớn
 * - story: một đường chỉ dọc nối các mục như các chương của câu chuyện
 * - vn: thiệp cưới Việt: nền giấy, tiêu đề song ngữ (chữ hoa + chữ thảo), nhánh lá thật đầu mỗi mục,
 *   khối "Thông tin lễ cưới" với hai họ và khối ngày THỨ | NGÀY | THÁNG
 * - deck: xem từng tấm như story: mỗi mục là một tấm thiệp giấy mép xé trên nền tối, vuốt/chạm để
 *   chuyển tấm, thanh tiến trình ở trên, chữ hiện dần từ mờ sang nét (BodyDeck.tsx + StoryDeck.tsx)
 * - seoul: tạp chí cưới Hàn Quốc: nhiều khoảng trắng, chữ serif mảnh, số mục "— 01 —", nhãn chữ dọc,
 *   ảnh viền trắng tràn màn hình (modern.css .body-seoul)
 * - journal: sổ tay scrapbook: trang giấy chấm bi, mỗi mục là mẩu giấy dán băng keo washi đặt lệch,
 *   tiêu đề viết tay, ảnh polaroid (modern.css .body-journal)
 */
export type Body = "cards" | "suite" | "editorial" | "story" | "vn" | "deck" | "seoul" | "journal";

export type Opening =
  | "hy-thu"
  | "envelope"
  | "curtain"
  | "book"
  | "film"
  | "doors"
  | "bloom"
  | "scroll"
  | "heart"
  | "polaroid"
  | "gift"
  | "iris"
  | "fan"
  | "ticket"
  | "clouds"
  | "letter"
  | "seal"
  | "vellum"
  // Màn 3D (three/*)
  | "ringbox"
  | "vinyl"
  | "snowglobe"
  | "lanterns"
  | "silk"
  | "champagne"
  | "balloons"
  | "lacquer"
  | "photos"
  | "foldcard"
  | "emboss"
  // Ảnh cưới của chính hai bạn (ShotOpening.tsx): lấy nét, nắng qua cửa sổ, khe ảnh, lụa mỏng và 25 màn trong shot-kinds.ts
  | ShotKind
  // Nghề Việt (three/craft.ts): món đồ được làm ra trước mắt khách, hoa văn riêng từng cặp
  | CraftKind
  // Phong bì hai cánh viền lượn sóng, hoa văn dập nổi, niêm sáp giữa (OpeningsStory.tsx)
  | "gatefold";

export type Effect =
  | "petals"
  | "hearts"
  | "sparkles"
  | "stars"
  | "snow"
  | "leaves"
  | "fireflies"
  | "bubbles"
  | "confetti"
  | "lanterns"
  | "gold"
  | "butterflies"
  | "balloons"
  | "blossoms"
  | "dandelion"
  | "feathers"
  | "none";

export const OPENING_LABEL: Record<Opening, string> = {
  "hy-thu": "Hỷ thư dấu son",
  envelope: "Mở phong bì",
  curtain: "Kéo rèm",
  book: "Lật bìa sách",
  film: "Máy chiếu phim",
  doors: "Mở cổng",
  bloom: "Hoa nở",
  scroll: "Cuộn thư",
  heart: "Trái tim",
  polaroid: "Ảnh polaroid",
  gift: "Hộp quà",
  iris: "Ống kính",
  fan: "Quạt xòe",
  ticket: "Vé hành trình",
  clouds: "Mây bay",
  letter: "Lá thư gấp",
  seal: "Phong bì sáp niêm phong",
  vellum: "Giấy lụa & ruy băng",
  ringbox: "Hộp nhẫn nhung",
  vinyl: "Đĩa than tình ca",
  snowglobe: "Quả cầu tuyết",
  lanterns: "Thả đèn trời",
  silk: "Vén khăn lụa",
  champagne: "Nâng ly champagne",
  balloons: "Bóng bay",
  lacquer: "Tráp sơn mài",
  photos: "Xấp ảnh kỷ niệm",
  foldcard: "Thiệp gập ruy băng",
  emboss: "Phong bì dập nổi",
  theu: "Thêu tên trên lụa",
  kham: "Khảm trai sơn mài",
  moc: "In tranh mộc bản",
  laynet: "Lấy nét",
  nang: "Nắng qua cửa sổ",
  khe: "Khe ảnh",
  voan: "Lụa mỏng",
  ...sceneMap((k) => k.vi),
  gatefold: "Phong bì hai cánh",
};

/** Tên kiểu mở thiệp bằng tiếng Anh (website song ngữ, /en/templates) */
const OPENING_LABEL_EN: Record<Opening, string> = {
  "hy-thu": "Vermilion seal",
  envelope: "Envelope",
  curtain: "Curtain",
  book: "Book cover",
  film: "Film projector",
  doors: "Gates",
  bloom: "Blooming flower",
  scroll: "Scroll",
  heart: "Heart",
  polaroid: "Polaroid",
  gift: "Gift box",
  iris: "Camera lens",
  fan: "Folding fan",
  ticket: "Travel ticket",
  clouds: "Clouds",
  letter: "Folded letter",
  seal: "Wax-sealed envelope",
  vellum: "Vellum & ribbon",
  ringbox: "Velvet ring box",
  vinyl: "Love-song vinyl",
  snowglobe: "Snow globe",
  lanterns: "Sky lanterns",
  silk: "Silk veil",
  champagne: "Champagne toast",
  balloons: "Balloons",
  lacquer: "Lacquer box",
  photos: "Photo stack",
  foldcard: "Ribbon fold card",
  emboss: "Embossed envelope",
  theu: "Silk embroidery",
  kham: "Mother-of-pearl inlay",
  moc: "Woodblock print",
  laynet: "Coming into focus",
  nang: "Window sunlight",
  khe: "Photo slit",
  voan: "Sheer silk",
  ...sceneMap((k) => k.en),
  gatefold: "Gatefold envelope",
};
export const openingLabel = (o: Opening, lang: "vi" | "en" = "vi") => (lang === "en" ? OPENING_LABEL_EN[o] : OPENING_LABEL[o]);

/** Phong cách: để lọc mẫu ở trang /templates và khi chọn mẫu */
export type Category =
  | "hoa-tuoi"
  | "toi-gian"
  | "sang-trong"
  | "truyen-thong"
  | "han-quoc"
  | "co-dien"
  | "lang-man"
  | "thien-nhien"
  | "hien-dai"
  | "vui-tuoi"
  | "chau-au"
  | "anh-cuoi"
  | "nghe-viet";

export const CATEGORY_LABEL: Record<Category, string> = {
  "anh-cuoi": "Ảnh cưới",
  "nghe-viet": "Chất Việt",
  "chau-au": "Châu Âu",
  "hoa-tuoi": "Hoa tươi",
  "toi-gian": "Tối giản",
  "sang-trong": "Sang trọng",
  "truyen-thong": "Truyền thống",
  "han-quoc": "Hàn Quốc",
  "co-dien": "Cổ điển",
  "lang-man": "Lãng mạn",
  "thien-nhien": "Thiên nhiên",
  "hien-dai": "Hiện đại",
  "vui-tuoi": "Vui tươi",
};

const CATEGORY_LABEL_EN: Record<Category, string> = {
  "anh-cuoi": "Your photos",
  "nghe-viet": "Vietnamese style",
  "chau-au": "European",
  "hoa-tuoi": "Floral",
  "toi-gian": "Minimal",
  "sang-trong": "Luxury",
  "truyen-thong": "Traditional",
  "han-quoc": "Korean",
  "co-dien": "Classic",
  "lang-man": "Romantic",
  "thien-nhien": "Nature",
  "hien-dai": "Modern",
  "vui-tuoi": "Playful",
};
export const categoryLabel = (c: Category, lang: "vi" | "en" = "vi") => (lang === "en" ? CATEGORY_LABEL_EN[c] : CATEGORY_LABEL[c]);

/**
 * Trang trí bằng ảnh hoa thật (public/hoa, Decor.tsx): đặt quanh phần mở đầu,
 * làm hoa văn ngăn cách các mục và (nếu effect = "blossoms") rơi làm hiệu ứng.
 */
export type Decor = {
  /** 2-4 loại hoa; hoa đầu tiên là hoa chính (to nhất) */
  flowers: Flower[];
  /** Cách sắp xếp quanh phần mở đầu */
  style: "corners" | "arch" | "cascade" | "sides" | "wreath" | "bouquet";
  /** Thêm hai cụm hoa nhỏ cố định ở góc màn hình khi cuộn */
  frame?: boolean;
};

export type Template = {
  id: string;
  name: string;
  description: string;
  premium: boolean;
  layout: Layout;
  /** Màn mở đầu (Opening.tsx) */
  opening: Opening;
  /** Kiểu các mục hiện ra khi cuộn tới (skins.css: [data-reveal]) */
  reveal: "up" | "zoom" | "blur" | "slide" | "flip";
  /** Kiểu chữ tên hiện từng ký tự (skins.css: [data-text]) */
  textFx: "rise" | "drop" | "glow" | "flip";
  /** Hiệu ứng hạt phủ lên thiệp (Effects.tsx); màu theo effectColor */
  effect: Effect;
  /** Màu hạt hiệu ứng; mặc định = accent */
  effectColor?: string;
  colors: {
    bg: string;
    surface: string;
    text: string;
    muted: string;
    accent: string;
    /** Nền màn hình phong bì; mặc định pha từ accent */
    deep?: string;
    /** Nền khung ngày lễ; mặc định pha từ accent */
    panel?: string;
  };
  /** className của font cho tên cô dâu chú rể */
  nameFont: string;
  /** className của font cho tiêu đề */
  headingFont: string;
  ornament: "line" | "flowers" | "stars" | "double-happiness" | "clouds" | "leaves" | "deco" | "waves" | "none";
  /** Phong cách để lọc; mặc định suy từ bố cục */
  category?: Category;
  /** Hoa thật trang trí (tùy chọn) */
  decor?: Decor;
  /** Kiểu thân thiệp; mặc định suy từ bố cục (bodyOf) */
  body?: Body;
  /** Màu sáp niêm phong (màn mở seal/vellum, bố cục atelier); mặc định = accent */
  seal?: string;
  /** Màu giấy phong bì / thiệp in; mặc định = surface */
  paper?: string;
  /** Hoa văn khắc trên con dấu sáp (Europe.tsx); mặc định chữ lồng */
  sealDesign?: SealDesign;
  /** Chất sáp: mờ / ánh ngọc / nhũ kim loại; mặc định ánh ngọc */
  sealFinish?: SealFinish;
  /** Hoa văn dập nổi trên nắp phong bì cách tân (màn mở "emboss"); mặc định baroque */
  emboss?: "baroque" | "lace";
  /** Màu chỉ / vỏ trai / mực in của bộ Nghề Việt; mặc định CRAFT_DEFAULT */
  craft?: CraftColors;
  /** Kiểu bìa của bộ "Ảnh cưới" (layout anhcuoi); mặc định full */
  shot?: Shot;
  /** Biến thể của màn mở trong shot-kinds.ts: ba số của shader và hạt giống; mặc định SCENE[kind].v */
  variant?: [number, number, number, number];
  /** Ảnh minh họa cố định của mẫu; mặc định samplePhotoOf tự chọn */
  sample?: SamplePhotoId;
  /** Màn mở bằng ảnh / video thật (photo-openings.ts); có thì thay cho `opening` */
  photoOpening?: PhotoOpeningId;
  /** Mục chủ thiệp ẩn đi khi tự thiết kế (design.ts); mẫu gốc không dùng */
  hide?: HideKey[];
};

export const LAYOUT_LABEL: Record<Layout, string> = {
  classic: "Cổ điển",
  cinema: "Điện ảnh",
  polaroid: "Polaroid",
  magazine: "Tạp chí",
  oriental: "Truyền thống",
  botanical: "Vườn hoa",
  deco: "Sang trọng",
  ocean: "Biển",
  forest: "Xanh rêu",
  neon: "Neon",
  vintage: "Thư tay",
  watercolor: "Màu nước",
  split: "Chia đôi",
  floral: "Hoa thật",
  minimal: "Tối giản",
  luxe: "Đen vàng",
  atelier: "Thiệp in châu Âu",
  arch: "Khung vòm",
  songhy: "Song Hỷ",
  cover: "Ảnh bìa",
  seoul: "Tạp chí Hàn",
  scrapbook: "Sổ tay",
  boarding: "Vé máy bay",
  filmcal: "Phim & lịch",
  ribbon: "Nơ lụa",
  heartframe: "Khung tim",
  hyred: "Rèm hỷ",
  stamp: "Tem thư",
  glass: "Kính mờ",
  diptych: "Đôi ảnh",
  mosaic: "Lưới ảnh",
  triptych: "Ba khung vòm",
  clothesline: "Dây kẹp ảnh",
  grid6: "Lưới 6 ô",
  layered: "Ảnh chồng lớp",
  theu: "Thêu lụa",
  kham: "Khảm trai",
  moc: "Tranh mộc bản",
  anhcuoi: "Ảnh cưới",
};

const LAYOUT_CATEGORY: Record<Layout, Category> = {
  classic: "co-dien",
  cinema: "hien-dai",
  polaroid: "lang-man",
  magazine: "hien-dai",
  oriental: "truyen-thong",
  botanical: "thien-nhien",
  deco: "sang-trong",
  ocean: "thien-nhien",
  forest: "thien-nhien",
  neon: "hien-dai",
  vintage: "co-dien",
  watercolor: "lang-man",
  split: "han-quoc",
  floral: "hoa-tuoi",
  minimal: "toi-gian",
  luxe: "sang-trong",
  atelier: "chau-au",
  arch: "thien-nhien",
  songhy: "truyen-thong",
  cover: "hien-dai",
  seoul: "han-quoc",
  scrapbook: "vui-tuoi",
  boarding: "hien-dai",
  filmcal: "co-dien",
  ribbon: "han-quoc",
  heartframe: "lang-man",
  hyred: "truyen-thong",
  stamp: "vui-tuoi",
  glass: "hien-dai",
  diptych: "han-quoc",
  mosaic: "hien-dai",
  triptych: "lang-man",
  clothesline: "vui-tuoi",
  grid6: "han-quoc",
  layered: "hien-dai",
  theu: "nghe-viet",
  kham: "nghe-viet",
  moc: "nghe-viet",
  anhcuoi: "anh-cuoi",
};

export function categoryOf(t: Template): Category {
  return t.category ?? LAYOUT_CATEGORY[t.layout];
}

/** Mỗi bố cục một kiểu thân mặc định, để các mẫu khác bố cục thì phần thân cũng khác nhau */
const LAYOUT_BODY: Record<Layout, Body> = {
  classic: "suite",
  cinema: "editorial",
  polaroid: "story",
  magazine: "editorial",
  oriental: "cards",
  botanical: "story",
  deco: "editorial",
  ocean: "story",
  forest: "cards",
  neon: "cards",
  vintage: "suite",
  watercolor: "story",
  split: "editorial",
  floral: "suite",
  minimal: "editorial",
  luxe: "cards",
  atelier: "suite",
  arch: "vn",
  songhy: "vn",
  cover: "vn",
  seoul: "seoul",
  scrapbook: "journal",
  boarding: "journal",
  filmcal: "seoul",
  ribbon: "seoul",
  heartframe: "story",
  hyred: "vn",
  stamp: "journal",
  glass: "editorial",
  diptych: "editorial",
  mosaic: "editorial",
  triptych: "story",
  clothesline: "journal",
  grid6: "seoul",
  layered: "editorial",
  theu: "vn",
  kham: "editorial",
  moc: "suite",
  anhcuoi: "editorial",
};

export const BODY_LABEL: Record<Body, string> = {
  cards: "Khung thẻ",
  suite: "Bộ thiệp giấy",
  editorial: "Tạp chí",
  story: "Câu chuyện",
  vn: "Thiệp Việt",
  deck: "Xem từng tấm",
  seoul: "Tạp chí Hàn",
  journal: "Sổ tay",
};

export function bodyOf(t: Template): Body {
  return t.body ?? LAYOUT_BODY[t.layout];
}

/** 26 mẫu đầu tiên (giữ nguyên id); các bộ sưu tập sau nằm ở catalog.ts */
const BASE: Template[] = [
  // ---- Miễn phí ----
  {
    id: "polaroid",
    name: "Polaroid",
    description: "Sổ ảnh polaroid lật bìa, ảnh rơi xuống bàn, tim bay",
    premium: false,
    layout: "polaroid",
    opening: "book",
    reveal: "slide",
    textFx: "drop",
    effect: "hearts",
    colors: { bg: "#efe5d5", surface: "#fffcf6", text: "#3b3027", muted: "#84725f", accent: "#c0563f" },
    nameFont: patrickHand.className,
    headingFont: cormorant.className,
    ornament: "line",
  },
  {
    id: "vuon-hoa",
    name: "Vườn hoa",
    sample: "white",
    description: "Cành lá tự vẽ quanh ảnh, lá xanh rơi",
    premium: false,
    layout: "botanical",
    opening: "envelope",
    reveal: "blur",
    textFx: "rise",
    effect: "leaves",
    colors: { bg: "#f2f1e6", surface: "#fbfaf3", text: "#32402e", muted: "#6c7a65", accent: "#6b8f5e" },
    nameFont: greatVibes.className,
    headingFont: cormorant.className,
    ornament: "leaves",
  },
  {
    id: "co-dien",
    name: "Cổ điển",
    description: "Kéo rèm nhung, viền vàng, bụi vàng lấp lánh",
    premium: false,
    layout: "classic",
    opening: "curtain",
    reveal: "up",
    textFx: "glow",
    effect: "gold",
    colors: { bg: "#f7f1e5", surface: "#fffaf0", text: "#3d3224", muted: "#7a6a55", accent: "#b08d57" },
    nameFont: playfair.className,
    headingFont: playfair.className,
    ornament: "line",
  },
  {
    id: "toi-gian",
    name: "Tối giản",
    description: "Trắng đen hiện đại, sạch sẽ",
    premium: false,
    layout: "classic",
    opening: "envelope",
    reveal: "up",
    textFx: "rise",
    effect: "none",
    colors: { bg: "#ffffff", surface: "#f5f5f4", text: "#1c1917", muted: "#78716c", accent: "#1c1917" },
    nameFont: beVietnam.className,
    headingFont: beVietnam.className,
    ornament: "none",
  },

  {
    id: "thu-tay",
    name: "Thư tay",
    description: "Lá thư cổ điển, tem bưu điện, dấu mộc đóng ngày cưới",
    premium: false,
    layout: "vintage",
    opening: "envelope",
    reveal: "blur",
    textFx: "rise",
    effect: "petals",
    effectColor: "#c9a27e",
    colors: {
      bg: "#efe6d6",
      surface: "#f8f2e6",
      text: "#4a3b2c",
      muted: "#85725c",
      accent: "#9c4a32",
      deep: "#6e4b33",
      panel: "#7a5236",
    },
    nameFont: dancing.className,
    headingFont: lora.className,
    ornament: "line",
  },
  {
    id: "den-trang",
    name: "Đen trắng",
    description: "Chia đôi kiểu Hàn, đen trắng tối giản, máy chiếu phim",
    premium: false,
    layout: "split",
    opening: "film",
    reveal: "slide",
    textFx: "flip",
    effect: "none",
    colors: {
      bg: "#f4f4f2",
      surface: "#ffffff",
      text: "#111111",
      muted: "#6b6b6b",
      accent: "#111111",
      deep: "#111111",
      panel: "#1f1f1f",
    },
    nameFont: playfair.className,
    headingFont: montserrat.className,
    ornament: "none",
  },

  // ---- Premium ----
  {
    id: "xanh-reu",
    name: "Xanh Rêu",
    description: "Xanh rêu ánh kim, phong bì 3D, carousel ảnh xoay",
    premium: true,
    layout: "forest",
    opening: "envelope",
    reveal: "up",
    textFx: "rise",
    effect: "petals",
    effectColor: "#a8c2a5",
    colors: {
      bg: "#315b40",
      surface: "#2a4e37",
      text: "#ffffff",
      muted: "#e1eae0",
      accent: "#c5a66d",
      deep: "#1a3223",
      panel: "#6d7650",
    },
    nameFont: cormorant.className,
    headingFont: cormorant.className,
    ornament: "leaves",
  },
  {
    id: "hy-su",
    name: "Hỷ Sự",
    description: "Rèm đỏ, đèn lồng đung đưa, đèn trời bay lên",
    premium: true,
    layout: "oriental",
    opening: "curtain",
    reveal: "zoom",
    textFx: "glow",
    effect: "lanterns",
    colors: {
      bg: "#8d1118",
      surface: "#7a0e14",
      text: "#fbe8c6",
      muted: "#e8c58c",
      accent: "#e6b04a",
      deep: "#5c0a0f",
      panel: "#a3171c",
    },
    nameFont: dancing.className,
    headingFont: playfair.className,
    ornament: "clouds",
  },
  {
    id: "song-hy",
    name: "Song Hỷ",
    description: "Nền kem, đỏ truyền thống, chữ Hỷ",
    premium: true,
    layout: "oriental",
    opening: "envelope",
    reveal: "zoom",
    textFx: "rise",
    effect: "petals",
    colors: { bg: "#fbf1e3", surface: "#fffaf2", text: "#5b1a12", muted: "#8a5a4a", accent: "#a3171c" },
    nameFont: dancing.className,
    headingFont: playfair.className,
    ornament: "double-happiness",
  },
  {
    id: "dien-anh",
    name: "Điện ảnh",
    description: "Máy chiếu đếm ngược 3-2-1, ảnh toàn màn hình, dải phim",
    premium: true,
    layout: "cinema",
    opening: "film",
    reveal: "blur",
    textFx: "flip",
    effect: "sparkles",
    colors: { bg: "#0e0e10", surface: "#19191c", text: "#f2ede4", muted: "#a39d93", accent: "#d6b67a" },
    nameFont: greatVibes.className,
    headingFont: cormorant.className,
    ornament: "line",
  },
  {
    id: "hoang-gia",
    name: "Hoàng gia",
    description: "Rèm sân khấu, tia nắng xoay, chữ ánh kim",
    premium: true,
    layout: "deco",
    opening: "curtain",
    reveal: "flip",
    textFx: "glow",
    effect: "gold",
    colors: { bg: "#0b0b0c", surface: "#141416", text: "#f4ead3", muted: "#b5a684", accent: "#cfa64b" },
    nameFont: greatVibes.className,
    headingFont: cormorant.className,
    ornament: "deco",
  },
  {
    id: "tap-chi",
    name: "Tạp chí",
    description: "Lật bìa tạp chí, bố cục báo chí, pháo giấy",
    premium: true,
    layout: "magazine",
    opening: "book",
    reveal: "slide",
    textFx: "flip",
    effect: "confetti",
    colors: { bg: "#f4f1ec", surface: "#ffffff", text: "#141414", muted: "#6b6b6b", accent: "#b3122e" },
    nameFont: cormorant.className,
    headingFont: oswald.className,
    ornament: "none",
  },
  {
    id: "bien-xanh",
    name: "Biển xanh",
    description: "Sóng biển chuyển động, bong bóng nổi",
    premium: true,
    layout: "ocean",
    opening: "envelope",
    reveal: "up",
    textFx: "drop",
    effect: "bubbles",
    colors: { bg: "#eaf4f5", surface: "#ffffff", text: "#12343b", muted: "#557a82", accent: "#2a8ca0" },
    nameFont: greatVibes.className,
    headingFont: cormorant.className,
    ornament: "waves",
  },
  {
    id: "mua-thu",
    name: "Mùa thu",
    description: "Lật bìa sách, cam đất ấm áp, lá thu rơi",
    premium: true,
    layout: "botanical",
    opening: "book",
    reveal: "blur",
    textFx: "rise",
    effect: "leaves",
    colors: { bg: "#f7eee3", surface: "#fffaf3", text: "#4a2e1d", muted: "#8b6a55", accent: "#c0703a" },
    nameFont: greatVibes.className,
    headingFont: cormorant.className,
    ornament: "leaves",
  },
  {
    id: "hoa-hong",
    name: "Hoa hồng",
    description: "Hồng phấn lãng mạn, cánh hoa rơi",
    premium: true,
    layout: "classic",
    opening: "envelope",
    reveal: "zoom",
    textFx: "rise",
    effect: "petals",
    colors: { bg: "#fbeef0", surface: "#fff7f8", text: "#5a2a35", muted: "#9b6b75", accent: "#d4738a" },
    nameFont: greatVibes.className,
    headingFont: playfair.className,
    ornament: "flowers",
  },
  {
    id: "dem-sao",
    name: "Đêm sao",
    description: "Máy chiếu phim, xanh đêm, sao lấp lánh",
    premium: true,
    layout: "classic",
    opening: "film",
    reveal: "blur",
    textFx: "glow",
    effect: "stars",
    colors: { bg: "#141c33", surface: "#1d2745", text: "#f3ead3", muted: "#b9b29c", accent: "#d9b45a" },
    nameFont: pinyon.className,
    headingFont: playfair.className,
    ornament: "stars",
  },
  {
    id: "neon-party",
    name: "Neon Party",
    description: "Biển hiệu neon nhấp nháy, lưới retro, pháo giấy",
    premium: true,
    layout: "neon",
    opening: "film",
    reveal: "zoom",
    textFx: "glow",
    effect: "confetti",
    effectColor: "#7cf7ff",
    colors: {
      bg: "#0d0a1a",
      surface: "#17122b",
      text: "#f5f0ff",
      muted: "#b7a9d6",
      accent: "#ff4fa3",
      deep: "#08060f",
      panel: "#2a1747",
    },
    nameFont: pacifico.className,
    headingFont: montserrat.className,
    ornament: "stars",
  },
  {
    id: "mau-nuoc",
    name: "Màu nước",
    description: "Mảng màu nước loang chuyển động, bướm bay, lật bìa",
    premium: true,
    layout: "watercolor",
    opening: "book",
    reveal: "zoom",
    textFx: "rise",
    effect: "butterflies",
    effectColor: "#e7a8c6",
    colors: {
      bg: "#fbf7f4",
      surface: "#ffffff",
      text: "#4b3f48",
      muted: "#8d7f88",
      accent: "#c27ba0",
      deep: "#7d4d68",
      panel: "#9a6585",
    },
    nameFont: greatVibes.className,
    headingFont: cormorant.className,
    ornament: "flowers",
  },
  {
    id: "keo-ngot",
    name: "Kẹo ngọt",
    description: "Pastel ngọt ngào, bóng bay bay lên, chữ rơi nảy",
    premium: true,
    layout: "watercolor",
    opening: "envelope",
    reveal: "slide",
    textFx: "drop",
    effect: "balloons",
    effectColor: "#ffb3c7",
    colors: {
      bg: "#fff6f2",
      surface: "#ffffff",
      text: "#5a4150",
      muted: "#9a8291",
      accent: "#f08aa8",
      deep: "#c25c7d",
      panel: "#d9718f",
    },
    nameFont: lobster.className,
    headingFont: lora.className,
    ornament: "flowers",
  },
  {
    id: "cung-dinh",
    name: "Cung đình",
    description: "Vàng hoàng cung, cổng son mở ra, bụi vàng",
    premium: true,
    layout: "oriental",
    opening: "doors",
    reveal: "zoom",
    textFx: "glow",
    effect: "gold",
    effectColor: "#e0b64f",
    colors: {
      bg: "#f6e7b8",
      surface: "#fff6da",
      text: "#5a2a0c",
      muted: "#8c6232",
      accent: "#b8862b",
      deep: "#6b1d14",
      panel: "#7d2318",
    },
    nameFont: dancing.className,
    headingFont: playfair.className,
    ornament: "clouds",
  },
  {
    id: "pho-co",
    name: "Phố cổ",
    description: "Tường vàng phố cổ, cánh cửa gỗ mở ra, lá me bay",
    premium: true,
    layout: "vintage",
    opening: "doors",
    reveal: "blur",
    textFx: "rise",
    effect: "leaves",
    effectColor: "#c9a227",
    colors: {
      bg: "#f3e3b5",
      surface: "#fbf1d4",
      text: "#4a3518",
      muted: "#806434",
      accent: "#8a5a2b",
      deep: "#5a3a1e",
      panel: "#6b4423",
    },
    nameFont: dancing.className,
    headingFont: lora.className,
    ornament: "leaves",
  },
  {
    id: "mua-dong",
    name: "Mùa đông",
    description: "Xanh băng giá, tuyết rơi, lật bìa sách",
    premium: true,
    layout: "classic",
    opening: "book",
    reveal: "blur",
    textFx: "glow",
    effect: "snow",
    colors: {
      bg: "#eaf1f7",
      surface: "#f8fbfe",
      text: "#23384d",
      muted: "#64798d",
      accent: "#5b88b2",
      deep: "#1d3550",
      panel: "#33587e",
    },
    nameFont: pinyon.className,
    headingFont: cormorant.className,
    ornament: "stars",
  },
  {
    id: "buom-xuan",
    name: "Bướm xuân",
    description: "Tím lilac, bướm bay quanh cành hoa tự vẽ",
    premium: true,
    layout: "botanical",
    opening: "envelope",
    reveal: "zoom",
    textFx: "rise",
    effect: "butterflies",
    effectColor: "#c4a8e8",
    colors: {
      bg: "#f5f0fa",
      surface: "#fdfbff",
      text: "#47385a",
      muted: "#85779a",
      accent: "#9a79c4",
      deep: "#4f3a72",
      panel: "#6d55a0",
    },
    nameFont: greatVibes.className,
    headingFont: cormorant.className,
    ornament: "leaves",
  },
  {
    id: "hoang-hon",
    name: "Hoàng hôn",
    description: "Biển lúc hoàng hôn, sóng cam, bụi nắng",
    premium: true,
    layout: "ocean",
    opening: "book",
    reveal: "up",
    textFx: "drop",
    effect: "gold",
    effectColor: "#ffc27a",
    colors: {
      bg: "#fff1e6",
      surface: "#fffaf5",
      text: "#5a2e1f",
      muted: "#9a6a55",
      accent: "#e0703f",
      deep: "#7a2e2a",
      panel: "#c4563a",
    },
    nameFont: dancing.className,
    headingFont: cormorant.className,
    ornament: "waves",
  },
  {
    id: "co-tich",
    name: "Cổ tích",
    description: "Đêm cổ tích tím vàng, cổng lâu đài mở, bướm phát sáng",
    premium: true,
    layout: "deco",
    opening: "doors",
    reveal: "flip",
    textFx: "glow",
    effect: "butterflies",
    effectColor: "#f3d98b",
    colors: {
      bg: "#1b1535",
      surface: "#241c45",
      text: "#f6efff",
      muted: "#b8acd8",
      accent: "#e8c46a",
      deep: "#120d26",
      panel: "#3a2c6b",
    },
    nameFont: pinyon.className,
    headingFont: playfair.className,
    ornament: "stars",
  },
  {
    id: "seoul",
    name: "Seoul",
    description: "Chia đôi kiểu Hàn, be ấm, chữ thanh mảnh",
    premium: true,
    layout: "split",
    opening: "envelope",
    reveal: "slide",
    textFx: "rise",
    effect: "petals",
    effectColor: "#e6cdb5",
    colors: {
      bg: "#f3ede6",
      surface: "#faf7f3",
      text: "#3d342c",
      muted: "#847565",
      accent: "#a88b6a",
      deep: "#5c4a38",
      panel: "#7a6550",
    },
    nameFont: cormorant.className,
    headingFont: montserrat.className,
    ornament: "line",
  },
];

/** Kiểu mở đã dựng thật: bộ ảnh + phim riêng `giay-{id}` / `cuon-{id}` nếu có, không thì bộ gần màu mẫu nhất trong nhóm */
const withPaper = (t: Template): Template => {
  const family = REBUILT[t.opening];
  if (t.photoOpening || !family) return t;
  const id = `${family}${t.id}`;
  return { ...t, photoOpening: id in PHOTO_OPENINGS ? (id as PhotoOpeningId) : familySets(family, t.seal ?? t.colors.accent, t.paper ?? t.colors.surface)[0] };
};

export const TEMPLATES: Template[] = [...BASE, ...CATALOG, ...CATALOG_MORE, ...CATALOG_CRAFT, ...CATALOG_SHOT, ...CATALOG_SCENES, ...CATALOG_NEW].map(withPaper);

export const DEFAULT_TEMPLATE_ID = "polaroid";

const BY_ID = new Map(TEMPLATES.map((t) => [t.id, t]));

export function getTemplate(id: string): Template {
  return BY_ID.get(id) ?? TEMPLATES[0];
}

export function isTemplateId(id: string) {
  return BY_ID.has(id);
}
