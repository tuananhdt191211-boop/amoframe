import { OBJECT_CARDS, OBJECT_COLORS, OBJECT_TRACKS } from "./photo-objects";
import { ENVELOPE_TRACK } from "./envelope-track";
import { SCROLL_TRACK } from "./scroll-track";
import { ROSE_CLAY_TRACK } from "./rose-clay-track";

/**
 * Màn mở thiệp dựng từ ảnh / video thật (PhotoOpening.tsx), thay cho màn vẽ bằng code.
 * Mỗi bộ là các file trong public/mo-thiep/<id>/:
 *  - still.webp: ảnh phong bì đang đóng, khung dọc 9:16 (nên ≥ 1080×1920), phong bì ở giữa,
 *    còn khoảng nền trống phía trên và dưới để in tên, ngày cưới, tên khách;
 *  - open.mp4 (tùy chọn): video 3-6 giây, cùng khung hình đầu với still.webp
 *    (dấu sáp vỡ, nắp mở, thiệp trượt ra), H.264, không tiếng, không lặp. Không có thì màn mở
 *    phóng máy vào con dấu rồi lóe sáng sang thiệp.
 * Toạ độ tính theo phần trăm ảnh: đo trên ảnh gốc.
 * Ảnh phải có giấy phép thương mại (tự tạo hoặc mua), không lấy ảnh trên mạng.
 * Ba ảnh gốc (thu-hong-sap-do, bo-cau-sap-vang, thu-gap-do) và video phong-bi-hong-dat do chủ dự án tạo bằng AI; các bộ còn lại là bản
 * đổi màu vải / sáp của các ảnh đó (đổi sắc độ theo vùng, giữ nguyên thân phong bì giấy kem),
 * nên dùng chung toạ độ phong bì và con dấu với ảnh gốc.
 */
