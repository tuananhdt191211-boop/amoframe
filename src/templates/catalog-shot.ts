import { cormorant, fraunces, garamond, lora, notoDisplay, playfair, prata } from "./fonts";
import type { Shot } from "./HeroShot";
import type { Template } from "./index";
import type { SamplePhotoId } from "./sample-photo";
import type { ShotKind } from "./ShotOpening";

/**
 * Bộ "Ảnh cưới" (tháng 12/2026): ảnh của chính hai bạn làm chủ, chữ gọn, không hoa dán, không nhũ vàng.
 * 4 màn mở × 6 kiểu bìa = 24 mẫu, mỗi cặp (màn mở, kiểu bìa) dùng đúng một lần nên không mẫu nào trùng mẫu nào.
 * `id` đã phát hành thì không đổi.
 */
type Row = {
  id: string;
  name: string;
  d: string;
  free?: true;
  o: ShotKind;
  s: Shot;
  /** Ảnh minh họa của mẫu */
  p: SamplePhotoId;
  /** bg, surface, text, muted, accent, deep, panel */
  c: [string, string, string, string, string, string, string];
  f: [{ className: string }, { className: string }];
  b: NonNullable<Template["body"]>;
  e?: Template["effect"];
  r?: Template["reveal"];
};

const ROWS: Row[] = [
  // ───────── Lấy nét ─────────
  { id: "net-do-son", name: "Nét đỏ son", d: "Ảnh hai bạn nhoè như ngoài ống kính, chạm vào thì nét dần, kín màn hình", free: true, o: "laynet", s: "full", p: "red", b: "editorial",
    c: ["#faf6f1", "#ffffff", "#2f1a1a", "#7a5f5b", "#9c2430", "#420a12", "#7c1c27"], f: [cormorant, cormorant] },
  { id: "net-suong", name: "Nét sương", d: "Mờ như sớm sương rồi rõ dần, ảnh đặt trong lề giấy trắng xanh", o: "laynet", s: "matted", p: "aodai", b: "seoul", r: "blur",
    c: ["#eef1f3", "#fafbfc", "#232c35", "#5c6975", "#46627c", "#18232e", "#3c5266"], f: [notoDisplay, notoDisplay] },
  { id: "net-la-non", name: "Nét lá non", d: "Sắc xanh lá dịu, hai tấm ảnh đặt lệch nhau", o: "laynet", s: "offset", p: "bouquet", b: "editorial", e: "leaves",
    c: ["#f1f3ea", "#fbfcf7", "#26301f", "#5f6b55", "#566f3c", "#1d2816", "#4b5f38"], f: [cormorant, garamond] },
  { id: "net-tra", name: "Nét trà", d: "Sắc trà ấm, nửa trên là ảnh, nửa dưới là lời mời", o: "laynet", s: "half", p: "letter", b: "suite",
    c: ["#f3ece2", "#fcf8f2", "#33281e", "#75644f", "#8a5f35", "#2a1d12", "#6d4c2e"], f: [garamond, garamond] },
  { id: "net-cham", name: "Nét chàm", d: "Dải màu chàm dọc mang tên hai bạn, đứng cạnh tấm ảnh lớn", o: "laynet", s: "strip", p: "aodai", b: "editorial", r: "slide",
    c: ["#f2f3f6", "#ffffff", "#1b2438", "#596279", "#2c4478", "#0f1830", "#22355f"], f: [playfair, playfair] },
  { id: "net-hong-dat", name: "Nét hồng đất", d: "Tên hai bạn thật to trên nền hồng đất, ảnh tràn xuống đáy", o: "laynet", s: "headline", p: "red", b: "seoul",
    c: ["#f3e0d6", "#fdf4ee", "#3f1f18", "#7d574b", "#a04430", "#43150c", "#8a3a29"], f: [notoDisplay, cormorant] },

  // ───────── Nắng qua cửa sổ ─────────
  { id: "nang-som", name: "Nắng sớm", d: "Nắng xiên qua khung cửa, bóng lá đung đưa trên tấm thiệp giấy", free: true, o: "nang", s: "matted", p: "letter", b: "suite",
    c: ["#f7f3ec", "#fffdf9", "#35302a", "#726858", "#8b6a3f", "#2c241a", "#6f5738"], f: [cormorant, cormorant] },
  { id: "nang-mat-ong", name: "Nắng mật ong", d: "Nắng vàng mật, chạm vào thì tiến sát tới tấm ảnh kín màn hình", o: "nang", s: "full", p: "bouquet", b: "story", e: "dandelion",
    c: ["#f8edd6", "#fffaf0", "#3b2c14", "#7a6440", "#94651a", "#33230a", "#7d5a20"], f: [garamond, garamond] },
  { id: "nang-dau-ha", name: "Nắng đầu hạ", d: "Nắng đầu hạ trên nền kem, ảnh áo dài đỏ và hoa cưới đặt lệch", o: "nang", s: "offset", p: "red", b: "vn",
    c: ["#fbf5ea", "#fffdf8", "#3a201b", "#7b6054", "#a8362c", "#3c110d", "#8c2c24"], f: [playfair, cormorant] },
  { id: "nang-hien-nha", name: "Nắng hiên nhà", d: "Nắng hiên nhà yên ả, nền xám ấm, áo dài trắng", o: "nang", s: "half", p: "aodai", b: "editorial",
    c: ["#ece9e4", "#f9f7f4", "#2c2a27", "#67625b", "#6b5c48", "#211e1a", "#57503f"], f: [prata, garamond] },
  { id: "nang-o-liu", name: "Nắng ô liu", d: "Nắng trưa và sắc ô liu, tên chạy dọc bên ảnh hoa cưới", o: "nang", s: "strip", p: "bouquet", b: "seoul", e: "leaves",
    c: ["#f4f2e7", "#fdfcf6", "#2f301f", "#68694f", "#6a6b2f", "#25260f", "#55572e"], f: [cormorant, cormorant] },
  { id: "nang-cuoi-chieu", name: "Nắng cuối chiều", d: "Nắng cam cuối chiều, tên thật to phía trên, ảnh tràn phía dưới", o: "nang", s: "headline", p: "letter", b: "story", r: "zoom",
    c: ["#f6e3d0", "#fff6ec", "#402515", "#7f5d46", "#a2501f", "#3f1c08", "#8a4a22"], f: [fraunces, lora] },

  // ───────── Khe ảnh ─────────
  { id: "khe-trang", name: "Khe trắng", d: "Một khe ảnh hẹp giữa trang giấy trắng, chạm vào là mở rộng ra", free: true, o: "khe", s: "offset", p: "aodai", b: "seoul",
    c: ["#f7f6f3", "#ffffff", "#2b2a28", "#6a6762", "#6f6253", "#201f1d", "#4e4840"], f: [cormorant, cormorant] },
  { id: "khe-dem", name: "Khe đêm", d: "Nền than đen, khe ảnh sáng lên giữa màn hình", o: "khe", s: "full", p: "red", b: "editorial", r: "blur",
    c: ["#1b1a1c", "#262427", "#f3eee8", "#b3aaa3", "#d9a79a", "#0d0c0e", "#3a2c2d"], f: [notoDisplay, notoDisplay] },
  { id: "khe-son", name: "Khe son", d: "Khe ảnh trên nền đỏ son phẳng, ảnh cưới trong lề giấy", o: "khe", s: "matted", p: "aodai", b: "vn",
    c: ["#8e1f22", "#9c2a2b", "#fff3e8", "#f0cdbd", "#f3d3b0", "#4c0c0f", "#6d1417"], f: [cormorant, cormorant] },
  { id: "khe-vuon", name: "Khe vườn", d: "Khe ảnh hé khu vườn, nền xanh rêu nhạt, chữ mảnh", o: "khe", s: "half", p: "bouquet", b: "story", e: "petals",
    c: ["#e4eae0", "#f7faf5", "#21302a", "#566860", "#3f6b56", "#14241d", "#345647"], f: [garamond, garamond] },
  { id: "khe-ruou", name: "Khe rượu", d: "Dải màu rượu vang mang tên hai bạn bên tấm ảnh áo dài đỏ", o: "khe", s: "strip", p: "red", b: "suite",
    c: ["#f6eeec", "#fffaf9", "#33171c", "#785c61", "#86273c", "#300a14", "#651b2d"], f: [playfair, playfair] },
  { id: "khe-bac-ha", name: "Khe bạc hà", d: "Nền bạc hà mát, tên to mảnh, hoa cưới tràn đáy", o: "khe", s: "headline", p: "bouquet", b: "editorial",
    c: ["#dfebe8", "#f6fbfa", "#1c2f2e", "#526a68", "#2f6a67", "#102524", "#2a5654"], f: [prata, cormorant] },

  // ───────── Lụa mỏng ─────────
  { id: "voan-trang", name: "Voan trắng", d: "Lớp lụa mỏng rủ trước ảnh cưới, chạm vào là vén sang bên", free: true, o: "voan", s: "half", p: "bouquet", b: "editorial",
    c: ["#f4f0ea", "#fffdfa", "#33302c", "#6f675d", "#836b4e", "#26211b", "#665540"], f: [cormorant, cormorant] },
  { id: "voan-ngoc-trai", name: "Voan ngọc trai", d: "Lụa ánh ngọc trai, ảnh cưới kín màn hình", o: "voan", s: "full", p: "aodai", b: "seoul", e: "feathers",
    c: ["#f1eff2", "#fdfcfe", "#2d2833", "#6a6373", "#6d5a86", "#211a2b", "#54466a"], f: [garamond, garamond] },
  { id: "voan-phan", name: "Voan phấn", d: "Lụa hồng phấn thật nhạt, ảnh trong lề giấy, chữ mảnh", o: "voan", s: "matted", p: "bouquet", b: "suite", e: "petals",
    c: ["#f8ebe9", "#fffafa", "#3c2628", "#7c5f61", "#a04e59", "#381a1e", "#87444d"], f: [notoDisplay, cormorant] },
  { id: "voan-dao", name: "Voan đào", d: "Lụa màu đào, hai tấm ảnh lệch nhau, thân thiệp kể chuyện", o: "voan", s: "offset", p: "letter", b: "story",
    c: ["#fbeadd", "#fffaf5", "#40281c", "#80604f", "#a8532f", "#3c1c0d", "#8c4a2d"], f: [fraunces, garamond] },
  { id: "voan-reu", name: "Voan rêu", d: "Lụa trắng trên sắc rêu, tên chạy dọc bên ảnh trao thư tay", o: "voan", s: "strip", p: "letter", b: "vn", r: "slide",
    c: ["#eff0e9", "#fbfbf7", "#262b22", "#606757", "#55643f", "#1a2014", "#424f33"], f: [cormorant, cormorant] },
  { id: "voan-dem", name: "Voan đêm", d: "Lụa xanh đêm, tên to ngà, ảnh cưới sáng ở đáy trang", o: "voan", s: "headline", p: "aodai", b: "editorial", e: "stars", r: "blur",
    c: ["#17202e", "#212c3d", "#f2ede4", "#aab3c1", "#d8bd94", "#0b111b", "#2c3c55"], f: [notoDisplay, garamond] },
];

export const CATALOG_SHOT: Template[] = ROWS.map((r) => {
  const [bg, surface, text, muted, accent, deep, panel] = r.c;
  return {
    id: r.id,
    name: r.name,
    description: r.d,
    premium: !r.free,
    layout: "anhcuoi",
    opening: r.o,
    shot: r.s,
    sample: r.p,
    body: r.b,
    reveal: r.r ?? "up",
    textFx: "rise",
    effect: r.e ?? "none",
    colors: { bg, surface, text, muted, accent, deep, panel },
    nameFont: r.f[0].className,
    headingFont: r.f[1].className,
    ornament: "line",
  };
});
