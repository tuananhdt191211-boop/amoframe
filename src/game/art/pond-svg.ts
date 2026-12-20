import { FISH, type FishDef } from "../data/pond";

/**
 * Hình vẽ ao cá (SVG tự vẽ, cùng nét với nông trại: viền nâu #3f2e21, mảng sáng tối rõ).
 * Cá nhìn ngang, đầu quay sang phải, viewBox 0 0 120 80, tâm thân ở (60, 40).
 * Ảnh tải lên ở Admin (POND_SPRITE_ASSETS) thay cho các hình này.
 */

const O = "#3f2e21";
const svg = (body: string, vb = "0 0 120 80") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${body}</svg>`;
const st = (w = 2.2) => `stroke="${O}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

const eye = (x: number, y: number, r = 4) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" ${st(1.4)}/><circle cx="${x + r * 0.25}" cy="${y}" r="${r * 0.55}" fill="${O}"/><circle cx="${x + r * 0.05}" cy="${y - r * 0.3}" r="${r * 0.2}" fill="#fff"/>`;

/** Hoa văn, cắt theo thân (clip theo `id`) */
function pattern(d: FishDef, id: string): string {
  const dark = `fill="${d.fin}" opacity=".55"`;
  switch (d.pattern) {
    case "stripes":
      return `<g clip-path="url(#${id})">${[34, 46, 58, 70].map((x) => `<rect x="${x}" y="0" width="5" height="80" ${dark} transform="skewX(-12)"/>`).join("")}</g>`;
    case "spots":
      return `<g clip-path="url(#${id})">${[
        [40, 30],
        [52, 26],
        [64, 32],
        [46, 40],
        [74, 28],
        [58, 38],
      ]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="${O}" opacity=".45"/>`)
        .join("")}</g>`;
    case "patches":
      return `<g clip-path="url(#${id})"><path d="M34 22 q12 -6 18 4 q-4 12 -16 8Z M60 34 q10 -8 20 0 q-2 10 -14 10Z M44 46 q8 -2 10 6 q-8 4 -12 -2Z" fill="${d.pattern === "patches" && d.color === "#fafaf9" ? "#ef4444" : d.fin}" opacity=".85"/></g>`;
    case "scales":
      return `<g clip-path="url(#${id})" fill="none" stroke="${d.fin}" stroke-width="1.1" opacity=".6">${[0, 1, 2]
        .map((r) => [0, 1, 2, 3, 4].map((c) => `<path d="M${36 + c * 9 + (r % 2) * 4.5} ${26 + r * 8} q4.5 5 9 0"/>`).join(""))
        .join("")}</g>`;
    default:
      return "";
  }
}

/** Cá thân thoi (rô phi, chép, koi, cá hồi, la hán) */
function bodyFish(d: FishDef, id: string, rx = 30, ry = 17, cx = 60): string {
  const body = `M${cx + rx} 40 C ${cx + rx} ${40 - ry * 1.1} ${cx - rx * 0.6} ${40 - ry * 1.15} ${cx - rx} 40 C ${cx - rx * 0.6} ${40 + ry * 1.15} ${cx + rx} ${40 + ry * 1.1} ${cx + rx} 40Z`;
  const tailX = cx - rx + 2;
  const hump = d.id === "la_han" ? `<circle cx="${cx + rx - 8}" cy="${40 - ry + 2}" r="8" fill="${d.color}" ${st()}/>` : "";
  return `<defs><clipPath id="${id}"><path d="${body}"/></clipPath></defs>
<path d="M${tailX} 40 L${tailX - 20} ${40 - ry - 2} Q${tailX - 14} 40 ${tailX - 20} ${40 + ry + 2}Z" fill="${d.fin}" ${st()}/>
<path d="M${cx - 12} ${40 - ry + 3} Q${cx - 2} ${40 - ry - 12} ${cx + 12} ${40 - ry + 1}Z" fill="${d.fin}" ${st()}/>
<path d="M${cx - 6} ${40 + ry - 3} Q${cx} ${40 + ry + 8} ${cx + 8} ${40 + ry - 2}Z" fill="${d.fin}" ${st()}/>
<path d="${body}" fill="${d.color}" ${st()}/>
<path d="M${cx - rx + 6} ${43} C ${cx - 6} ${40 + ry * 0.95} ${cx + rx * 0.6} ${40 + ry * 0.8} ${cx + rx - 2} 42 C ${cx + 4} ${46} ${cx - 10} ${47} ${cx - rx + 6} 43Z" fill="${d.belly}" opacity=".9"/>
${pattern(d, id)}${hump}
<path d="M${cx + rx - 16} ${40 - ry * 0.55} q-5 ${ry * 0.55} 0 ${ry * 1.1}" fill="none" stroke="${O}" stroke-width="1.4" opacity=".6"/>
<path d="M${cx + 2} 42 q7 -1 9 6 q-7 2 -9 -6Z" fill="${d.fin}" ${st(1.4)}/>
${eye(cx + rx - 9, 37)}
<path d="M${cx + rx - 2} 44 q-3 2 -6 1" fill="none" stroke="${O}" stroke-width="1.4"/>
<ellipse cx="${cx + 6}" cy="${40 - ry * 0.55}" rx="${rx * 0.4}" ry="2.4" fill="#fff" opacity=".35"/>`;
}

