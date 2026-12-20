import { ANIMALS, CROPS, type CropDef } from "../data/farm";
import { pondArtSvg } from "./pond-svg";

/**
 * Hình vẽ của nông trại (SVG tự vẽ, cùng nét "Warm Cozy" với quán: viền nâu #3f2e21, mảng sáng tối rõ).
 * Mỗi hình có viewBox 0 0 100 100, gốc cây / chân vật nuôi ở giữa đáy (y ≈ 90).
 * `farmArt(id)` trả data URL; ảnh tải lên ở Admin (id trong FARM_SPRITE_ASSETS) thay thế ở farmSprite.
 */

const O = "#3f2e21";
const svg = (body: string, vb = "0 0 100 100") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${body}</svg>`;

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + amt * (amt > 0 ? 255 - c : c))));
  const r = f(n >> 16);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Một chiếc lá hình giọt, gốc tại (x,y), nghiêng `rot` độ */
const leaf = (x: number, y: number, rot: number, len: number, c: string, w = 0.42) => {
  const h = len * w;
  return `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M0 0 C ${h} ${-len * 0.3} ${h * 0.8} ${-len * 0.8} 0 ${-len} C ${-h * 0.8} ${-len * 0.8} ${-h} ${-len * 0.3} 0 0Z" fill="${c}" stroke="${O}" stroke-width="1.6" stroke-linejoin="round"/><path d="M0 -2 L0 ${-len * 0.85}" stroke="${shade(c, -0.35)}" stroke-width="1.1" stroke-linecap="round"/></g>`;
};
const blade = (x: number, y: number, rot: number, len: number, c: string) =>
  `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M-2.2 0 Q -3 ${-len * 0.6} 0 ${-len} Q 3 ${-len * 0.6} 2.2 0Z" fill="${c}" stroke="${O}" stroke-width="1.4" stroke-linejoin="round"/></g>`;