export type PhotoOpeningSpec = {
  still: string;
  video?: string;
  /** Mép trên / dưới của phong bì (% chiều cao ảnh): chữ nằm phía trên và phía dưới */
  envelope: { top: number; bottom: number };
  /** Tâm con dấu (% ảnh) và đường kính (% chiều rộng ảnh): vùng chạm, ánh lấp lánh, điểm phóng tới */
  seal: { x: number; y: number; size: number };
  /** Màu nền (lấy từ ảnh) cho vùng ngoài khung ảnh khi màn hình không đúng tỉ lệ 9:16 */
  backdrop: string;
  /** Màu chữ nhấn ("&", đường kẻ): thường là màu nhũ của con dấu */
  accent: string;
  /** Lời nhắc chạm: phong bì (mặc định), lá thư hay cuộn thư */
  hint?: "letter" | "scroll" | "tap";
  /** Cảnh kín khung (rèm, mây, bóng bay…): phủ màu nền ở trên và dưới cho chữ dễ đọc; soft: phủ rất nhẹ */
  veil?: "soft" | "full";
  /** Phần dưới ảnh luôn sáng (kệ gỗ dưới quả cầu tuyết) dù nền trên tối: chữ dưới dùng mực sẫm */
  lightFoot?: true;
  /** Trên màn dài hơn 9:16: phóng lấp đầy và cắt hai bên thay vì nối nền mờ trên dưới (vật không rộng quá 82% khung) */
  cover?: true;
  /** Vật nằm dài xuống dưới (tua quạt): ngày cưới chuyển lên dưới tên, phía dưới chỉ còn tên khách và lời nhắc */
  dateOnTop?: true;
  /** Nền sáng (bàn kem, vải sáng): chữ màu mực sẫm có viền sáng thay cho chữ ngà có bóng tối */
  ink?: "dark";
  /** Màu mực của chữ trên nền sáng khi ink = "dark" (mặc định đỏ rượu sẫm) */
  text?: string;
  /**
   * In chữ lên phần giấy trống của phong bì (% ảnh): ô "Kính gửi" + tên khách và ô ngày cưới,
   * mỗi ô có tâm ngang x, mép trên y, rộng w. Có print thì phía dưới phong bì chỉ còn lời mời
   * và lời nhắc chạm (cuộn thư không có guest / date: mặt ngoài không in chữ). color: màu mực (mặc định màu nền backdrop), in kiểu nhân vào vân giấy.
   */
  print?: {
    color?: string;
    /** Mực trên phong bì khi giấy đậm màu (chữ sáng, không nhân màu); tấm thiệp bên trong vẫn dùng color */
    onEnvelope?: string;
    guest?: PrintCell;
    date?: PrintCell;
    /** Chữ viết sẵn trên vật vẫn còn khi phim chạy (bảng quay phim) */
    stay?: true;
    /**
     * Tấm thiệp trắng trong video (% khung hình ở khung cuối, mép trên y, cao h): in tên hai bạn +
     * ngày cưới lên đó, rồi giữ khung cuối thêm một chút cho khách kịp đọc. Chữ có sẵn trên giấy từ
     * lúc nắp hé, trượt theo thiệp và bị nắp / túi phong bì che như thật nhờ `track`.
     */
    card?: PrintCell & {
      h: number;
      track: CardTrack;
      /** Tờ thư khổ đứng: thêm dòng "Kính gửi" + tên khách, chữ to hơn */
      letter?: true;
      /** Thay chữ bằng ảnh cưới (tấm ảnh in, polaroid). develop: ảnh hiện dần như ảnh lấy ngay */
      photo?: true;
      develop?: true;
      /** Ô bầu dục (mặt dây chuyền): ảnh và chữ cắt theo hình bầu dục vừa khung */
      oval?: true;
    };
  };
  /**
   * Phim đóng (close.mp4, chính phim mở chạy ngược): có thì cuối thiệp có nút "Đóng thiệp", phong bì / món đồ
   * đóng lại rồi chạm mở lại được. Chỉ các bộ làm mới từ tháng 1/2027 có; bộ cũ giữ nguyên như trước.
   */
  close?: string;
};

/** Đường đi của tấm thiệp và phần giấy đang lộ ra, theo từng khung hình của video (mọi số là % khung hình) */
export type CardTrack = {
  /** Số hàng dữ liệu mỗi giây */
  fps: number;
  /** [tâm thiệp y, rộng, cao] từng khung; không có = thiệp nằm yên */
  card?: number[][];
  /** Các cột x của top / bottom; cột cuối là 50 thì nửa phải đối xứng nửa trái */
  cols: number[];
  /** Mép trên và mép dưới phần giấy lộ ra, từng khung (hết hàng thì giữ hàng cuối) */
  top: number[][];
  bottom: number[][];
  /** Vật che mở sang ngang (bìa sách, hai cánh): [mép trái, mép phải] phần giấy lộ ra, từng khung */
  x?: number[][];
  /** Lộ ra qua lỗ tròn giữa ảnh (ống kính): bán kính, % chiều rộng khung, từng khung */
  r?: number[];
  /** Từ khung này không còn gì che thiệp */
  out: number;
};

type PrintCell = { x: number; y: number; w: number };

const DIR = "/mo-thiep";

/** Phong bì kem dập nổi hoa văn, dấu sáp hoa hồng, nền giấy vân nhung (dấu cùng màu nền) */
const rose = (id: string, backdrop: string, accent = "#ead6b4"): PhotoOpeningSpec => ({
  still: `${DIR}/${id}/still.webp`,
  envelope: { top: 34, bottom: 68.5 },
  seal: { x: 50.2, y: 58.6, size: 13 },
  backdrop,
  accent,
});