/** Thân dài (trê, lóc, trắm, tầm): kéo dài, trê có râu */
function bodyLong(d: FishDef, id: string): string {
  const whisk = d.id === "tre" ? `<path d="M96 44 q10 4 16 12 M95 46 q6 8 8 16 M96 41 q10 -2 18 2" fill="none" stroke="${O}" stroke-width="1.6"/>` : "";
  const snout = d.id === "tam" ? `<path d="M96 38 L112 42 L96 46Z" fill="${d.color}" ${st()}/>` : "";
  return `${snout}${bodyFish(d, id, 38, 12, 58)}${whisk}`;
}

/** Thân tròn dẹt (cá dĩa) */
function bodyFlat(d: FishDef, id: string): string {
  return `<defs><clipPath id="${id}"><circle cx="60" cy="40" r="24"/></clipPath></defs>
<path d="M38 40 L26 28 Q30 40 26 52Z" fill="${d.fin}" ${st()}/>
<path d="M38 26 Q60 2 82 24 L60 18Z M38 54 Q60 78 82 56 L60 62Z" fill="${d.fin}" ${st()}/>
<circle cx="60" cy="40" r="24" fill="${d.color}" ${st()}/>
${pattern(d, id)}
<ellipse cx="58" cy="48" rx="16" ry="8" fill="${d.belly}" opacity=".55"/>
${eye(74, 36)}<path d="M84 43 q-3 2 -5 0" fill="none" stroke="${O}" stroke-width="1.4"/>
<ellipse cx="56" cy="26" rx="9" ry="3" fill="#fff" opacity=".35"/>`;
}

/** Cá cảnh đuôi xoè (bảy màu, cá vàng, chép vàng may mắn) */
function bodyFancy(d: FishDef, id: string): string {
  return `<defs><clipPath id="${id}"><ellipse cx="66" cy="40" rx="22" ry="16"/></clipPath></defs>
<path d="M48 40 C 34 18 14 10 8 18 C 18 30 16 34 12 40 C 16 46 18 50 8 62 C 14 70 34 62 48 40Z" fill="${d.fin}" ${st()} opacity=".95"/>
<path d="M14 24 Q28 34 44 40 M12 56 Q28 46 44 40 M10 40 L44 40" fill="none" stroke="${O}" stroke-width="1" opacity=".35"/>
<path d="M56 26 Q66 8 78 25Z" fill="${d.fin}" ${st()}/>
<ellipse cx="66" cy="40" rx="22" ry="16" fill="${d.color}" ${st()}/>
<ellipse cx="66" cy="47" rx="15" ry="6.5" fill="${d.belly}" opacity=".85"/>
${pattern(d, id)}
<path d="M64 46 q6 2 6 9 q-7 -1 -6 -9Z" fill="${d.fin}" ${st(1.3)}/>
${eye(78, 36, 4.6)}<path d="M87 43 q-3 2 -5 0" fill="none" stroke="${O}" stroke-width="1.4"/>
<ellipse cx="64" cy="30" rx="8" ry="2.6" fill="#fff" opacity=".4"/>`;
}