const ball = (x: number, y: number, r: number, c: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${O}" stroke-width="1.6"/><ellipse cx="${x - r * 0.35}" cy="${y - r * 0.4}" rx="${r * 0.32}" ry="${r * 0.22}" fill="#fff" opacity=".55"/>`;
const mound = `<ellipse cx="50" cy="88" rx="22" ry="6" fill="#7c4a26" stroke="${O}" stroke-width="1.5"/><ellipse cx="50" cy="86.5" rx="17" ry="3.5" fill="#9a5f33"/>`;
const flowerDot = (x: number, y: number, c = "#fff", r = 3.2) =>
  `<g><circle cx="${x - r * 0.7}" cy="${y}" r="${r * 0.62}" fill="${c}" stroke="${O}" stroke-width=".9"/><circle cx="${x + r * 0.7}" cy="${y}" r="${r * 0.62}" fill="${c}" stroke="${O}" stroke-width=".9"/><circle cx="${x}" cy="${y - r * 0.7}" r="${r * 0.62}" fill="${c}" stroke="${O}" stroke-width=".9"/><circle cx="${x}" cy="${y + r * 0.7}" r="${r * 0.62}" fill="${c}" stroke="${O}" stroke-width=".9"/><circle cx="${x}" cy="${y}" r="${r * 0.5}" fill="#facc15"/></g>`;

export const SEED_SVG = svg(`${mound}<ellipse cx="44" cy="86" rx="2.2" ry="1.5" fill="#fde68a" stroke="${O}" stroke-width=".8"/><ellipse cx="52" cy="85" rx="2.2" ry="1.5" fill="#fde68a" stroke="${O}" stroke-width=".8"/><ellipse cx="57" cy="87" rx="2.2" ry="1.5" fill="#fde68a" stroke="${O}" stroke-width=".8"/>`);
export const SPROUT_SVG = svg(`${mound}<path d="M50 87 L50 72" stroke="${O}" stroke-width="4" stroke-linecap="round"/><path d="M50 87 L50 72" stroke="#65a30d" stroke-width="2.2" stroke-linecap="round"/>${leaf(50, 74, -55, 14, "#84cc16", 0.5)}${leaf(50, 74, 55, 14, "#a3e635", 0.5)}`);
export const DEAD_SVG = svg(`${mound}<path d="M50 87 C48 76 44 70 38 66 M50 86 C53 75 58 71 63 69 M50 86 L51 70" fill="none" stroke="${O}" stroke-width="4.2" stroke-linecap="round"/><path d="M50 87 C48 76 44 70 38 66 M50 86 C53 75 58 71 63 69 M50 86 L51 70" fill="none" stroke="#a16207" stroke-width="2.4" stroke-linecap="round"/>${leaf(39, 67, -120, 9, "#ca8a04")}${leaf(62, 70, 110, 8, "#b45309")}`);

/** Thân cây chung (bụi, cây đứng) */
function bushBody(c: CropDef, size: number) {
  const L = c.leaf;
  const s = size;
  return `${mound}<path d="M50 87 L50 ${86 - s * 0.6}" stroke="${O}" stroke-width="4" stroke-linecap="round"/><path d="M50 87 L50 ${86 - s * 0.6}" stroke="#78350f" stroke-width="2.2"/>
${leaf(50, 84 - s * 0.2, -70, s * 0.55, shade(L, 0.15))}${leaf(50, 84 - s * 0.2, 70, s * 0.55, L)}${leaf(50, 86 - s * 0.45, -35, s * 0.6, L)}${leaf(50, 86 - s * 0.45, 35, s * 0.6, shade(L, 0.2))}${leaf(50, 86 - s * 0.55, 0, s * 0.55, shade(L, 0.1))}`;
}

function cropBody(c: CropDef, stage: 2 | 3 | 4): string {
  const L = c.leaf;
  const F = c.fruit;
  const big = stage === 2 ? 0.75 : 1;
  switch (c.shape) {
    case "leafy": {
      const s = 26 * big + (stage === 4 ? 6 : 0);
      const leaves = [-70, -40, -12, 14, 42, 70].map((r, k) => leaf(50, 87, r, s * (k % 2 ? 0.92 : 1), k % 2 ? L : F, 0.5)).join("");
      const flowers = stage === 3 ? flowerDot(42, 87 - s * 0.95, "#fff", 2.6) + flowerDot(58, 87 - s * 0.9, "#fff", 2.6) : "";
      return mound + leaves + flowers;
    }
    case "round": {
      const s = 34 * big;
      let out = bushBody(c, s);
      if (stage === 3) out += flowerDot(40, 86 - s * 0.55, "#fef08a") + flowerDot(60, 86 - s * 0.62, "#fef08a") + flowerDot(50, 86 - s * 0.85, "#fef08a");
      if (stage === 4) {
        const r = c.id === "ot" ? 0 : 5.6;
        if (c.id === "ot") {
          for (const [x, y, rot] of [[40, 62, 20], [58, 58, -18], [47, 50, 8], [62, 70, -30], [37, 74, 30]] as const)
            out += `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M0 0 C 4 2 4 12 0 18 C -4 12 -4 2 0 0Z" fill="${F}" stroke="${O}" stroke-width="1.4"/><path d="M-1.5 4 Q -2 10 -.5 14" stroke="#fff" stroke-width="1.2" opacity=".5" fill="none"/><path d="M0 0 L0 -4" stroke="#166534" stroke-width="2.2" stroke-linecap="round"/></g>`;
        } else for (const [x, y] of [[39, 66], [60, 62], [50, 54], [56, 74], [43, 78]] as const) out += ball(x, y, r, F);
      }
      return out;
    }
    case "bush": {
      const s = 40 * big;
      const crown = `<ellipse cx="50" cy="${86 - s * 0.55}" rx="${s * 0.55}" ry="${s * 0.45}" fill="${L}" stroke="${O}" stroke-width="1.8"/><ellipse cx="44" cy="${86 - s * 0.68}" rx="${s * 0.3}" ry="${s * 0.22}" fill="${shade(L, 0.25)}"/>`;
      let out = `${mound}<path d="M50 87 L50 ${86 - s * 0.3}" stroke="${O}" stroke-width="5" stroke-linecap="round"/><path d="M50 87 L50 ${86 - s * 0.3}" stroke="#78350f" stroke-width="3"/>${crown}`;
      out += [-60, -20, 20, 60].map((r) => leaf(50, 86 - s * 0.55, r, s * 0.42, shade(L, 0.12), 0.5)).join("");
      if (stage === 3) for (const [x, y] of [[38, 0.5], [58, 0.42], [50, 0.75], [64, 0.65]] as const) out += flowerDot(x, 86 - s * y, "#fff", 2.6);
      if (stage === 4) {
        const r = c.id === "bo_trai" ? 6 : c.id === "dau_tay" ? 4.4 : 3.8;
        const pts = c.id === "bo_trai" ? [[40, 0.45], [60, 0.5], [50, 0.75]] : [[36, 0.45], [46, 0.6], [58, 0.42], [64, 0.65], [52, 0.82], [42, 0.3], [56, 0.25]];
        for (const [x, y] of pts) {
          const cy = 86 - s * y;
          out +=
            c.id === "dau_tay"
              ? `<path d="M${x} ${cy - r} C ${x + r * 1.3} ${cy - r} ${x + r} ${cy + r} ${x} ${cy + r * 1.4} C ${x - r} ${cy + r} ${x - r * 1.3} ${cy - r} ${x} ${cy - r}Z" fill="${F}" stroke="${O}" stroke-width="1.3"/><path d="M${x - 2} ${cy - r} l2 -2.5 l2 2.5" fill="#16a34a" stroke="${O}" stroke-width=".8"/>`
              : c.id === "bo_trai"
                ? `<ellipse cx="${x}" cy="${cy}" rx="${r * 0.8}" ry="${r}" fill="${F}" stroke="${O}" stroke-width="1.4"/><ellipse cx="${x - 1.5}" cy="${cy - 2}" rx="1.6" ry="2.4" fill="#fff" opacity=".4"/>`
                : ball(x, cy, r, F);
        }
      }
      return out;
    }
    case "root": {
      const s = 26 * big;
      let out = mound + [-40, -15, 10, 35].map((r, k) => leaf(50, 84, r, s * (k % 2 ? 1 : 0.85), k % 2 ? L : shade(L, 0.2), 0.36)).join("");
      if (stage === 3) out += flowerDot(50, 84 - s, "#fff", 2.6);
      if (stage === 4) out = `${mound}<ellipse cx="50" cy="84" rx="11" ry="8" fill="${F}" stroke="${O}" stroke-width="1.6"/><ellipse cx="46" cy="81" rx="3.5" ry="2.2" fill="#fff" opacity=".45"/>` + [-40, -15, 10, 35].map((r, k) => leaf(50, 78, r, s, k % 2 ? L : shade(L, 0.2), 0.36)).join("");
      return out;
    }
    case "grain": {
      const s = 40 * big;
      const ripe = stage === 4;
      const col = ripe ? shade(L, 0.25) : L;
      let out = mound + [-24, -12, -4, 6, 16, 26].map((r, k) => blade(44 + k * 2.4, 87, r, s * (k % 2 ? 0.9 : 1), k % 2 ? col : shade(col, 0.12))).join("");
      if (stage >= 3)
        for (const [x, r] of [[40, -18], [50, 4], [60, 22]] as const) {
          const ear = ripe ? F : "#bef264";
          out += `<g transform="translate(${x} ${87 - s * 0.95}) rotate(${r + (ripe ? 18 : 0)})">${[0, 1, 2, 3].map((k) => `<ellipse cx="${k % 2 ? 2 : -2}" cy="${-k * 4}" rx="2.4" ry="3.4" fill="${ear}" stroke="${O}" stroke-width=".9"/>`).join("")}</g>`;
        }
      return out;
    }
    case "tall": {
      const s = 50 * big;
      if (c.id === "sa_rieng") {
        let out = mound + [-14, -8, -2, 4, 10, 16].map((r, k) => blade(46 + k * 1.6, 87, r, s * (k % 2 ? 0.92 : 1), k % 2 ? L : F)).join("");
        if (stage === 4) out += `<ellipse cx="50" cy="85" rx="9" ry="3.6" fill="#fef9c3" stroke="${O}" stroke-width="1.2"/>`;
        return out;
      }
      let out = `${mound}<path d="M50 87 L50 ${87 - s}" stroke="${O}" stroke-width="5" stroke-linecap="round"/><path d="M50 87 L50 ${87 - s}" stroke="#65a30d" stroke-width="3"/>`;
      out += [[-60, 0.25], [60, 0.4], [-55, 0.55], [55, 0.7]].map(([r, y]) => leaf(50, 87 - s * y, r, s * 0.45, L, 0.3)).join("");
      if (stage === 3) out += `<path d="M50 ${87 - s} l-4 -6 M50 ${87 - s} l0 -8 M50 ${87 - s} l4 -6" stroke="#fde68a" stroke-width="2" stroke-linecap="round"/>`;
      if (stage === 4)
        for (const [x, y, r] of [[42, 0.48, -20], [58, 0.62, 20]] as const)
          out += `<g transform="translate(${x} ${87 - s * y}) rotate(${r})"><ellipse cx="0" cy="0" rx="4.4" ry="9" fill="${F}" stroke="${O}" stroke-width="1.4"/><path d="M-3 -2 h6 M-3 2 h6 M-2.5 -6 h5" stroke="#ca8a04" stroke-width=".9"/><path d="M0 9 C -6 6 -6 -2 -5 -6 M0 9 C 6 6 6 -2 5 -6" fill="none" stroke="${O}" stroke-width="1.2"/><path d="M0 9 C -5 6 -5 -2 -4.5 -5" fill="none" stroke="#84cc16" stroke-width="2"/></g>`;
      return out;
    }
    case "vine": {
      const s = 22 * big;
      let out = `${mound}<path d="M30 84 C 38 76 46 90 54 80 C 60 72 68 84 72 78" fill="none" stroke="${O}" stroke-width="3.6" stroke-linecap="round"/><path d="M30 84 C 38 76 46 90 54 80 C 60 72 68 84 72 78" fill="none" stroke="#65a30d" stroke-width="2"/>`;
      out += [[34, 82, -60], [46, 86, -10], [56, 79, 30], [68, 80, 70], [62, 78, -30]].map(([x, y, r]) => leaf(x, y, r, s * 0.7, L, 0.6)).join("");
      if (stage === 3) out += flowerDot(44, 76, "#fde047", 3) + flowerDot(64, 72, "#fde047", 3);
      if (stage === 4) {
        if (c.id === "dau_xanh") {
          for (const [x, y, r] of [[40, 74, -30], [55, 70, 10], [66, 72, 40]] as const)
            out += `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M0 0 C 3 4 3 12 0 16 C -3 12 -3 4 0 0Z" fill="${F}" stroke="${O}" stroke-width="1.2"/><circle cx="0" cy="5" r="1" fill="#3f6212"/><circle cx="0" cy="9" r="1" fill="#3f6212"/></g>`;
        } else {
          const stripes = c.id === "dua_hau" ? `<path d="M40 74 Q 50 66 60 74 M38 80 Q 50 72 62 80 M42 86 Q 50 80 58 86" fill="none" stroke="#14532d" stroke-width="2.2"/>` : `<path d="M50 66 L50 88 M41 69 Q 38 78 42 87 M59 69 Q 62 78 58 87" fill="none" stroke="#c2410c" stroke-width="1.6"/>`;
          out += `<ellipse cx="50" cy="78" rx="16" ry="11.5" fill="${F}" stroke="${O}" stroke-width="1.8"/>${stripes}<ellipse cx="43" cy="72" rx="4.5" ry="2.6" fill="#fff" opacity=".4"/>${c.id === "bi_ngo" ? `<path d="M50 67 l1 -6" stroke="#65a30d" stroke-width="3" stroke-linecap="round"/>` : ""}`;
        }
      }
      return out;
    }
    case "mushroom": {
      const caps = stage === 2 ? [[44, 82, 6], [57, 84, 5]] : stage === 3 ? [[42, 78, 8], [58, 80, 7], [50, 84, 5]] : [[40, 74, 11], [60, 76, 9.5], [50, 82, 7]];
      let out = `<ellipse cx="50" cy="88" rx="24" ry="6" fill="#57534e" stroke="${O}" stroke-width="1.5"/><path d="M28 87 Q 50 80 72 87" fill="#78716c"/>`;
      for (const [x, y, r] of caps) {
        out += `<rect x="${x - r * 0.3}" y="${y}" width="${r * 0.6}" height="${88 - y}" rx="${r * 0.2}" fill="#fafaf9" stroke="${O}" stroke-width="1.3"/>`;
        out += `<path d="M${x - r} ${y + 1} Q ${x - r} ${y - r * 0.9} ${x} ${y - r * 0.9} Q ${x + r} ${y - r * 0.9} ${x + r} ${y + 1}Z" fill="${stage === 4 ? "#a8a29e" : F}" stroke="${O}" stroke-width="1.5"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.35}" r="${r * 0.16}" fill="#fff" opacity=".7"/>`;
      }
      return out;
    }
    case "flower": {
      const s = 52 * big;
      let out = `${mound}<path d="M50 87 L50 ${87 - s}" stroke="${O}" stroke-width="5" stroke-linecap="round"/><path d="M50 87 L50 ${87 - s}" stroke="#65a30d" stroke-width="3"/>`;
      out += [[-60, 0.3], [60, 0.45], [-55, 0.6]].map(([r, y]) => leaf(50, 87 - s * y, r, s * 0.34, L, 0.55)).join("");
      const hy = 87 - s - 4;
      if (stage === 3) out += `<circle cx="50" cy="${hy}" r="6" fill="#bef264" stroke="${O}" stroke-width="1.4"/>`;
      if (stage === 4) {
        out += Array.from({ length: 12 }, (_, k) => `<ellipse cx="50" cy="${hy - 12}" rx="3.4" ry="7" fill="${F}" stroke="${O}" stroke-width="1" transform="rotate(${k * 30} 50 ${hy})"/>`).join("");
        out += `<circle cx="50" cy="${hy}" r="8" fill="#78350f" stroke="${O}" stroke-width="1.4"/><circle cx="48" cy="${hy - 2}" r="1" fill="#fde68a"/><circle cx="52" cy="${hy + 1}" r="1" fill="#fde68a"/><circle cx="50" cy="${hy + 3}" r="1" fill="#fde68a"/>`;
      }
      return out;
    }
  }
}

/** Biểu tượng nông sản (kho, cửa hàng) */
function cropItem(c: CropDef): string {
  const F = c.fruit;
  switch (c.shape) {
    case "round":
      return c.id === "ot"
        ? `<g transform="translate(50 30) rotate(20)"><path d="M0 0 C 14 6 14 40 0 62 C -14 40 -14 6 0 0Z" fill="${F}" stroke="${O}" stroke-width="3"/><path d="M-5 14 Q -7 32 -2 46" stroke="#fff" stroke-width="3" opacity=".5" fill="none"/><path d="M0 0 C 0 -8 6 -12 10 -12" stroke="#166534" stroke-width="5" fill="none" stroke-linecap="round"/></g>`
        : `${ball(50, 56, 28, F)}<path d="M38 30 L50 36 L62 30 L56 40 L44 40Z" fill="#16a34a" stroke="${O}" stroke-width="2"/>`;
    case "root":
      return `<ellipse cx="50" cy="60" rx="26" ry="22" fill="${F}" stroke="${O}" stroke-width="3"/><ellipse cx="41" cy="52" rx="7" ry="4.5" fill="#fff" opacity=".45"/>${leaf(50, 40, -25, 28, c.leaf, 0.36)}${leaf(50, 40, 20, 30, shade(c.leaf, 0.2), 0.36)}`;
    case "grain":
      return `<g>${[-22, -8, 6, 20].map((r) => `<g transform="translate(50 86) rotate(${r})"><path d="M0 0 L0 -56" stroke="${O}" stroke-width="3.4"/><path d="M0 0 L0 -56" stroke="#ca8a04" stroke-width="1.8"/>${[0, 1, 2, 3, 4].map((k) => `<ellipse cx="${k % 2 ? 4 : -4}" cy="${-30 - k * 6}" rx="4" ry="5.6" fill="${F}" stroke="${O}" stroke-width="1.4"/>`).join("")}</g>`).join("")}<rect x="40" y="70" width="20" height="7" rx="2" fill="#b45309" stroke="${O}" stroke-width="2"/></g>`;
    case "tall":
      return c.id === "sa_rieng"
        ? `${[-16, -6, 4, 14].map((r, k) => blade(44 + k * 4, 88, r, 70, k % 2 ? c.leaf : F)).join("")}<rect x="38" y="74" width="24" height="9" rx="3" fill="#fef9c3" stroke="${O}" stroke-width="2"/>`
        : `<g transform="translate(50 52) rotate(15)"><ellipse cx="0" cy="0" rx="13" ry="30" fill="${F}" stroke="${O}" stroke-width="3"/><path d="M-9 -12 h18 M-11 0 h22 M-9 12 h18" stroke="#ca8a04" stroke-width="1.6"/><path d="M0 30 C -18 20 -18 -4 -14 -18 M0 30 C 18 20 18 -4 14 -18" fill="none" stroke="${O}" stroke-width="3"/><path d="M0 30 C -16 20 -16 -4 -13 -16" fill="none" stroke="#84cc16" stroke-width="4"/></g>`;
    case "vine":
      return c.id === "dau_xanh"
        ? [[-25], [0], [25]].map(([r]) => `<g transform="translate(50 18) rotate(${r})"><path d="M0 0 C 9 12 9 44 0 64 C -9 44 -9 12 0 0Z" fill="${F}" stroke="${O}" stroke-width="2.6"/><circle cx="0" cy="22" r="2.6" fill="#3f6212"/><circle cx="0" cy="34" r="2.6" fill="#3f6212"/><circle cx="0" cy="46" r="2.6" fill="#3f6212"/></g>`).join("")
        : `<ellipse cx="50" cy="58" rx="38" ry="28" fill="${F}" stroke="${O}" stroke-width="3"/>${c.id === "dua_hau" ? `<path d="M24 46 Q 50 26 76 46 M18 60 Q 50 40 82 60 M26 74 Q 50 58 74 74" fill="none" stroke="#14532d" stroke-width="4"/>` : `<path d="M50 30 L50 86 M30 36 Q 22 58 30 80 M70 36 Q 78 58 70 80" fill="none" stroke="#c2410c" stroke-width="3"/><path d="M50 31 l3 -14" stroke="#65a30d" stroke-width="6" stroke-linecap="round"/>`}<ellipse cx="34" cy="44" rx="9" ry="5" fill="#fff" opacity=".35"/>`;
    case "bush":
      return c.id === "dau_tay"
        ? `<path d="M50 26 C 80 26 72 68 50 86 C 28 68 20 26 50 26Z" fill="${F}" stroke="${O}" stroke-width="3"/>${[[40, 44], [58, 42], [48, 58], [60, 62], [40, 66]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="1.6" ry="2.4" fill="#fde68a"/>`).join("")}<path d="M36 28 l14 -10 l14 10 l-14 4Z" fill="#16a34a" stroke="${O}" stroke-width="2"/>`
        : c.id === "bo_trai"
          ? `<ellipse cx="50" cy="56" rx="24" ry="32" fill="${F}" stroke="${O}" stroke-width="3"/><ellipse cx="54" cy="62" rx="12" ry="15" fill="#fef08a" stroke="${O}" stroke-width="2"/><circle cx="54" cy="64" r="7" fill="#92400e" stroke="${O}" stroke-width="2"/>`
          : c.id === "tra"
            ? `${leaf(50, 88, -30, 64, F, 0.45)}${leaf(50, 88, 25, 58, shade(F, 0.2), 0.45)}${leaf(50, 88, 0, 70, shade(F, 0.1), 0.45)}`
            : `${ball(36, 58, 16, F)}${ball(62, 56, 16, F)}${ball(50, 38, 16, F)}`;
    case "mushroom":
      return `<rect x="42" y="50" width="16" height="36" rx="5" fill="#fafaf9" stroke="${O}" stroke-width="3"/><path d="M14 54 Q 14 18 50 18 Q 86 18 86 54Z" fill="#a8a29e" stroke="${O}" stroke-width="3"/><circle cx="36" cy="34" r="4" fill="#fff" opacity=".7"/>`;
    case "flower":
      return `${Array.from({ length: 12 }, (_, k) => `<ellipse cx="50" cy="20" rx="7" ry="14" fill="${F}" stroke="${O}" stroke-width="2" transform="rotate(${k * 30} 50 50)"/>`).join("")}<circle cx="50" cy="50" r="17" fill="#78350f" stroke="${O}" stroke-width="3"/>`;
    case "leafy":
      return [-40, -14, 12, 38].map((r, k) => leaf(50, 90, r, 66, k % 2 ? c.leaf : F, 0.5)).join("");
  }
}

const PRODUCT_SVG: Record<string, string> = {
  trung: svg(`<ellipse cx="50" cy="56" rx="24" ry="30" fill="#fff7ed" stroke="${O}" stroke-width="3"/><ellipse cx="42" cy="44" rx="6" ry="9" fill="#fff" opacity=".8"/>`),
  trung_vit: svg(`<ellipse cx="50" cy="56" rx="24" ry="30" fill="#ccfbf1" stroke="${O}" stroke-width="3"/><ellipse cx="42" cy="44" rx="6" ry="9" fill="#fff" opacity=".7"/>`),
  sua: svg(`<path d="M38 12 h24 v10 l8 14 v52 a6 6 0 0 1 -6 6 h-28 a6 6 0 0 1 -6 -6 v-52 l8 -14Z" fill="#f8fafc" stroke="${O}" stroke-width="3"/><rect x="36" y="8" width="28" height="8" rx="2" fill="#0ea5e9" stroke="${O}" stroke-width="2.4"/><rect x="34" y="50" width="32" height="22" rx="3" fill="#bae6fd" stroke="${O}" stroke-width="2"/><path d="M40 60 q5 -6 10 0 q5 6 10 0" fill="none" stroke="#0369a1" stroke-width="2"/>`),
  len: svg(`<circle cx="50" cy="54" r="32" fill="#f5f5f4" stroke="${O}" stroke-width="3"/><path d="M24 44 Q 50 30 76 46 M20 58 Q 50 42 80 60 M26 72 Q 50 58 74 74" fill="none" stroke="#d6d3d1" stroke-width="3"/><path d="M74 76 q 10 8 16 2" fill="none" stroke="${O}" stroke-width="3" stroke-linecap="round"/>`),
  mat_ong: svg(`<rect x="24" y="32" width="52" height="56" rx="12" fill="#f59e0b" stroke="${O}" stroke-width="3"/><rect x="22" y="20" width="56" height="16" rx="4" fill="#b45309" stroke="${O}" stroke-width="3"/><path d="M28 36 q 8 12 0 20 M72 36 q -6 8 0 16" fill="#fbbf24" opacity=".8"/><rect x="34" y="52" width="32" height="20" rx="4" fill="#fef3c7" stroke="${O}" stroke-width="2"/><path d="M42 62 l4 -4 l4 4 l4 -4 l4 4" fill="none" stroke="#b45309" stroke-width="2"/>`),
};

/* ───────── Vật nuôi ───────── */

const ANIMAL_SVG: Record<string, string> = {
  ga: svg(`<ellipse cx="50" cy="90" rx="22" ry="5" fill="#000" opacity=".15"/><path d="M42 78 l-3 10 M56 78 l3 10" stroke="#f59e0b" stroke-width="3.4" stroke-linecap="round"/><path d="M26 58 C 22 40 34 30 46 38 C 50 24 70 22 74 38 C 80 54 70 80 50 80 C 34 80 28 70 26 58Z" fill="#fff" stroke="${O}" stroke-width="2.6"/><path d="M26 56 C 16 50 16 40 22 34 C 26 44 30 48 34 48" fill="#fef3c7" stroke="${O}" stroke-width="2.2"/><path d="M60 22 q 4 -10 8 -2 q 4 -8 7 2 q-6 4 -15 0Z" fill="#ef4444" stroke="${O}" stroke-width="2"/><path d="M76 36 l10 4 l-10 4Z" fill="#f59e0b" stroke="${O}" stroke-width="2" stroke-linejoin="round"/><path d="M72 46 q 2 8 -3 9 q -3 -6 3 -9Z" fill="#ef4444" stroke="${O}" stroke-width="1.6"/><circle cx="68" cy="36" r="2.8" fill="${O}"/><circle cx="69" cy="35" r=".9" fill="#fff"/><path d="M40 56 q 10 8 20 0" fill="none" stroke="#e7e5e4" stroke-width="3" stroke-linecap="round"/>`),
  vit: svg(`<ellipse cx="50" cy="90" rx="24" ry="5" fill="#000" opacity=".15"/><path d="M40 80 l-4 8 h8 M58 80 l4 8 h-8" fill="#f97316" stroke="#f97316" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><path d="M20 62 C 18 50 30 44 44 50 L58 46 C 56 30 62 20 72 22 C 82 24 82 38 76 46 C 86 56 80 80 54 80 C 34 80 22 74 20 62Z" fill="#fafaf9" stroke="${O}" stroke-width="2.6"/><path d="M78 30 l12 2 q 2 4 -2 6 l-12 0Z" fill="#fb923c" stroke="${O}" stroke-width="2" stroke-linejoin="round"/><circle cx="72" cy="30" r="2.8" fill="${O}"/><circle cx="73" cy="29" r=".9" fill="#fff"/><path d="M34 60 q 12 10 26 0" fill="none" stroke="#d6d3d1" stroke-width="3" stroke-linecap="round"/><path d="M20 62 l-8 -6 l6 10Z" fill="#fafaf9" stroke="${O}" stroke-width="2"/>`),
  bo: svg(`<ellipse cx="50" cy="91" rx="34" ry="5" fill="#000" opacity=".15"/><path d="M24 70 v18 M36 72 v17 M62 72 v17 M74 70 v18" stroke="${O}" stroke-width="7" stroke-linecap="round"/><path d="M24 70 v18 M36 72 v17 M62 72 v17 M74 70 v18" stroke="#fafaf9" stroke-width="4.4" stroke-linecap="round"/><rect x="14" y="40" width="68" height="38" rx="18" fill="#fafaf9" stroke="${O}" stroke-width="2.8"/><path d="M26 44 q 10 -4 14 6 q -2 12 -14 8 q -6 -6 0 -14Z M54 60 q 10 -6 16 4 q -4 10 -14 6Z" fill="#292524"/><ellipse cx="46" cy="76" rx="8" ry="4" fill="#fda4af" stroke="${O}" stroke-width="1.8"/><path d="M76 34 q -2 -10 6 -12 M90 34 q 2 -10 -6 -12" fill="none" stroke="#d6d3d1" stroke-width="4" stroke-linecap="round"/><ellipse cx="84" cy="44" rx="14" ry="14" fill="#fafaf9" stroke="${O}" stroke-width="2.6"/><ellipse cx="86" cy="52" rx="10" ry="7" fill="#fecdd3" stroke="${O}" stroke-width="2"/><circle cx="83" cy="52" r="1.4" fill="${O}"/><circle cx="89" cy="52" r="1.4" fill="${O}"/><circle cx="79" cy="40" r="2.4" fill="${O}"/><circle cx="90" cy="40" r="2.4" fill="${O}"/><path d="M70 36 q -8 -2 -10 4 q 6 4 10 0Z M98 36 q 6 -2 6 4 q -4 4 -8 0Z" fill="#fafaf9" stroke="${O}" stroke-width="2"/><path d="M14 52 q -10 4 -8 16" fill="none" stroke="${O}" stroke-width="2.4" stroke-linecap="round"/>`, "0 0 108 100"),
  cuu: svg(`<ellipse cx="50" cy="91" rx="30" ry="5" fill="#000" opacity=".15"/><path d="M30 72 v16 M42 74 v15 M60 74 v15 M70 72 v16" stroke="#44403c" stroke-width="5" stroke-linecap="round"/>${[[30, 52], [42, 44], [56, 44], [68, 52], [26, 64], [40, 68], [56, 68], [70, 64], [48, 56]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="#fafaf9" stroke="${O}" stroke-width="2.4"/>`).join("")}${[[30, 52], [42, 44], [56, 44], [68, 52], [40, 68], [56, 68], [48, 56]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11.5" fill="#fafaf9"/>`).join("")}<ellipse cx="80" cy="46" rx="11" ry="13" fill="#44403c" stroke="${O}" stroke-width="2.4"/><circle cx="77" cy="44" r="2.2" fill="#fff"/><circle cx="85" cy="44" r="2.2" fill="#fff"/><circle cx="77.5" cy="44.5" r="1.1" fill="${O}"/><circle cx="85.5" cy="44.5" r="1.1" fill="${O}"/><ellipse cx="70" cy="42" rx="6" ry="3" fill="#57534e" stroke="${O}" stroke-width="1.6"/><circle cx="80" cy="32" r="7" fill="#fafaf9" stroke="${O}" stroke-width="2"/>`),
  ong: svg(`<ellipse cx="50" cy="92" rx="26" ry="5" fill="#000" opacity=".15"/><rect x="44" y="72" width="12" height="20" fill="#92400e" stroke="${O}" stroke-width="2.4"/><path d="M28 30 h44 l6 12 h-56Z M22 42 h56 l4 12 h-64Z M18 54 h64 l-2 12 h-60Z M20 66 h60 l-6 10 h-48Z" fill="#fbbf24" stroke="${O}" stroke-width="2.4" stroke-linejoin="round"/><path d="M34 30 Q 50 16 66 30" fill="#f59e0b" stroke="${O}" stroke-width="2.4"/><ellipse cx="50" cy="62" rx="6" ry="5" fill="#451a03" stroke="${O}" stroke-width="2"/>${[[78, 26], [22, 36], [84, 58]].map(([x, y]) => `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="0" rx="5" ry="3.8" fill="#facc15" stroke="${O}" stroke-width="1.4"/><path d="M-1.5 -3.5 v7 M1.8 -3.5 v7" stroke="${O}" stroke-width="1.4"/><ellipse cx="-1" cy="-5" rx="3" ry="2" fill="#e0f2fe" stroke="${O}" stroke-width="1"/></g>`).join("")}`),
};

export const DOG_SVG = svg(`<ellipse cx="50" cy="91" rx="26" ry="5" fill="#000" opacity=".15"/><path d="M32 74 v14 M44 76 v13 M58 76 v13 M68 74 v14" stroke="${O}" stroke-width="7" stroke-linecap="round"/><path d="M32 74 v14 M44 76 v13 M58 76 v13 M68 74 v14" stroke="#d97706" stroke-width="4.4" stroke-linecap="round"/><ellipse cx="50" cy="66" rx="26" ry="15" fill="#d97706" stroke="${O}" stroke-width="2.6"/><ellipse cx="48" cy="70" rx="12" ry="7" fill="#fde68a"/><path d="M24 62 q -12 -8 -8 -20" fill="none" stroke="${O}" stroke-width="6" stroke-linecap="round"/><path d="M24 62 q -12 -8 -8 -20" fill="none" stroke="#d97706" stroke-width="3.4" stroke-linecap="round"/><circle cx="72" cy="44" r="16" fill="#d97706" stroke="${O}" stroke-width="2.6"/><path d="M58 34 q -8 6 -4 20 q 8 -4 8 -14Z M86 34 q 8 6 4 20 q -8 -4 -8 -14Z" fill="#92400e" stroke="${O}" stroke-width="2"/><ellipse cx="74" cy="52" rx="9" ry="6.5" fill="#fde68a" stroke="${O}" stroke-width="1.8"/><ellipse cx="74" cy="48.5" rx="3.4" ry="2.4" fill="${O}"/><circle cx="66" cy="42" r="2.6" fill="${O}"/><circle cx="80" cy="42" r="2.6" fill="${O}"/><circle cx="66.8" cy="41.2" r=".9" fill="#fff"/><circle cx="80.8" cy="41.2" r=".9" fill="#fff"/><path d="M60 58 h24" stroke="#e11d48" stroke-width="3.4" stroke-linecap="round"/><circle cx="72" cy="61" r="2.6" fill="#facc15" stroke="${O}" stroke-width="1"/>`);

/* ───────── Cảnh ───────── */

export const HOUSE_SVG = svg(
  `<ellipse cx="100" cy="182" rx="88" ry="12" fill="#000" opacity=".14"/>
<path d="M30 100 L100 136 L100 184 L30 148Z" fill="#fde8c8" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>
<path d="M100 136 L170 100 L170 148 L100 184Z" fill="#f5cf9f" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>
<path d="M18 104 L80 40 L112 56 L100 140Z" fill="#e8613c" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>
<path d="M80 40 L182 92 L172 104 L112 56Z" fill="#c2410c" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>
<path d="M100 140 L112 56 L182 92 L170 104Z" fill="#f97316" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>
<path d="M28 96 L80 46 M38 100 L86 52 M106 70 L174 104" stroke="#9a3412" stroke-width="2" opacity=".5"/>
<rect x="132" y="38" width="16" height="30" fill="#a8a29e" stroke="${O}" stroke-width="2.6"/><rect x="129" y="34" width="22" height="7" fill="#78716c" stroke="${O}" stroke-width="2.4"/>
<path d="M120 152 L120 124 L142 113 L142 141Z" fill="#92400e" stroke="${O}" stroke-width="2.6" stroke-linejoin="round"/><circle cx="137" cy="130" r="1.8" fill="#fde047"/>
<path d="M46 120 L46 104 L66 114 L66 130Z" fill="#bae6fd" stroke="${O}" stroke-width="2.6" stroke-linejoin="round"/><path d="M56 109 L56 125 M46 112 L66 122" stroke="${O}" stroke-width="1.8"/>
<path d="M150 128 L150 112 L162 106 L162 122Z" fill="#bae6fd" stroke="${O}" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M44 132 L68 144 L68 150 L44 138Z" fill="#16a34a" stroke="${O}" stroke-width="2"/>${[50, 56, 62].map((x) => `<circle cx="${x}" cy="${136 + (x - 44) / 2}" r="3" fill="#f472b6" stroke="${O}" stroke-width="1"/>`).join("")}`,
  "0 0 200 200",
);

