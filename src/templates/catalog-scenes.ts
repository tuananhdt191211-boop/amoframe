import { cormorant, fraunces, garamond, lora, notoDisplay, playfair, prata } from "./fonts";
import type { Shot } from "./HeroShot";
import type { Category, Template } from "./index";
import type { SamplePhotoId } from "./sample-photo";
import type { SceneKind } from "./shot-kinds";

/**
 * 250 mẫu "Ảnh cưới" với 25 màn mở mới (tháng 12/2026): 14 màn chất Việt, 11 màn khác, mỗi màn 10 mẫu,
 * mỗi mẫu một kiểu bìa và một bảng màu khác nhau. `id` = {màn}-{bảng màu}, đã phát hành thì không đổi:
 * chỉ thêm vào CUỐI SCENES_ROWS và CUỐI danh sách bảng màu của từng màn (thứ tự quyết định bìa, ảnh, phông chữ).
 */

/** Tên, rồi bg, surface, text, muted, accent, deep, panel. Độ tương phản có test (tests/catalog-scenes.test.ts) */
export const PALETTES = {
  "do-son": ["đỏ son", "#faf6f1", "#ffffff", "#2f1a1a", "#7a5f5b", "#9c2430", "#420a12", "#86202b"],
  ruou: ["rượu vang", "#f6eeec", "#fffaf9", "#33171c", "#785c61", "#86273c", "#300a14", "#651b2d"],
  "hong-dat": ["hồng đất", "#f5e6de", "#fdf5f0", "#3f1f18", "#7a5549", "#9a4230", "#43150c", "#8a3a29"],
  phan: ["phấn hồng", "#f8ebe9", "#fffafa", "#3c2628", "#7c5c5e", "#a04e59", "#381a1e", "#87444d"],
  dao: ["đào", "#fbeadd", "#fffaf5", "#40281c", "#7e5d4c", "#a8532f", "#3c1c0d", "#8c4a2d"],
  "mat-ong": ["mật ong", "#f8edd6", "#fffaf0", "#3b2c14", "#775f3a", "#8a5c14", "#33230a", "#7d5a20"],
  "voi-vang": ["vôi vàng", "#f5e7c6", "#fffaee", "#33301c", "#6f6343", "#37604f", "#172a22", "#3a6152"],
  rom: ["rơm", "#f6f0dd", "#fffdf5", "#38321f", "#716849", "#7d6428", "#2c260f", "#6b5a2c"],
  tra: ["trà", "#f3ece2", "#fcf8f2", "#33281e", "#75644f", "#8a5f35", "#2a1d12", "#6d4c2e"],
  "ca-phe": ["cà phê", "#efe8e1", "#fbf8f5", "#2e2320", "#6d5c55", "#6b4636", "#231613", "#553a30"],
  "trang-nga": ["trắng ngà", "#f7f5f0", "#ffffff", "#2b2a28", "#6a6762", "#6f6253", "#201f1d", "#575046"],
  khoi: ["khói", "#ebebea", "#f9f9f8", "#29292a", "#626164", "#5a5a5f", "#1d1d1f", "#4a4a4f"],
  "o-liu": ["ô liu", "#f4f2e7", "#fdfcf6", "#2f301f", "#68694f", "#66672c", "#25260f", "#55572e"],
  reu: ["rêu", "#e9ede4", "#f9fbf7", "#21302a", "#566860", "#3f6b56", "#14241d", "#345647"],
  "la-non": ["lá non", "#f1f3ea", "#fbfcf7", "#26301f", "#5f6b55", "#566f3c", "#1d2816", "#4b5f38"],
  ngoc: ["ngọc", "#e6f0ec", "#f8fcfa", "#17302a", "#4e6a62", "#1f6b5a", "#0c2620", "#1f5a4c"],
  "ho-thuy": ["hồ thủy", "#e4eff0", "#f7fcfc", "#17303a", "#4e6870", "#246a7a", "#0d262e", "#235766"],
  bien: ["biển", "#e9f0f5", "#fafdff", "#1b2c3a", "#546673", "#2b6189", "#0f2233", "#28526f"],
  cham: ["chàm", "#f2f3f6", "#ffffff", "#1b2438", "#596279", "#2c4478", "#0f1830", "#22355f"],
  "lam-khoi": ["lam khói", "#eef1f3", "#fafbfc", "#232c35", "#5c6975", "#46627c", "#18232e", "#3c5266"],
  "tim-khoai": ["tím khoai", "#f1edf3", "#fdfbfe", "#2d2136", "#6a5b75", "#6b4387", "#22142d", "#533669"],
  "oai-huong": ["oải hương", "#f0eff6", "#fdfdff", "#2a2a3c", "#626278", "#5f5a96", "#1d1c33", "#4d4980"],
  dem: ["đêm", "#17202e", "#212c3d", "#f2ede4", "#aab3c1", "#d8bd94", "#0b111b", "#2c3c55"],
  than: ["than", "#1b1a1c", "#262427", "#f3eee8", "#b3aaa3", "#d9a79a", "#0d0c0e", "#433335"],
  "man-chin": ["mận chín", "#2a1420", "#381d2c", "#f8ebea", "#cdaab4", "#e3b1a4", "#17080f", "#5a2a41"],
  "reu-dem": ["rêu đêm", "#16241f", "#20322b", "#eff0e6", "#a9b9ae", "#cdbb8c", "#0a130f", "#2f4a3e"],
} as const satisfies Record<string, readonly [string, string, string, string, string, string, string, string]>;
type PaletteId = keyof typeof PALETTES;