/** Phong bì giấy màu trơn, dấu sáp vàng hình bồ câu, nền giấy cùng màu */
const dove = (id: string, backdrop: string, extra?: Partial<PhotoOpeningSpec>): PhotoOpeningSpec => ({
  still: `${DIR}/${id}/still.webp`,
  envelope: { top: 31, bottom: 70 },
  seal: { x: 50, y: 53.7, size: 23 },
  backdrop,
  accent: "#e6c78a",
  ...extra,
});

/** Lá thư giấy dó gấp, buộc ruy băng lụa, dấu sáp hoa hồng, cánh hồng khô trên vải lanh (chủ dự án tạo bằng AI) */
const letter = (id: string, backdrop: string, accent = "#ecd3a8"): PhotoOpeningSpec => ({
  still: `${DIR}/${id}/still.webp`,
  // bottom tính cả ba cánh hoa khô bên phải để chữ không đè lên
  envelope: { top: 28.7, bottom: 76 },
  seal: { x: 41.7, y: 48.5, size: 12.5 },
  backdrop,
  accent,
  hint: "letter",
});

/**
 * Phong bì giấy hồng đất, nắp lượn sóng, dấu sáp đỏ rượu trên bàn kem có vệt nắng chéo
 * (chủ dự án tạo bằng AI, video có thật cảnh dấu vỡ và hai nắp mở). Video gốc 16:9 được đưa về
 * khung 9:16 bằng scripts/make-photo-opening.py (nền nối dài theo vệt nắng ở trên và dưới).
 * Nền sáng nên chữ dùng mực sẫm (ink: "dark").
 */
const hongDat: PhotoOpeningSpec = {
  still: `${DIR}/phong-bi-hong-dat/still.webp`,
  video: `${DIR}/phong-bi-hong-dat/open.mp4`,
  envelope: { top: 36.7, bottom: 66.8 },
  // Đo trên still.webp: dấu sáp bầu dục ~200×160px quanh tâm (545, 995). size theo chiều cao dấu (vòng tròn nằm gọn trong dấu);
  // lệch hay to hơn dấu thì quầng sáng / vòng nhắc chạm thành một đĩa mờ đè lên giấy
  seal: { x: 50.5, y: 51.8, size: 14 },
  backdrop: "#cdbdb3",
  accent: "#7a1f2c",
  ink: "dark",
  // Nắp trên (giữa hai đường lượn, trên con dấu) và vòm nắp dưới (dưới con dấu)
  // Thẻ trắng trong video: đứng yên từ giây thứ 2 (đo trên từng khung hình 2-5s)
  print: {
    color: "#4a111c",
    guest: { x: 50, y: 38.3, w: 46 },
    date: { x: 50, y: 56.6, w: 32 },
    card: { x: 50.3, y: 39.8, w: 58, h: 22.9, track: ROSE_CLAY_TRACK },
  },
};

/**
 * Phong bì giấy đặt trên khăn lanh, nến dấu nổi hình (nhành lá, đôi nhẫn hoặc song hỷ), nắng xiên. Dựng 3D dò tia bằng
 * scripts/render-envelope.py rồi pha màu cho từng mẫu bằng scripts/tint-envelope.py (hình tự làm, không dùng ảnh người khác);
 * mọi bộ chung một chuyển động nên chung toạ độ. Dấu không vỡ: nắp mở ra mang theo con dấu, thiệp trượt ra rồi nằm yên
 * từ giây 3,9 (đường đi: envelope-track.ts, sinh bằng render-envelope.py --track). `cloth`: màu khăn, `ink`: mực trên thiệp (và trên khăn sáng), `dark`: khăn tối, `light`: giấy phong bì đậm.
 */