export const BARN_SVG = svg(
  `<ellipse cx="80" cy="150" rx="70" ry="10" fill="#000" opacity=".14"/>
<path d="M20 80 L80 110 L80 152 L20 122Z" fill="#dc2626" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>
<path d="M80 110 L140 80 L140 122 L80 152Z" fill="#b91c1c" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>
<path d="M14 82 L56 44 L86 58 L80 112Z" fill="#78350f" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>
<path d="M80 112 L86 58 L146 86 L140 82Z" fill="#92400e" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>
<path d="M56 44 L146 86 L86 58Z" fill="#a16207" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>
<path d="M94 140 L94 112 L124 97 L124 125Z" fill="#fef3c7" stroke="${O}" stroke-width="2.6" stroke-linejoin="round"/><path d="M94 112 L124 125 M124 97 L94 140" stroke="#b91c1c" stroke-width="3"/>
<path d="M36 108 L36 96 L52 104 L52 116Z" fill="#fde68a" stroke="${O}" stroke-width="2.4" stroke-linejoin="round"/>`,
  "0 0 160 160",
);

export const DOGHOUSE_SVG = svg(
  `<ellipse cx="50" cy="90" rx="40" ry="6" fill="#000" opacity=".14"/><path d="M14 56 L50 74 L50 92 L14 74Z" fill="#d6a16a" stroke="${O}" stroke-width="2.6" stroke-linejoin="round"/><path d="M50 74 L86 56 L86 74 L50 92Z" fill="#b7814f" stroke="${O}" stroke-width="2.6" stroke-linejoin="round"/><path d="M8 58 L38 30 L56 40 L50 78Z" fill="#2563eb" stroke="${O}" stroke-width="2.6" stroke-linejoin="round"/><path d="M50 78 L56 40 L92 58 L86 62Z" fill="#1d4ed8" stroke="${O}" stroke-width="2.6" stroke-linejoin="round"/><path d="M38 30 L92 58 L56 40Z" fill="#3b82f6" stroke="${O}" stroke-width="2.4"/><path d="M58 84 L58 70 Q 66 62 74 66 L74 78Z" fill="#3f2e21"/>`,
);