/** Cá rồng: thân dài thẳng, miệng hếch, vây lưng và vây hậu môn dồn về đuôi */
function bodyArowana(d: FishDef, id: string): string {
  const body = "M104 36 C 98 26 40 26 22 38 C 40 52 98 52 104 42Z";
  return `<defs><clipPath id="${id}"><path d="${body}"/></clipPath></defs>
<path d="M24 38 L6 26 Q12 39 6 52Z" fill="${d.fin}" ${st()}/>
<path d="M30 33 Q34 18 52 30Z M30 45 Q34 62 54 48Z" fill="${d.fin}" ${st()}/>
<path d="${body}" fill="${d.color}" ${st()}/>
<path d="M30 42 C 50 49 88 49 102 41 C 88 44 50 45 30 42Z" fill="${d.belly}"/>
${pattern(d, id)}
<path d="M104 36 L112 30" stroke="${O}" stroke-width="2"/><path d="M103 37 q2 6 -2 10" fill="none" stroke="${O}" stroke-width="1.4"/>
${eye(94, 35, 3.6)}
<path d="M70 44 q6 1 7 8 q-7 -1 -7 -8Z" fill="${d.fin}" ${st(1.3)}/>
<ellipse cx="64" cy="32" rx="16" ry="2.4" fill="#fff" opacity=".35"/>`;
}

/** Lươn: thân uốn sóng */
function bodyEel(d: FishDef): string {
  const path = "M10 46 C 24 30 36 30 48 42 S 74 56 88 40 S 104 32 110 36";
  return `<path d="${path}" fill="none" stroke="${O}" stroke-width="15" stroke-linecap="round"/>
<path d="${path}" fill="none" stroke="${d.color}" stroke-width="11" stroke-linecap="round"/>
<path d="M12 48 C 24 34 36 34 48 46 S 74 60 88 44" fill="none" stroke="${d.belly}" stroke-width="3" stroke-linecap="round" opacity=".8"/>
<path d="M24 34 C 34 30 42 33 48 38" fill="none" stroke="#fff" stroke-width="1.6" opacity=".35"/>
${eye(104, 33, 3)}<path d="M112 37 q-3 2 -5 1" fill="none" stroke="${O}" stroke-width="1.3"/>`;
}

/** Tôm càng: thân cong nhiều đốt, càng dài */
function bodyShrimp(d: FishDef): string {
  const segs = [0, 1, 2, 3, 4]
    .map((k) => `<ellipse cx="${36 + k * 10}" cy="${44 - Math.sin(k * 0.7) * 6}" rx="8" ry="${9 - k * 0.3}" fill="${k % 2 ? d.color : d.belly}" ${st(1.8)}/>`)
    .join("");
  return `<path d="M30 48 L14 40 L16 54Z" fill="${d.fin}" ${st()}/>
<path d="M44 52 l-2 10 M52 52 l0 10 M60 50 l2 10" stroke="${O}" stroke-width="2" stroke-linecap="round"/>
${segs}
<path d="M76 40 C 86 30 96 32 100 38 C 96 46 86 48 76 46Z" fill="${d.color}" ${st()}/>
<path d="M86 34 C 96 22 108 20 114 24" fill="none" stroke="${O}" stroke-width="1.4"/><path d="M90 36 C 102 30 110 32 116 36" fill="none" stroke="${O}" stroke-width="1.4"/>
<path d="M82 46 C 92 54 102 56 110 52" fill="none" stroke="${O}" stroke-width="4.4" stroke-linecap="round"/><path d="M82 46 C 92 54 102 56 110 52" fill="none" stroke="${d.fin}" stroke-width="2.4" stroke-linecap="round"/>
<path d="M108 48 l6 2 -4 6Z" fill="${d.fin}" ${st(1.4)}/>
${eye(92, 35, 3)}`;
}