const paper = (id: string, cloth: string, ink: string, accent: string, o: { dark?: true; light?: true } = {}): PhotoOpeningSpec => ({
  still: `${DIR}/giay-${id}/still.webp`,
  video: `${DIR}/giay-${id}/open.mp4`,
  envelope: { top: 34.6, bottom: 65.4 },
  seal: { x: 50, y: 48.7, size: 13 },
  backdrop: cloth,
  accent,
  ...(o.dark ? {} : { ink: "dark" as const, text: ink }),
  print: {
    color: ink,
    ...(o.light && { onEnvelope: "#fbeed8" }),
    guest: { x: 50, y: 36.6, w: 46 },
    date: { x: 50, y: 55.8, w: 34 },
    card: { x: 50, y: 35.4, w: 62, h: 26.6, track: ENVELOPE_TRACK },
  },
});

/**
 * Cuộn thư giấy mỹ thuật buộc dải lụa, nến dấu; dải lụa mang con dấu trượt xuống rồi cuộn giấy lăn ra thành lá thư.
 * Dựng bằng scripts/render-scroll.py, pha màu bằng scripts/tint-envelope.py như các bộ giay-…
 */
const scroll = (id: string, cloth: string, ink: string, accent: string): PhotoOpeningSpec => ({
  still: `${DIR}/cuon-${id}/still.webp`,
  video: `${DIR}/cuon-${id}/open.mp4`,
  envelope: { top: 44.5, bottom: 62 },
  seal: { x: 50, y: 50, size: 13 },
  backdrop: cloth,
  accent,
  hint: "scroll",
  ink: "dark",
  text: ink,
  print: { color: ink, card: { x: 50, y: 31, w: 54, h: 32.5, track: SCROLL_TRACK, letter: true } },
});

/** Vật và khung cảnh dựng thật: [mép trên, mép dưới của vật], điểm chạm [x, y, cỡ], thêm */
const OBJECT_KINDS = {
  quat: [38, 87, [50, 52, 16], { dateOnTop: true }],
  hoa: [33, 68, [50, 50, 22], { cover: true }],
  gapba: [41, 60, [50, 52, 14], { cover: true }],
  tim: [29.5, 71, [50, 50, 16], { cover: true }],
  sach: [29, 74, [50, 50, 14], { cover: true }],
  gap: [30, 70, [50, 50, 14], { cover: true }],
  canh: [29.5, 70.5, [50, 50, 14], { cover: true }],
  rem: [32, 72, [50, 50, 14], { veil: "soft", cover: true }],
  phim: [27, 73, [50, 34, 14]],
  cua: [32, 76, [50, 53, 14], { veil: "soft", cover: true }],
  kinh: [28, 73, [50, 50, 16]],
  ve: [29, 83, [50, 60, 16], { cover: true, dateOnTop: true }],
  anh: [28.5, 71, [50, 50, 16], { cover: true }],
  pola: [28.5, 71, [50, 46, 16], { cover: true }],
  qua: [28, 72, [50, 50, 18], { cover: true }],
  trap: [28, 72, [50, 50, 16], { cover: true }],
  nhan: [35, 72, [50, 55, 16], { cover: true }],
  bong: [32, 72, [50, 50, 16], { veil: "full", cover: true }],
  dia: [36, 85.5, [50, 50, 16], { dateOnTop: true }],
  lua: [29, 71, [50, 50, 14], { cover: true }],
  tuyet: [26, 76, [50, 44, 22], { lightFoot: true, cover: true }],
  den: [32, 74, [50, 50, 18], { veil: "full", cover: true }],
  ly: [28, 76, [50, 40, 16], { veil: "soft", cover: true }],
  mat: [42.5, 73, [50, 57.8, 12], { cover: true }],
  may: [32, 72, [50, 52, 18], { veil: "full", cover: true }],
} satisfies Record<string, [number, number, [number, number, number], Partial<PhotoOpeningSpec>?]>;

type ObjectKind = keyof typeof OBJECT_KINDS;
/** Kiểu đồ vật có phim đóng (close.mp4 cạnh open.mp4): chỉ kiểu làm mới, không thêm kiểu cũ vào đây */
const CLOSABLE: readonly ObjectKind[] = ["mat"];
type ObjectId = keyof typeof OBJECT_COLORS;

