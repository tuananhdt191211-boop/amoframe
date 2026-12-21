import { FLOWERS, flowerUrl, type Flower } from "@/templates/flowers";

/**
 * Vật trang trí đặt lên slide thiết kế: ảnh chụp thật đã tách nền (WebP trong suốt), không vẽ bằng CSS.
 * - Hoa: dùng lại bộ hoa của thiệp (`public/hoa`, khóa `hoa/<tên>`).
 * - Vật khác: `public/slideshow/decor/<tên>.webp`, nguồn và giấy phép ở `public/slideshow/decor/CREDITS.md`.
 * Khóa được lưu trong slide đã lưu: không đổi tên, chỉ thêm.
 */
export const DECOR_GROUPS = [
  { key: "flower", vi: "Hoa", en: "Flowers" },
  { key: "leaf", vi: "Lá & cành", en: "Leaves" },
  { key: "ring", vi: "Nhẫn & quà", en: "Rings & gifts" },
  { key: "party", vi: "Tiệc & nến", en: "Party & candles" },
  { key: "nature", vi: "Bướm & lông vũ", en: "Butterflies & feathers" },
] as const;
export type DecorGroup = (typeof DECOR_GROUPS)[number]["key"];

type DecorInfo = { w: number; h: number; vi: string; en: string; group: DecorGroup };

/** Vật trang trí riêng của slideshow (ngoài bộ hoa) */
const OWN = {} as const satisfies Record<string, DecorInfo>;

const FLOWER_EN: Record<string, string> = {
  "Hải quỳ": "Anemone",
  "Bó hoa": "Bouquet",
  "Trà mi": "Camellia",
  "Sao nhái": "Cosmos",
  "Nghệ tây": "Crocus",
  "Hiên": "Daylily",
  "Dương xỉ": "Fern",
  "Đồng tiền": "Gerbera",
  "Dâm bụt": "Hibiscus",
  "Diên vĩ": "Iris",
  "Lá": "Leaf",
  "Hoa ly": "Lily",
  "Sen": "Lotus",
  "Thủy tiên": "Narcissus",
  "Lan": "Orchid",
  "Hoa đào": "Peach blossom",
  "Mẫu đơn": "Peony",
  "Anh túc": "Poppy",
  "Mao lương": "Ranunculus",
  "Hoa hồng": "Rose",
  "Hướng dương": "Sunflower",
  "Huệ": "Tuberose",
  "Tulip": "Tulip",
  "Súng": "Water lily",
};
/** Bộ hoa của thiệp có cả lá: xếp vào nhóm lá */
const LEAFY = new Set<string>(["fern", "leaf-dark", "anemone-leaf"]);

export const DECOR: Record<string, DecorInfo> = {
  ...Object.fromEntries(
    (Object.keys(FLOWERS) as Flower[]).map((k) => {
      const f = FLOWERS[k];
      return [`hoa/${k}`, { w: f.w, h: f.h, vi: f.label, en: FLOWER_EN[f.label] ?? f.label, group: LEAFY.has(k) ? "leaf" : "flower" }];
    }),
  ),
  ...OWN,
};
export type DecorId = string;
export const DECOR_KEYS = Object.keys(DECOR);

export const isDecor = (v: unknown): v is DecorId => typeof v === "string" && Object.hasOwn(DECOR, v);

/** Đường dẫn ảnh của vật trang trí */
export function decorUrl(id: DecorId): string {
  return id.startsWith("hoa/") ? flowerUrl(id.slice(4) as Flower) : `/slideshow/decor/${id}.webp`;
}

/** Chiều cao (% của slide 16:9) cho độ rộng `w` (% của slide), đúng tỉ lệ ảnh */
export function decorHeight(id: DecorId, w: number): number {
  const d = DECOR[id];
  return d ? ((w * d.h) / d.w) * (16 / 9) : w;
}