/** Cua: mai tròn, hai càng, chân hai bên */
function bodyCrab(d: FishDef): string {
  const legs = [-1, 1]
    .map((s) => [0, 1, 2].map((k) => `<path d="M${60 + s * 18} ${44 + k * 5} l${s * 16} ${4 + k * 4} l${s * 4} ${6}" fill="none" stroke="${O}" stroke-width="4" stroke-linecap="round"/><path d="M${60 + s * 18} ${44 + k * 5} l${s * 16} ${4 + k * 4} l${s * 4} ${6}" fill="none" stroke="${d.fin}" stroke-width="2.2" stroke-linecap="round"/>`).join(""))
    .join("");
  const claw = (s: number) =>
    `<path d="M${60 + s * 16} 34 Q${60 + s * 26} 22 ${60 + s * 30} 18" fill="none" stroke="${O}" stroke-width="5" stroke-linecap="round"/><path d="M${60 + s * 16} 34 Q${60 + s * 26} 22 ${60 + s * 30} 18" fill="none" stroke="${d.color}" stroke-width="3" stroke-linecap="round"/><path d="M${60 + s * 30} 18 q${s * 10} -8 ${s * 4} -14 q${-s * 2} 6 ${-s * 8} 6 q${s * 0} 6 ${s * 4} 8Z" fill="${d.color}" ${st(1.8)}/>`;
  return `${legs}${claw(-1)}${claw(1)}
<ellipse cx="60" cy="44" rx="24" ry="16" fill="${d.color}" ${st()}/>
<ellipse cx="60" cy="49" rx="16" ry="7" fill="${d.belly}" opacity=".55"/>
<path d="M44 38 q16 -8 32 0" fill="none" stroke="${O}" stroke-width="1.2" opacity=".5"/>
<path d="M54 30 v-8 M66 30 v-8" stroke="${O}" stroke-width="2"/>${eye(54, 21, 3)}${eye(66, 21, 3)}`;
}

export function fishSvgBody(d: FishDef): string {
  const id = `fc-${d.id}`;
  switch (d.body) {
    case "long":
      return bodyLong(d, id);
    case "flat":
      return bodyFlat(d, id);
    case "fancy":
      return bodyFancy(d, id);
    case "arowana":
      return bodyArowana(d, id);
    case "eel":
      return bodyEel(d);
    case "shrimp":
      return bodyShrimp(d);
    case "crab":
      return bodyCrab(d);
    default:
      return bodyFish(d, id);
  }
}

/* ───────── Cảnh ao ───────── */

const lily = (x: number, y: number, r: number, rot: number, flower = false) =>
  `<g transform="translate(${x} ${y}) scale(1 .62)"><g transform="rotate(${rot})"><path d="M0 0 L${r} ${-r * 0.3} A${r} ${r} 0 1 0 ${r} ${r * 0.3}Z" fill="#4d7c0f" ${st(4)}/><path d="M0 0 L${r * 0.8} ${-r * 0.24} A${r * 0.8} ${r * 0.8} 0 1 0 ${r * 0.8} ${r * 0.24}Z" fill="#65a30d"/><path d="M0 0 L${-r * 0.6} ${-r * 0.4} M0 0 L${-r * 0.7} ${r * 0.2} M0 0 L${-r * 0.1} ${r * 0.7}" stroke="#4d7c0f" stroke-width="3"/></g></g>${
    flower
      ? `<g transform="translate(${x + r * 0.15} ${y - r * 0.2})">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-${r * 0.3}" rx="${r * 0.16}" ry="${r * 0.32}" fill="#f9a8d4" ${st(2.4)} transform="rotate(${a})"/>`).join("")}<circle r="${r * 0.15}" fill="#facc15" ${st(2.4)}/></g>`
      : ""
  }`;
const reed = (x: number, y: number, h: number) =>
  `<path d="M${x} ${y} q-6 -${h * 0.5} 4 -${h}" fill="none" stroke="${O}" stroke-width="7" stroke-linecap="round"/><path d="M${x} ${y} q-6 -${h * 0.5} 4 -${h}" fill="none" stroke="#65a30d" stroke-width="4" stroke-linecap="round"/><rect x="${x - 3}" y="${y - h - 4}" width="13" height="30" rx="6.5" fill="#92400e" ${st(3)} transform="rotate(8 ${x} ${y - h})"/>`;
const stone = (x: number, y: number, rx: number, ry: number) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#a8a29e" ${st(3)}/><ellipse cx="${x - rx * 0.25}" cy="${y - ry * 0.35}" rx="${rx * 0.45}" ry="${ry * 0.3}" fill="#d6d3d1"/>`;

