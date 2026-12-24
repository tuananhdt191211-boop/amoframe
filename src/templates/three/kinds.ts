/** Các màn mở đầu dựng 3D (WebGL). File này không nhập three để Opening3D dùng được mà không tải Three.js. */
export const KINDS_3D = [
  "envelope",
  "heart",
  "gift",
  "curtain",
  "ringbox",
  "vinyl",
  "snowglobe",
  "lanterns",
  "silk",
  "champagne",
  "balloons",
  "lacquer",
  "photos",
  "foldcard",
  "doors",
  "iris",
  "emboss",
  "theu",
  "kham",
  "moc",
  "palace",
] as const;

export type Kind3D = (typeof KINDS_3D)[number];

/** Cảnh chỉ thiệp thư tay dùng (src/cards/intro.ts), không nằm trong danh sách màn mở của thiệp cưới */
export type LetterScene = "cake" | "bouquet" | "flight";
export type SceneKind = Kind3D | LetterScene;

export const is3D = (k: string): k is Kind3D => (KINDS_3D as readonly string[]).includes(k);