const SHOTS: Shot[] = ["full", "arch", "matted", "band", "half", "circle", "offset", "poster", "strip", "headline"];
const SHOT_TEXT: Record<Shot, string> = {
  full: "ảnh bìa kín màn hình",
  matted: "ảnh đặt trong lề giấy",
  offset: "hai tấm ảnh lệch nhau",
  half: "nửa trên là ảnh, nửa dưới là tên",
  strip: "dải màu dọc mang tên bên ảnh",
  headline: "tên thật to trên ảnh tràn đáy",
  arch: "ảnh trong ô vòm",
  circle: "ảnh trong khung tròn",
  band: "tên trên dải màu ngang giữa hai ảnh",
  poster: "ảnh và tên trên nền màu đậm",
};
const PHOTOS: SamplePhotoId[] = ["red", "bouquet", "aodai", "letter", "red", "hoa", "aodai", "quat", "red", "thu"];
const FONTS = [
  [cormorant, cormorant],
  [notoDisplay, cormorant],
  [garamond, garamond],
  [playfair, playfair],
  [prata, garamond],
  [cormorant, garamond],
  [fraunces, lora],
] as const;
const BODIES = ["editorial", "vn", "seoul", "suite", "story"] as const;
const REVEALS = ["up", "blur", "up", "slide", "zoom", "up"] as const;
/** Hạt bay nhẹ, chỉ ở vài bảng màu hợp với nó */
const EFFECTS: Partial<Record<PaletteId, Template["effect"]>> = { phan: "petals", dao: "petals", "la-non": "leaves", reu: "leaves", dem: "stars", "reu-dem": "fireflies", "oai-huong": "feathers", "mat-ong": "dandelion" };

type Row = {
  o: SceneKind;
  /** Đầu tên mẫu, ghép với tên bảng màu */
  name: string;
  /** Câu tả màn mở */
  d: string;
  cat: Category;
  /** 10 bảng màu; mẫu đầu tiên miễn phí */
  c: PaletteId[];
  /** Biến thể của shader, xoay vòng (nghĩa của từng số: shot-scenes.ts) */
  v: [number, number, number][];
  /** Ảnh minh họa, xoay vòng; mặc định PHOTOS */
  p?: SamplePhotoId[];
};