/** Nền ao, viewBox 0 0 1600 1000: bờ cỏ, mặt nước, đá, súng, sậy. Vùng bơi của cá ≈ (220–1380, 260–800). */
export const POND_BG_SVG = svg(
  `<defs><radialGradient id="pw" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#67e8f9"/><stop offset=".6" stop-color="#22d3ee"/><stop offset="1" stop-color="#0891b2"/></radialGradient>
<linearGradient id="pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a3e635"/><stop offset="1" stop-color="#84cc16"/></linearGradient></defs>
<rect width="1600" height="1000" fill="url(#pg)"/>
${[
  [120, 90],
  [380, 60],
  [1280, 80],
  [1500, 150],
  [90, 900],
  [1480, 920],
  [760, 960],
]
  .map(([x, y]) => `<path d="M${x} ${y} q6 -16 10 0 q6 -18 10 0 q6 -14 10 0" fill="none" stroke="#4d7c0f" stroke-width="4" stroke-linecap="round"/>`)
  .join("")}
<path d="M210 230 C 360 120 1240 110 1400 230 C 1540 340 1520 760 1380 830 C 1180 930 420 930 220 830 C 80 760 70 340 210 230Z" fill="#a16207" ${st(6)}/>
<path d="M226 244 C 370 142 1230 132 1386 244 C 1516 346 1500 750 1370 814 C 1172 908 428 908 232 814 C 100 750 92 346 226 244Z" fill="url(#pw)"/>
<path d="M300 300 C 460 220 1140 210 1300 300" fill="none" stroke="#ecfeff" stroke-width="6" stroke-linecap="round" opacity=".45"/>
${[
  [420, 420, 70],
  [1160, 380, 90],
  [780, 640, 110],
  [520, 720, 60],
  [1220, 700, 70],
]
  .map(([x, y, w]) => `<path d="M${x - w} ${y} q${w / 2} -12 ${w} 0 q${w / 2} 12 ${w} 0" fill="none" stroke="#ecfeff" stroke-width="4" stroke-linecap="round" opacity=".5"/>`)
  .join("")}
${lily(300, 340, 46, 20, true)}${lily(360, 400, 30, 140)}${lily(1310, 760, 50, -30, true)}${lily(1240, 800, 32, 200)}${lily(1340, 330, 34, 80)}
${stone(200, 520, 46, 30)}${stone(240, 560, 30, 20)}${stone(1420, 520, 50, 32)}${stone(820, 880, 60, 26)}${stone(880, 890, 30, 18)}
${reed(170, 300, 120)}${reed(200, 280, 150)}${reed(1430, 300, 130)}${reed(1450, 330, 100)}${reed(1390, 860, 120)}${reed(230, 870, 110)}`,
  "0 0 1600 1000",
);