export const WEED_SVG = svg(`${[-30, -12, 6, 24].map((r, k) => blade(44 + k * 4, 92, r, 30 + (k % 2) * 8, k % 2 ? "#65a30d" : "#4d7c0f")).join("")}<circle cx="40" cy="64" r="3.4" fill="#fde047" stroke="${O}" stroke-width="1"/>`);
export const BUG_SVG = svg(`<g transform="translate(50 60)"><path d="M-12 -2 l-8 -6 M-12 4 l-9 2 M-10 10 l-7 7 M12 -2 l8 -6 M12 4 l9 2 M10 10 l7 7" stroke="${O}" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="0" cy="4" rx="14" ry="16" fill="#65a30d" stroke="${O}" stroke-width="2.6"/><path d="M0 -12 V20" stroke="${O}" stroke-width="1.8"/><circle cx="-6" cy="4" r="2.4" fill="#365314"/><circle cx="6" cy="10" r="2.4" fill="#365314"/><circle cx="0" cy="-14" r="8" fill="#3f6212" stroke="${O}" stroke-width="2.4"/><circle cx="-3" cy="-15" r="2" fill="#fff"/><circle cx="3" cy="-15" r="2" fill="#fff"/><path d="M-4 -21 l-4 -7 M4 -21 l4 -7" stroke="${O}" stroke-width="2" stroke-linecap="round"/></g>`);
export const DROP_SVG = svg(`<path d="M50 14 C 64 36 74 50 74 64 a24 24 0 0 1 -48 0 C 26 50 36 36 50 14Z" fill="#38bdf8" stroke="${O}" stroke-width="3.4"/><ellipse cx="40" cy="58" rx="6" ry="10" fill="#fff" opacity=".6"/>`);

