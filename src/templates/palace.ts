import { hash } from "./motif";

/**
 * Bộ "Cung điện châu Âu": vòng hoa thật quanh khung vàng, xếp theo tên hai bạn và ngày cưới.
 * Thuần tính toán (không DOM): cửa cung 3D (three/palace.ts) và bìa thiệp (HeroPalace.tsx) cùng dùng một cách xếp.
 */

export type PalaceColors = {
  /** màu sơn tường và cánh cửa, #rrggbb */
  wall: string;
  /** màu lá vàng dát trên phào chỉ, #rrggbb */
  gold: string;
};

export const PALACE_DEFAULT: PalaceColors = { wall: "#efe7da", gold: "#e3bd72" };

/** Hoa dùng khi mẫu không khai báo hoa riêng: chỉ những bông nhìn thẳng, tròn, không cuống */
export const PALACE_FLOWERS = ["rose-white", "rose-peach", "peony-blush", "rose-cream", "ranunculus-pink"] as const;

/** x, y: vị trí trên hình bầu dục đơn vị (y hướng lên, 1 = đúng viền); size: so với bề ngang khung */
export type Bloom = { x: number; y: number; size: number; rot: number; f: number; z: number };

const round = (n: number) => Math.round(n * 1000) / 1000;

export type PalaceSeed = { groom: string; bride: string; date: string; salt?: string };

/** Hoa dồn dày ở chân khung rồi thưa dần lên hai bên, thêm một nhành nhỏ ở vai đối diện */
export function garland(seed: PalaceSeed, kinds: number): Bloom[] {
  let s = hash([seed.groom, seed.bride, seed.date, seed.salt ?? ""].join("|"));
  const R = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const lean = R() > 0.5 ? 1 : -1;
  const out: Bloom[] = [];
  let f = Math.floor(R() * kinds);
  const put = (deg: number, k: number, size: number, z: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    out.push({ x: round(Math.cos(a) * k), y: round(Math.sin(a) * k), size: round(size), rot: round((R() - 0.5) * 1.1), f: f++ % kinds, z });
  };
  // Hai nhánh mọc lên từ chân; nhánh nghiêng về `lean` dài hơn
  for (const side of [-1, 1]) {
    const n = side === lean ? 7 : 5;
    for (let i = n; i >= 1; i--) {
      const t = i / n;
      put(side * (15 + t * (side === lean ? 84 : 62) + (R() - 0.5) * 5), 1.03 + (i % 2 ? 0.05 : -0.045) + (R() - 0.5) * 0.03, 0.31 - t * 0.165 + R() * 0.025, 2 - t);
    }
  }
  put(-10 + R() * 4, 1.06, 0.39, 2.3);
  put(12 - R() * 4, 1.03, 0.34, 2.6);
  // Nhành nhỏ ở vai đối diện
  for (const [d, k, size, z] of [[-17, 1.05, 0.13, 0.6], [15, 1.04, 0.14, 0.8], [0, 1.03, 0.22, 1]] as const) put(180 + lean * 40 + d, k, size + R() * 0.02, z);
  return out;
}