/**
 * Các bộ {kiểu}-{màu}: render-fan / flower / cards / objects / scenes / clouds.py, bảng màu object_sets.py. Màu chữ, ô chữ và đường đi
 * của giấy đo trên phim thật bằng scripts/opening-objects.py (photo-objects.ts).
 */
function object(id: ObjectId): PhotoOpeningSpec {
  const kind = id.slice(0, id.indexOf("-")) as ObjectKind;
  const [top, bottom, [x, y, size], more] = OBJECT_KINDS[kind] as [number, number, [number, number, number], Partial<PhotoOpeningSpec>?];
  const [backdrop, ink, accent, tone] = OBJECT_COLORS[id];
  const card = (OBJECT_CARDS as Partial<Record<ObjectKind, PrintCell & { h: number }>>)[kind];
  const track = (OBJECT_TRACKS as Partial<Record<ObjectKind, CardTrack>>)[kind];
  return {
    still: `${DIR}/${id}/still.webp`,
    video: `${DIR}/${id}/open.mp4`,
    envelope: { top, bottom },
    seal: { x, y, size },
    backdrop,
    accent,
    hint: "tap",
    ...(tone === "light" && { ink: "dark" as const, text: ink }),
    ...more,
    ...(card && track && { print: { color: tone === "light" ? ink : "#33251f", card: { ...card, track, ...((kind === "anh" || kind === "kinh") && { photo: true }), ...(kind === "pola" && { photo: true, develop: true }), ...(kind === "mat" && { photo: true, oval: true }) } } }),
    // Bộ làm mới có phim đóng: mở ra rồi đóng lại được (scripts/make-close-videos.py)
    ...(CLOSABLE.includes(kind) && { close: `${DIR}/${id}/close.mp4` }),
    // Bảng quay phim: tên khách và ngày cưới viết phấn sẵn trên bảng
    ...(kind === "phim" && { print: { color: "#f3efe6", onEnvelope: "#f3efe6", stay: true, guest: { x: 50, y: 42.5, w: 62 }, date: { x: 50, y: 53, w: 62 } } }),
  } as PhotoOpeningSpec;
}

const objects = Object.fromEntries((Object.keys(OBJECT_COLORS) as ObjectId[]).map((id) => [id, object(id)])) as Record<ObjectId, PhotoOpeningSpec>;