export const ALGAE_SVG = svg(
  `<ellipse cx="50" cy="62" rx="34" ry="14" fill="#15803d" ${st(2.6)} opacity=".9"/>${[24, 38, 52, 66, 78]
    .map((x, k) => `<path d="M${x} 62 q${k % 2 ? 8 : -8} -14 0 -${26 + (k % 3) * 8} q${k % 2 ? -6 : 6} 14 4 ${26 + (k % 3) * 8}Z" fill="${k % 2 ? "#16a34a" : "#22c55e"}" ${st(1.8)}/>`)
    .join("")}<circle cx="38" cy="60" r="3" fill="#bbf7d0"/><circle cx="62" cy="64" r="2.4" fill="#bbf7d0"/>`,
  "0 0 100 100",
);
export const TRASH_SVG = svg(
  `<ellipse cx="50" cy="78" rx="34" ry="8" fill="#0e7490" opacity=".35"/><g transform="rotate(-24 40 56)"><rect x="24" y="40" width="34" height="22" rx="4" fill="#e2e8f0" ${st(2.4)}/><rect x="24" y="46" width="34" height="9" fill="#ef4444"/><ellipse cx="58" cy="51" rx="3.5" ry="11" fill="#cbd5e1" ${st(2)}/></g><path d="M62 34 L76 28 L84 40 L74 52 L60 48Z" fill="#fef3c7" ${st(2.2)}/><path d="M64 38 L78 34" stroke="${O}" stroke-width="1.2" opacity=".5"/>`,
  "0 0 100 100",
);
export const MURKY_SVG = svg(
  `<path d="M14 64 C 10 44 30 34 42 42 C 48 26 72 28 76 44 C 92 42 96 62 84 70 C 70 80 30 82 14 64Z" fill="#a16207" opacity=".75" ${st(2.4)}/><circle cx="36" cy="54" r="5" fill="#fde68a" opacity=".6" ${st(1.4)}/><circle cx="58" cy="48" r="3.6" fill="#fde68a" opacity=".6" ${st(1.2)}/><circle cx="70" cy="60" r="4.2" fill="#fde68a" opacity=".6" ${st(1.2)}/><circle cx="48" cy="64" r="2.6" fill="#fde68a" opacity=".6"/>`,
  "0 0 100 100",
);
export const FOOD_SVG = svg(
  `<path d="M26 34 h48 l-6 54 h-36Z" fill="#f59e0b" ${st(2.6)}/><path d="M24 28 h52 v10 h-52Z" fill="#b45309" ${st(2.6)}/><circle cx="50" cy="60" r="12" fill="#fef3c7" ${st(2)}/><path d="M42 60 q8 -8 16 0 q-8 8 -16 0Z M58 60 l5 -4 v8Z" fill="#0ea5e9" ${st(1.2)}/>${[
    [20, 18],
    [34, 12],
    [62, 14],
    [78, 20],
  ]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2" fill="#a16207" ${st(1.2)}/>`)
    .join("")}`,
  "0 0 100 100",
);
export const NET_SVG = svg(
  `<path d="M70 20 L44 52" stroke="${O}" stroke-width="7" stroke-linecap="round"/><path d="M70 20 L44 52" stroke="#a16207" stroke-width="4" stroke-linecap="round"/><ellipse cx="38" cy="58" rx="20" ry="12" fill="none" ${st(3.4)} transform="rotate(-40 38 58)"/><path d="M26 50 C 14 70 22 90 40 88 C 54 86 56 72 50 66" fill="#fef3c7" fill-opacity=".5" ${st(2.4)}/><path d="M24 62 L50 70 M22 74 L48 80 M32 52 L30 86 M42 56 L42 88" stroke="${O}" stroke-width="1.2" opacity=".6"/><circle cx="74" cy="16" r="4" fill="#facc15" ${st(1.4)}/>`,
  "0 0 100 100",
);

/* ───────── Lối vào chung ───────── */

/** SVG theo id ảnh `pond_*` (null nếu không biết) */
export function pondArtSvg(id: string): string | null {
  if (id === "pond_bg") return POND_BG_SVG;
  if (id === "pond_algae") return ALGAE_SVG;
  if (id === "pond_trash") return TRASH_SVG;
  if (id === "pond_murky") return MURKY_SVG;
  if (id === "pond_food") return FOOD_SVG;
  if (id === "pond_net") return NET_SVG;
  const m = /^pond_fish_(.+)$/.exec(id);
  if (m && FISH[m[1]]) return svg(fishSvgBody(FISH[m[1]]));
  return null;
}

export const fishSpriteId = (kind: string) => `pond_fish_${kind}`;
export const POND_EVENT_SPRITE = { algae: "pond_algae", trash: "pond_trash", murky: "pond_murky" } as const;