/* ───────── Truy cập ───────── */

const cache = new Map<string, string>();
const url = (s: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`;

/** SVG gốc theo id ảnh (cùng id với FARM_SPRITE_ASSETS); null nếu không có */
export function farmArtSvg(id: string): string | null {
  if (id.startsWith("pond_")) return pondArtSvg(id);
  if (id === "farm_seed") return SEED_SVG;
  if (id === "farm_sprout") return SPROUT_SVG;
  if (id === "farm_dead") return DEAD_SVG;
  if (id === "farm_weed") return WEED_SVG;
  if (id === "farm_bug") return BUG_SVG;
  if (id === "farm_drop") return DROP_SVG;
  if (id === "farm_dog") return DOG_SVG;
  if (id === "farm_house") return HOUSE_SVG;
  if (id === "farm_barn") return BARN_SVG;
  if (id === "farm_doghouse") return DOGHOUSE_SVG;
  let m = /^farm_animal_(.+)$/.exec(id);
  if (m) return ANIMAL_SVG[m[1]] ?? null;
  m = /^farm_item_(.+)$/.exec(id);
  if (m) {
    if (PRODUCT_SVG[m[1]]) return PRODUCT_SVG[m[1]];
    const c = CROPS[m[1]];
    return c ? svg(cropItem(c)) : null;
  }
  m = /^farm_crop_(.+?)(?:_s([23]))?$/.exec(id);
  if (m && CROPS[m[1]]) return svg(cropBody(CROPS[m[1]], (m[2] ? Number(m[2]) : 4) as 2 | 3 | 4));
  return null;
}

export function farmArt(id: string): string {
  let u = cache.get(id);
  if (!u) {
    const s = farmArtSvg(id);
    u = s ? url(s) : "";
    cache.set(id, u);
  }
  return u;
}

/** Id ảnh của cây theo giai đoạn */
export const cropSpriteId = (crop: string, stage: number) => (stage === 0 ? "farm_seed" : stage === 1 ? "farm_sprout" : stage === 4 ? `farm_crop_${crop}` : `farm_crop_${crop}_s${stage}`);

/** Id ảnh của một món trong kho (cá dùng ảnh con cá) */
export const itemSpriteId = (item: string) => (item.startsWith("f_") ? `pond_fish_${item.slice(2)}` : `farm_item_${item}`);

export const isKnownAnimal = (k: string) => !!ANIMALS[k];