export const PHOTO_OPENINGS = {
  "thu-hong-sap-do": rose("thu-hong-sap-do", "#4a1015", "#e8c9a0"),
  "thu-hong-navy": rose("thu-hong-navy", "#1a2338"),
  "thu-hong-luc-bao": rose("thu-hong-luc-bao", "#163024"),
  "thu-hong-tim": rose("thu-hong-tim", "#33243b"),
  "thu-hong-dat-nung": rose("thu-hong-dat-nung", "#5a2c18"),
  "thu-hong-than": rose("thu-hong-than", "#262422"),
  "thu-hong-nau": rose("thu-hong-nau", "#3b2a1e"),
  "bo-cau-sap-vang": dove("bo-cau-sap-vang", "#4a1a26", { accent: "#e2c07a" }),
  "bo-cau-navy": dove("bo-cau-navy", "#1a2034"),
  "bo-cau-xanh-rung": dove("bo-cau-xanh-rung", "#1c3326"),
  "bo-cau-den": dove("bo-cau-den", "#2a2826"),
  "bo-cau-hong": dove("bo-cau-hong", "#9c7a7e", { accent: "#f3dca6" }),
  "bo-cau-xanh-khoi": dove("bo-cau-xanh-khoi", "#5c6b7a"),
  "bo-cau-xanh-reu": dove("bo-cau-xanh-reu", "#66755a"),
  "thu-gap-do": letter("thu-gap-do", "#3e1416", "#e8c9a0"),
  "thu-gap-hong": letter("thu-gap-hong", "#6a4a4c"),
  "thu-gap-navy": letter("thu-gap-navy", "#1c2434"),
  "thu-gap-sage": letter("thu-gap-sage", "#4f5a44"),
  "thu-gap-dat-nung": letter("thu-gap-dat-nung", "#5a3626"),
  "thu-gap-be": letter("thu-gap-be", "#5e5246"),
  "thu-gap-mu-tat": letter("thu-gap-mu-tat", "#5e4f2e"),
  "thu-gap-tim": letter("thu-gap-tim", "#4a3e52"),
  "thu-gap-than": letter("thu-gap-than", "#36332f"),
  "phong-bi-hong-dat": hongDat,
  "cuon-mau-don-ngoc": scroll("mau-don-ngoc", "#ddd2c3", "#463a2f", "#5a4632"),
  "cuon-sen-trang": scroll("sen-trang", "#d5d6cb", "#26351f", "#2b3f2c"),
  "cuon-xuan-sang": scroll("xuan-sang", "#dfcbb0", "#5a2a12", "#7a1c14"),
  "cuon-tra-my": scroll("tra-my", "#dccdbd", "#3e2a22", "#5e1a26"),
  "cuon-chieu-thu": scroll("chieu-thu", "#d9c6a2", "#4f2a0d", "#5a2a0c"),
  "cuon-hoa-hue": scroll("hoa-hue", "#d9d8cf", "#24261f", "#3b4a2d"),
  "cuon-hoa-kho": scroll("hoa-kho", "#d2c2ac", "#45362a", "#5a4028"),
  "cuon-dong-lua": scroll("dong-lua", "#ddd2b6", "#3c3418", "#5a4410"),
  "cuon-vom-bac-ha": scroll("vom-bac-ha", "#d3d8d2", "#1f362c", "#1f5540"),
  "cuon-tap-chi-sen-hong": scroll("tap-chi-sen-hong", "#ddd1cf", "#46283a", "#7a2750"),
  "cuon-thu-in-hong-cam": scroll("thu-in-hong-cam", "#e2d2c6", "#47291f", "#85341d"),
  "cuon-kinh-tim-ca": scroll("kinh-tim-ca", "#cfc8cd", "#3a2a3f", "#552b5a"),
  "cuon-co-dien-champagne": scroll("co-dien-champagne", "#d8cbb6", "#3a3125", "#5f4826"),
  "cuon-no-xam-khoi": scroll("no-xam-khoi", "#cbc9c6", "#2a2a2a", "#33383f"),
  "giay-vuon-hoa": paper("vuon-hoa", "#cbc1b4", "#25331f", "#2e3d25"),
  "giay-toi-gian": paper("toi-gian", "#c9c5bf", "#1c1917", "#23211f"),
  "giay-thu-tay": paper("thu-tay", "#d9cbb8", "#3e3327", "#613423"),
  "giay-xanh-reu": paper("xanh-reu", "#5f7a63", "#1a2c20", "#e6c78a", { dark: true }),
  "giay-song-hy": paper("song-hy", "#dcc7ab", "#4b1a14", "#5c311d", { light: true }),
  "giay-bien-xanh": paper("bien-xanh", "#dad6cc", "#142e32", "#174c57"),
  "giay-hoa-hong": paper("hoa-hong", "#e0d2cc", "#4a262e", "#6f2f3e"),
  "giay-keo-ngot": paper("keo-ngot", "#e8dad4", "#4a3742", "#693c49"),
  "giay-buom-xuan": paper("buom-xuan", "#dcd4dc", "#3c304a", "#503a74"),
  "giay-seoul": paper("seoul", "#d0c6b9", "#352e27", "#45392c"),
  "giay-hong-dao": paper("hong-dao", "#e5d5c6", "#4a2c22", "#6e3726"),
  "giay-vuon-anh": paper("vuon-anh", "#cfc9b6", "#32362a", "#39402e"),
  "giay-duong-xi": paper("duong-xi", "#d3cebf", "#2a3225", "#2e4525"),
  "giay-be-sua": paper("be-sua", "#e0d6c8", "#2d251d", "#573f27"),
  "giay-rung-thong": paper("rung-thong", "#47604f", "#142019", "#e6c78a", { dark: true }),
  "giay-hong-mua-dong": paper("hong-mua-dong", "#cdd2d9", "#272e36", "#5a2c40", { light: true }),
  "giay-versailles": paper("versailles", "#d6c9b8", "#3e2e24", "#4e3928"),
  "giay-thanh-diep": paper("thanh-diep", "#d6d5ca", "#222a26", "#28493a", { light: true }),
  "giay-nau-moc": paper("nau-moc", "#d8cab7", "#322820", "#4f2f1c", { light: true }),
  "giay-lam-pastel": paper("lam-pastel", "#d8d9d9", "#202a34", "#2a4768"),
  "giay-song-hy-nhung": paper("song-hy-nhung", "#c9ada0", "#351415", "#45251b", { light: true }),
  "giay-ngoc-bich": paper("ngoc-bich", "#d2d3ca", "#1d2a28", "#14463f", { light: true }),
  "giay-tap-chi-xam": paper("tap-chi-xam", "#cfccc7", "#222326", "#333b48"),
  "giay-tem-thu-xanh": paper("tem-thu-xanh", "#c6cdd4", "#1d2632", "#1f406a"),
  "giay-ba-khung-ngoc": paper("ba-khung-ngoc", "#ddd1c4", "#322a26", "#513e2f"),
  "giay-ba-khung-do-ruou": paper("ba-khung-do-ruou", "#cdbdb0", "#341e20", "#691724"),
  "giay-thu-in-lam-ngoc": paper("thu-in-lam-ngoc", "#dcdacf", "#1e2e2c", "#1f4f4b"),
  "giay-mau-nuoc-champagne": paper("mau-nuoc-champagne", "#ddd1bd", "#322b22", "#544023"),
  "giay-chuyen-bay-xanh-dem": paper("chuyen-bay-xanh-dem", "#3d4a66", "#0e121e", "#e6c78a", { dark: true }),
  "giay-tem-lam-suong": paper("tem-lam-suong", "#d6d6da", "#212734", "#304177"),
  "giay-da-tiec-so-co-la": paper("da-tiec-so-co-la", "#6a5140", "#18110c", "#e6c78a", { dark: true }),
  "giay-so-tay-champagne": paper("so-tay-champagne", "#cbb999", "#322b22", "#3c3226"),
  "giay-neon-den-vang-kim": paper("neon-den-vang-kim", "#4a4642", "#0f0e0c", "#e6c78a", { dark: true }),
  "giay-thu-in-xam-khoi": paper("thu-in-xam-khoi", "#dcd9d4", "#262626", "#41474e"),
  "giay-bien-lam-ngoc": paper("bien-lam-ngoc", "#dccfb9", "#1e2e2c", "#1c4844"),
  "giay-thu-in-cam-dat": paper("thu-in-cam-dat", "#dccab8", "#36271e", "#62311a"),
  "giay-thuan-xam-khoi": paper("thuan-xam-khoi", "#c4c3c1", "#262626", "#34383d"),
  "giay-song-hy-hong-hy": paper("song-hy-hong-hy", "#ecd3cb", "#4b1c20", "#891729", { light: true }),
  "giay-thu-in-o-liu": paper("thu-in-o-liu", "#d9d3c0", "#2a2d21", "#3e481f"),
  "giay-bien-trang-la": paper("bien-trang-la", "#ccd0c4", "#242a21", "#2f4728"),
  ...objects,
} satisfies Record<string, PhotoOpeningSpec>;

export type PhotoOpeningId = keyof typeof PHOTO_OPENINGS;