export const SCENE_ROWS: Row[] = [
  // ───────── Chất Việt ─────────
  { o: "cuachop", name: "Cửa chớp", d: "Ô cửa chớp gỗ trên tường vôi mở ra tấm ảnh của hai bạn", cat: "nghe-viet",
    c: ["voi-vang", "ngoc", "trang-nga", "ho-thuy", "dao", "cham", "reu", "ca-phe", "do-son", "lam-khoi"], v: [[0.16, 0, 0], [0.22, 0, 0], [0.12, 0, 0]] },
  { o: "manhtre", name: "Mành tre", d: "Nắng lọt qua mành tre, mành cuốn lên thì thấy hai bạn", cat: "nghe-viet",
    c: ["rom", "tra", "la-non", "mat-ong", "trang-nga", "o-liu", "hong-dat", "ca-phe", "reu", "voi-vang"], v: [[0.7, 0, 0], [0.45, 0, 0], [0.9, 0, 0]] },
  { o: "giaydo", name: "Giấy dó", d: "Tờ giấy dó soi trước đèn, ảnh hiện dần qua thớ giấy", cat: "nghe-viet",
    c: ["tra", "trang-nga", "rom", "phan", "do-son", "khoi", "la-non", "ho-thuy", "dao", "tim-khoai"], v: [[0.4, 0, 0], [0.15, 0, 0], [0.65, 0, 0]] },
  { o: "songhy", name: "Song hỷ", d: "Chữ hỷ đôi trổ trên giấy một màu, nhìn vào thấy ảnh cưới", cat: "truyen-thong",
    c: ["do-son", "ruou", "hong-dat", "ngoc", "cham", "man-chin", "mat-ong", "reu", "tim-khoai", "than"], v: [[1, 0, 0], [1, 1, 0], [0.92, 1, 0]], p: ["bouquet", "aodai", "letter", "hoa", "red", "thu", "aodai", "quat"] },
  { o: "denlong", name: "Đèn lồng", d: "Đèn lồng lụa sáng lúc chập tối rồi bay lên nhường chỗ cho ảnh cưới", cat: "nghe-viet",
    c: ["do-son", "dem", "voi-vang", "ruou", "man-chin", "cham", "hong-dat", "reu-dem", "tim-khoai", "than"], v: [[0, 0, 0], [1, 0, 0], [2, 1, 0], [0, 1, 0]] },
  { o: "sonmai", name: "Sơn mài", d: "Mặt sơn mài vân mây rắc bụi vàng, mài nhẹ là hiện ra ảnh", cat: "nghe-viet",
    c: ["do-son", "than", "ngoc", "cham", "ruou", "ca-phe", "reu-dem", "hong-dat", "dem", "man-chin"], v: [[1.2, 0, 0], [0.7, 0, 0], [1.8, 0, 0]] },
  { o: "gam", name: "Gấm", d: "Tấm gấm dệt hoa văn chìm, chạm vào là vén sang bên", cat: "nghe-viet",
    c: ["ruou", "cham", "mat-ong", "reu", "tim-khoai", "do-son", "ho-thuy", "than", "hong-dat", "oai-huong"], v: [[4.6, 0, 0.3], [4.6, 1, 0.3], [5.4, 2, 0.25]] },
  { o: "nonla", name: "Nón lá", d: "Lòng nón lá ngược nắng, vành nón nâng lên thấy hai bạn", cat: "nghe-viet",
    c: ["rom", "trang-nga", "tra", "la-non", "phan", "mat-ong", "bien", "o-liu", "dao", "khoi"], v: [[0, 0.6, 0], [0.5, 0.3, 0], [-0.5, 0.8, 0]] },
  { o: "gachgio", name: "Gạch gió", d: "Bức tường gạch thông gió, nắng và ảnh lọt qua từng ô hoa", cat: "nghe-viet",
    c: ["trang-nga", "hong-dat", "ngoc", "voi-vang", "khoi", "phan", "bien", "rom", "reu", "tra"], v: [[0, 4, 0], [1, 5, 0.1], [2, 4, 0.05], [3, 5, 0], [0, 5, 0.12]] },
  { o: "trongdong", name: "Trống đồng", d: "Vòng hoa văn trống đồng và đàn chim lạc quay thật chậm", cat: "nghe-viet",
    c: ["do-son", "ca-phe", "ngoc", "cham", "than", "mat-ong", "ruou", "reu-dem", "ho-thuy", "dem"], v: [[14, 10, 0.72], [12, 8, 0.72], [16, 12, 0.72], [14, 9, 0.9]] },
  { o: "bongcau", name: "Bóng cau", d: "Bóng tàu cau đung đưa trên tường vôi trong nắng", cat: "nghe-viet",
    c: ["voi-vang", "trang-nga", "dao", "la-non", "ho-thuy", "tra", "phan", "lam-khoi", "mat-ong", "reu"], v: [[0, 26, 0], [1, 26, 1], [0, 22, 1.4], [1, 30, 0.6]] },
  { o: "gachbong", name: "Gạch bông", d: "Nền gạch bông nhà xưa, từng viên lật theo sóng để lộ thiệp", cat: "nghe-viet",
    c: ["cham", "ngoc", "hong-dat", "mat-ong", "ruou", "ho-thuy", "tim-khoai", "o-liu", "do-son", "khoi"], v: [[0, 6, 1], [1, 6, 1], [2, 6, 1], [3, 6, 1]] },
  { o: "quatgiay", name: "Quạt giấy", d: "Chiếc quạt giấy in ảnh cưới xoè ra giữa trang", cat: "nghe-viet",
    c: ["do-son", "trang-nga", "phan", "reu", "cham", "rom", "ruou", "ho-thuy", "tim-khoai", "ca-phe"], v: [[0.56, 1.28, 0.6], [0.5, 1.4, 0.2], [0.6, 1.2, 0.85]], p: ["red", "aodai", "bouquet", "quat", "letter"] },
  { o: "tohong", name: "Tơ hồng", d: "Hai sợi tơ se vào nhau trên trang giấy trống, ảnh hiện ra quanh sợi tơ", cat: "nghe-viet",
    c: ["do-son", "phan", "trang-nga", "hong-dat", "ruou", "ngoc", "oai-huong", "dao", "bien", "khoi"], v: [[52, -0.12, 0.0058], [44, -0.15, 0.007], [64, -0.1, 0.0048]] },

  // ───────── Thể loại khác ─────────
  { o: "lattrang", name: "Trang giấy", d: "Trang giấy dán ảnh hé góc, chạm vào là lật sang", cat: "co-dien",
    c: ["trang-nga", "tra", "phan", "la-non", "lam-khoi", "do-son", "rom", "oai-huong", "ca-phe", "ho-thuy"], v: [[2, -0.35, 0.4], [2, 0.3, 0.6], [2, -0.6, 0.2]] },
  { o: "cuonphim", name: "Dải phim", d: "Dải phim chạy trên bàn soi, dừng ở khung hình của hai bạn", cat: "hien-dai",
    c: ["khoi", "mat-ong", "trang-nga", "lam-khoi", "hong-dat", "o-liu", "ruou", "bien", "tra", "phan"], v: [[-0.1, 0, 0.5], [0.08, 1, 0.8], [0, 0, 0.2], [-0.14, 1, 0.3]] },
  { o: "bokeh", name: "Đèn đêm", d: "Đốm đèn đêm lơ lửng rồi ảnh nét dần", cat: "lang-man",
    c: ["dem", "ruou", "than", "cham", "man-chin", "ca-phe", "reu-dem", "tim-khoai", "ho-thuy", "hong-dat"], v: [[1, 0, 0], [0.8, 0.6, 0], [1.25, 0.3, 0]] },
  { o: "saodem", name: "Trời sao", d: "Bầu trời sao quay chậm, chạm vào thì sao kéo thành vệt sáng", cat: "lang-man",
    c: ["dem", "cham", "tim-khoai", "reu-dem", "than", "bien", "man-chin", "ho-thuy", "oai-huong", "khoi"], v: [[0, -0.2, 0], [0.5, 0.42, 0], [-0.4, -0.35, 0], [0, 0.5, 0]] },
  { o: "sactroi", name: "Sắc trời", d: "Mảng màu mềm như trời rạng, tan ra thành thiệp", cat: "hien-dai",
    c: ["dao", "oai-huong", "phan", "ho-thuy", "mat-ong", "bien", "hong-dat", "tim-khoai", "la-non", "lam-khoi"], v: [[0, 0, 0]] },
  { o: "ovom", name: "Ô vòm", d: "Bức tường mịn có ô cửa nhìn vào ảnh, chạm vào là bước qua", cat: "toi-gian",
    c: ["trang-nga", "hong-dat", "la-non", "khoi", "rom", "phan", "ho-thuy", "tra", "lam-khoi", "dao"], v: [[0, 0, 0], [1, 1, 0], [2, 2, 0], [0, 2.6, 0], [3, 0.6, 0]] },
  { o: "satin", name: "Satin", d: "Tấm satin một màu gợn sóng chậm, trượt đi để lộ thiệp", cat: "sang-trong",
    c: ["ruou", "ngoc", "ca-phe", "dem", "phan", "do-son", "o-liu", "oai-huong", "than", "bien"], v: [[0.5, 0.35, 1.2], [-0.6, -0.4, 1], [1.2, 0.1, 1.4]] },
  { o: "chudap", name: "Chữ dập", d: "Tên hai bạn dập chìm trên giấy bông dày, ánh sáng lướt qua", cat: "chau-au",
    c: ["trang-nga", "lam-khoi", "phan", "rom", "reu", "tra", "oai-huong", "khoi", "do-son", "ho-thuy"], v: [[0.8, 1, 0], [0.55, 0, 0.6], [0.95, 1, -0.5]] },
  { o: "anhly", name: "Ánh ly", d: "Nắng xuyên ly thủy tinh, vân sáng loang trên khăn lanh", cat: "toi-gian",
    c: ["trang-nga", "mat-ong", "phan", "khoi", "la-non", "dao", "bien", "rom", "oai-huong", "ngoc"], v: [[1, 0, 0.3], [0.8, 1, 0.5], [1.2, 2, 0.4]] },
  { o: "chamin", name: "Chấm in", d: "Ảnh in chấm mực kiểu báo chí, chấm nở ra thành ảnh thật", cat: "vui-tuoi",
    c: ["cham", "do-son", "reu", "trang-nga", "tim-khoai", "ho-thuy", "hong-dat", "khoi", "bien", "ca-phe"], v: [[4.6, 0.4, 1], [5.4, 0.78, 1], [4, 0.2, 1]], p: ["red", "aodai", "letter", "red", "bouquet", "aodai", "quat"] },
  { o: "phacchi", name: "Phác chì", d: "Ảnh vẽ bằng nét chì, chạm vào thì lên màu", cat: "lang-man",
    c: ["trang-nga", "khoi", "tra", "lam-khoi", "phan", "rom", "la-non", "oai-huong", "do-son", "ngoc"], v: [[0.9, 1, 0.3], [0.6, 1, 0.6], [1.2, 1, 0.15]], p: ["aodai", "bouquet", "aodai", "letter", "hoa"] },
];

export const CATALOG_SCENES: Template[] = SCENE_ROWS.flatMap((r, i) =>
  r.c.map((c, j) => {
    const [color, bg, surface, text, muted, accent, deep, panel] = PALETTES[c];
    const shot = SHOTS[(i * 3 + j) % SHOTS.length];
    const photos = r.p ?? PHOTOS;
    const [name, heading] = FONTS[(i * 2 + j) % FONTS.length];
    return {
      id: `${r.o}-${c}`,
      name: `${r.name} ${color}`,
      description: `${r.d}; ${SHOT_TEXT[shot]}`,
      premium: j > 0,
      layout: "anhcuoi",
      category: r.cat,
      opening: r.o,
      variant: [...r.v[j % r.v.length], (i * 1.7 + j * 2.3) % 19] as Template["variant"],
      shot,
      sample: photos[(i + j) % photos.length],
      body: BODIES[(i + j * 2) % BODIES.length],
      reveal: REVEALS[(i + j) % REVEALS.length],
      textFx: "rise",
      effect: EFFECTS[c] ?? "none",
      colors: { bg, surface, text, muted, accent, deep, panel },
      nameFont: name.className,
      headingFont: heading.className,
      ornament: "line",
    } satisfies Template;
  }),
);
