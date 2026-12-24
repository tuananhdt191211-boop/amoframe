// Vẽ lại ảnh mẫu của photobook (public/photobook/*-lg.webp, *-sm.webp): cảnh hẹn hò tự vẽ, không dùng ảnh cưới.
//   node scripts/gen-photobook-samples.mjs
// Hoa lấy từ public/hoa (nguồn ở CREDITS.md trong đó). Đổi hình thì đổi luôn tên file: public/photobook được cache 30 ngày.
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const require = createRequire(import.meta.url);
const { chromium } = require(path.join(execSync("npm root -g").toString().trim(), "playwright"));

let seed = 7;
const rnd = (a = 0, b = 1) => a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a);
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
const grad = (id, stops, dir = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}" ${dir}>${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;
const glow = (id, c) => `<radialGradient id="${id}"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
const flower = (n) => `data:image/webp;base64,${readFileSync(`public/hoa/${n}.webp`).toString("base64")}`;

/** Hai người nắm tay, nhìn từ phía sau. Gốc tọa độ ở giữa hai bàn chân, cao khoảng 400. */
const couple = (x, y, s, c = "#2a1626") => `<g transform="translate(${x} ${y}) scale(${s})" fill="${c}">
  <ellipse cx="-62" cy="-372" rx="25" ry="30"/><path d="M-88-380c-2-28 16-40 30-38 18 1 27 16 23 38-5-12-14-16-26-15-12 0-21 5-27 15z"/><path d="M-72-350h20v24h-20z"/>
  <path d="M-64-330c28 0 45 10 50 32 6 30 14 62 24 92 3 9-9 14-14 6-14-26-24-50-29-74l-1 84c0 5-1 9-2 13l-6 160c0 9 8 13 14 17h-34c-4-2-5-6-5-10l-4-150-10 150c0 4-2 8-5 10h-34c6-4 13-8 14-17l4-160c-2-6-3-12-2-20l4-86c-7 26-12 52-14 84-1 10-15 10-16 0-2-40 2-70 12-99 7-22 26-32 54-32z"/>
  <path d="M58-352c-26 0-32 22-30 46 2 22-6 38-4 54 20 8 48 8 66 0 2-18-4-32-3-54 2-26-4-46-29-46z"/><ellipse cx="58" cy="-326" rx="21" ry="25"/>
  <path d="M58-292c22 0 36 8 41 28 6 26 11 52 12 82 0 9-13 10-15 1-4-26-9-46-16-64 0 20 2 36 8 50 14 34 24 70 28 108-16 7-30 10-44 11l-3 58c0 8 7 11 12 14H52c-3-2-4-5-4-8l-2-64h-8l-2 64c0 3-1 6-4 8H4c5-3 12-6 12-14l-2-60c-12-1-22-4-32-9 6-42 18-76 32-108 6-14 9-30 9-48-6 16-14 34-24 52-5 9-17 4-14-6 9-28 16-50 24-70 7-18 25-25 49-25z"/>
</g>`;
/** Hai người ngồi sát nhau, tựa đầu */
const sitting = (x, y, s, c = "#2a1626") => `<g transform="translate(${x} ${y}) scale(${s})" fill="${c}">
  <ellipse cx="-34" cy="-196" rx="25" ry="29"/><path d="M-60-204c-2-26 14-36 28-35 18 1 27 15 22 36-10-14-40-16-50-1z"/>
  <path d="M-38-164c34 0 52 14 58 44l14 90c2 16-4 30-20 30h-104c-16 0-22-12-18-28l18-88c6-32 22-48 52-48z"/>
  <path d="M30-184c-24-4-34 18-32 40 1 20-8 38-4 56 18 12 50 12 68 0 4-18-4-36-3-56 1-22-8-38-29-40z"/><ellipse cx="24" cy="-160" rx="20" ry="24"/>
  <path d="M34-130c28 0 42 12 48 38l20 66c4 16-4 26-18 26H-4c-14 0-20-10-16-24l14-66c6-26 16-40 40-40z"/>
</g>`;
const cloud = (x, y, s, o = 0.8) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity="${o}"><ellipse rx="150" ry="42"/><ellipse cx="-50" cy="-34" rx="66" ry="52"/><ellipse cx="34" cy="-50" rx="82" ry="68"/><ellipse cx="96" cy="-14" rx="60" ry="38"/></g>`;
const bokeh = (n, w, y0, y1, colors, r0 = 18, r1 = 70) => many(n, (i) => `<circle cx="${rnd(0, w)}" cy="${rnd(y0, y1)}" r="${rnd(r0, r1)}" fill="${colors[i % colors.length]}" opacity="${rnd(0.18, 0.6)}"/>`);
const cup = (x, y, r, drink, heart) => `<g transform="translate(${x} ${y})"><ellipse cx="22" cy="34" rx="${r * 1.55}" ry="${r * 1.5}" fill="#4a2a18" opacity=".28" filter="url(#b)"/><circle r="${r * 1.5}" fill="#fbf6ef"/><circle r="${r * 1.18}" fill="#efe5d8"/><path d="M${r * 0.8} ${-r * 0.24}h${r * 0.72}q${r * 0.2} ${r * 0.24} 0 ${r * 0.48}h-${r * 0.72}z" fill="#fff"/><circle r="${r}" fill="#fff"/><circle r="${r * 0.86}" fill="${drink}"/><path transform="scale(${r / 26}) translate(-12 -11.500)" d="M12 21s-7.500-4.600-9.600-9.300C.9 8.200 3 4.500 6.600 4.500c2.100 0 3.900 1.200 5.400 3 1.500-1.800 3.300-3 5.400-3 3.600 0 5.700 3.700 4.200 7.200C19.500 16.400 12 21 12 21z" fill="${heart}"/></g>`;

const P = [1200, 1800];
const L = [1800, 1200];
const SCENES = {
  "hoang-hon": [P, () => `<defs>${grad("s", [[0, "#4b3b78"], [0.35, "#c65f7c"], [0.7, "#f9a36c"], [1, "#ffd99a"]])}${grad("w", [[0, "#f7a873"], [1, "#6a3c66"]])}${glow("g", "#fff1c4")}</defs>
    <rect width="1200" height="1130" fill="url(#s)"/><circle cx="640" cy="1010" r="420" fill="url(#g)" opacity=".8"/><circle cx="640" cy="1010" r="120" fill="#fff3cf"/>
    ${many(7, (i) => `<ellipse cx="${rnd(0, 1200)}" cy="${240 + i * 100}" rx="${rnd(160, 360)}" ry="${rnd(8, 22)}" fill="#ffd3b0" opacity=".35" filter="url(#b)"/>`)}
    <rect y="1130" width="1200" height="670" fill="url(#w)"/>${many(46, () => { const y = rnd(1140, 1560); return `<rect x="${640 + rnd(-1, 1) * (y - 1080) * 0.7 - 60}" y="${y}" width="${rnd(50, 190)}" height="5" rx="2" fill="#ffe9bd" opacity="${rnd(0.25, 0.8)}"/>`; })}
    <path d="M0 1590q300-50 640-14t560-26v250H0z" fill="#3d2340"/>${couple(600, 1640, 1.75, "#24121f")}`],
  "mua-dem": [P, () => `<defs>${grad("s", [[0, "#141a38"], [0.6, "#31305f"], [1, "#54406f"]])}${grad("r", [[0, "#2c2a50"], [1, "#12142a"]])}</defs><rect width="1200" height="1800" fill="url(#s)"/>
    <g filter="url(#b)">${bokeh(64, 1200, 200, 1250, ["#ffb45c", "#ff6d7a", "#ffe19a", "#7fc4ff", "#ff9ec4"])}</g><rect y="1330" width="1200" height="470" fill="url(#r)"/>
    <g filter="url(#b)">${many(26, (i) => `<rect x="${rnd(0, 1200)}" y="${rnd(1340, 1500)}" width="${rnd(14, 34)}" height="${rnd(80, 280)}" fill="${["#ffb45c", "#ff6d7a", "#7fc4ff"][i % 3]}" opacity=".35"/>`)}</g>
    ${couple(600, 1590, 1.7, "#0b0d1d")}<path d="M250 930c40-260 220-350 350-350s310 90 350 350c-50-36-100-36-140 0-46-40-94-40-140 0-44-40-96-40-140 0-46-40-94-40-140 0-40-36-90-36-140 0z" fill="#d5405a"/><path d="M600 580v-40M596 930h8v150h-8z" fill="#0b0d1d" stroke="#0b0d1d" stroke-width="8"/><path d="M600 580c-70 70-120 190-140 350M600 580c70 70 120 190 140 350" stroke="#fff" opacity=".3" stroke-width="5" fill="none"/>
    ${many(120, () => { const x = rnd(0, 1200), y = rnd(0, 1700); return `<path d="M${x} ${y}l-8 ${rnd(34, 70)}" stroke="#dfe9ff" stroke-width="2.500" opacity="${rnd(0.15, 0.5)}"/>`; })}`],
  "ca-phe": [P, () => `<defs>${grad("s", [[0, "#d9a878"], [1, "#b97f52"]])}</defs><rect width="1200" height="1800" fill="url(#s)"/>
    ${many(8, (i) => `<rect y="${i * 225}" width="1200" height="222" fill="#fff" opacity="${rnd(0.02, 0.12)}"/><rect y="${i * 225 + 221}" width="1200" height="5" fill="#7c4b2b" opacity=".5"/>`)}${many(60, () => `<path d="M${rnd(-100, 1000)} ${rnd(0, 1800)}q${rnd(100, 300)} ${rnd(-14, 14)} ${rnd(300, 600)} 0" stroke="#8d5835" stroke-width="3" opacity=".22" fill="none"/>`)}
    <g transform="rotate(-9 300 1500)"><rect x="60" y="1220" width="470" height="620" rx="10" fill="#4a2a18" opacity=".25" filter="url(#b)"/><rect x="40" y="1200" width="470" height="620" rx="10" fill="#fdf8ee"/>${many(8, (i) => `<rect x="90" y="${1290 + i * 58}" width="${i % 3 === 2 ? 220 : 370}" height="5" fill="#c9b8a4"/>`)}</g>
    ${cup(420, 690, 200, "#8a4f2c", "#f3dcc0")}${cup(810, 1080, 200, "#b7c99a", "#fbf8ea")}<image href="${flower("cosmos")}" x="690" y="130" width="440" transform="rotate(16 900 300)"/>
    ${many(5, (i) => `<circle cx="${[160, 250, 960, 1050, 1010][i]}" cy="${[1040, 1110, 1520, 1590, 1450][i]}" r="44" fill="#d79a55" stroke="#b97837" stroke-width="7"/>`)}`],
  "vong-quay": [P, () => `<defs>${grad("s", [[0, "#2f3b7c"], [0.55, "#a16bb0"], [1, "#ffc2a4"]])}</defs><rect width="1200" height="1800" fill="url(#s)"/>${many(70, () => `<circle cx="${rnd(0, 1200)}" cy="${rnd(0, 700)}" r="${rnd(1.500, 4)}" fill="#fff" opacity="${rnd(0.3, 0.9)}"/>`)}
    <g transform="translate(600 760)" stroke="#fff3e2" fill="none"><circle r="500" stroke-width="13"/><circle r="440" stroke-width="6"/>${many(16, (i) => `<path d="M0 0L${500 * Math.cos((i * Math.PI) / 8)} ${500 * Math.sin((i * Math.PI) / 8)}" stroke-width="5"/>`)}<path d="M0 0L-250 830M0 0L250 830" stroke-width="22"/></g>
    ${many(16, (i) => { const a = (i * Math.PI) / 8, x = 600 + 500 * Math.cos(a), y = 760 + 500 * Math.sin(a); return `<rect x="${x - 38}" y="${y}" width="76" height="70" rx="22" fill="${["#ff7d8c", "#ffd06b", "#8fd6e8", "#c9a1f2"][i % 4]}"/><circle cx="${x}" cy="${y}" r="12" fill="#fff7d8"/>`; })}<circle cx="600" cy="760" r="42" fill="#fff3e2"/>
    <g filter="url(#b)">${bokeh(26, 1200, 1440, 1620, ["#ffd06b", "#ff7d8c", "#fff2c9"], 12, 40)}</g><path d="M0 1610q600-60 1200 0v190H0z" fill="#2a1c42"/>${couple(600, 1680, 1.15, "#1a112c")}`],
  "da-ngoai": [L, () => `<defs>${grad("s", [[0, "#78bfe6"], [1, "#e9f6f4"]])}${grad("h", [[0, "#a9cf72"], [1, "#5f9a4c"]])}</defs><rect width="1800" height="1200" fill="url(#s)"/>${cloud(360, 260, 1.300)}${cloud(1290, 180, 0.900, 0.700)}${cloud(1580, 430, 1.200, 0.600)}
    <path d="M0 800q420-190 900-60t900-90v550H0z" fill="#bfdc93"/><path d="M0 930q500-220 1050-70t750-20v360H0z" fill="url(#h)"/>${many(130, () => `<circle cx="${rnd(0, 1800)}" cy="${rnd(960, 1190)}" r="${rnd(4, 9)}" fill="${rnd() > 0.5 ? "#fff" : "#ffe27a"}"/>`)}
    <path d="M1330 900q16-170-14-330h64q-18 160 24 330z" fill="#6c4630"/><g fill="#4f8b45"><circle cx="1350" cy="430" r="210"/><circle cx="1180" cy="520" r="130"/><circle cx="1520" cy="510" r="150"/></g><g fill="#74ad58"><circle cx="1300" cy="370" r="130"/><circle cx="1470" cy="440" r="90"/></g>
    <path d="M700 960l520-10 90 80-700 14z" fill="#e8605f"/><path d="M700 960l520-10 30 26-590 14z" fill="#fff" opacity=".45"/>${sitting(930, 1000, 1.350, "#3b2a3a")}<rect x="1080" y="925" width="120" height="76" rx="10" fill="#c98d4f"/><path d="M1096 925q44-90 88 0" stroke="#a8703a" stroke-width="10" fill="none"/>`],
  "nui": [L, () => `<defs>${grad("s", [[0, "#f6c6a8"], [0.6, "#fbe7d2"], [1, "#fdf3e6"]])}${glow("g", "#fff8e2")}</defs><rect width="1800" height="1200" fill="url(#s)"/><circle cx="1240" cy="360" r="330" fill="url(#g)"/><circle cx="1240" cy="360" r="84" fill="#fffaf0"/>
    ${[["#d9b3b4", 560, 150], ["#b48fa4", 680, 170], ["#866f93", 800, 150], ["#5b5580", 920, 120]].map(([c, y, h], k) => `<path d="M0 1200V${y}${many(9, (i) => `L${i * 225 + 112} ${y - rnd(0.3, 1) * h - (k === 1 && i === 2 ? 120 : 0)}L${(i + 1) * 225} ${y + rnd(-30, 40)}`)}V1200z" fill="${c}" stroke="${c}" stroke-width="30" stroke-linejoin="round"/><rect y="${y - 40}" width="1800" height="180" fill="#fdeedd" opacity=".18" filter="url(#b)"/>`).join("")}
    <path d="M0 1090q300-120 700-40l280 0q500-70 820 60v90H0z" fill="#2c2943"/>${couple(620, 1070, 0.900, "#1d1a30")}`],
  "hoa": [P, () => `<defs>${grad("s", [[0, "#f7ead9"], [1, "#ecd3c0"]], 'x1="0" y1="0" x2="1" y2="1"')}</defs><rect width="1200" height="1800" fill="url(#s)"/><path d="M0 0h520L0 1100z" fill="#fff" opacity=".28"/>
    <g transform="rotate(8 600 1200)"><path d="M330 820L560 1710h90L880 820z" fill="#6b4632" opacity=".22" transform="translate(26 34)" filter="url(#b)"/>${[["leaf-dark", 180, 180, 420, -20], ["fern", 720, 200, 360, 24], ["peony-pink", 250, 420, 420, -8], ["rose-peach", 580, 380, 380, 10], ["ranunculus-orange", 460, 250, 330, 0], ["sunflowers", 380, 560, 470, 4]].map(([n, x, y, w, r]) => `<image href="${flower(n)}" x="${x}" y="${y}" width="${w}" transform="rotate(${r} ${x + w / 2} ${y + w / 2})"/>`).join("")}<g transform="translate(0 -80)"><path d="M300 880q300 130 610-10L660 1700H555z" fill="#d8b48e"/><path d="M300 880q170 80 330 74L600 1700h-45z" fill="#fff" opacity=".22"/><path d="M455 1290q150 40 305-8l-14 58q-140 40-276 6z" fill="#c9525f"/></g></g>`],
  "cua-so": [P, () => `<defs>${grad("s", [[0, "#5c7f92"], [1, "#d9a27e"]])}</defs><rect width="1200" height="1800" fill="url(#s)"/><g filter="url(#b)">${bokeh(46, 1200, 300, 1700, ["#ffd48a", "#ff9d7c", "#fff0c9", "#a8d8e4"], 30, 96)}</g><rect width="1200" height="1800" fill="#eaf3f4" opacity=".16"/>
    ${many(240, () => { const r = rnd(4, 13), x = rnd(0, 1200), y = rnd(0, 1800); return `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.200}" fill="#fff" opacity="${rnd(0.2, 0.55)}"/>`; })}${many(16, () => `<path d="M${rnd(0, 1200)} ${rnd(0, 700)}v${rnd(200, 600)}" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".28"/>`)}
    <path d="M600 1190C330 1010 250 850 300 730c46-110 200-120 300 20 100-140 254-130 300-20 50 120-30 280-300 460z" fill="none" stroke="#fff" stroke-width="34" stroke-linecap="round" opacity=".85"/>
    <rect width="1200" height="1800" fill="none" stroke="#3a2b26" stroke-width="70"/>`],
  "tim-den": [P, () => `<defs>${grad("s", [[0, "#2b1230"], [1, "#6a2440"]])}${glow("g", "#ffb27a")}</defs><rect width="1200" height="1800" fill="url(#s)"/><circle cx="600" cy="820" r="760" fill="url(#g)" opacity=".5"/>
    ${many(44, (i) => { const t = (i / 44) * Math.PI * 2, x = 600 + 27 * 16 * Math.sin(t) ** 3, y = 740 - 27 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)); return `<circle cx="${x}" cy="${y}" r="40" fill="#ffb65e" opacity=".4" filter="url(#b)"/><circle cx="${x}" cy="${y}" r="13" fill="#fff4d2"/>`; })}
    <path d="M0 1560q600-70 1200 0v240H0z" fill="#1c0a1c"/>${couple(600, 1640, 1.450, "#150716")}`],
};

mkdirSync("public/photobook", { recursive: true });
const browser = await chromium.launch();
for (const [name, [[w, h], draw]] of Object.entries(SCENES)) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(`<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block"><filter id="b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14"/></filter>${draw()}<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .5 0"/></filter><rect width="100%" height="100%" filter="url(#n)" opacity=".22" style="mix-blend-mode:overlay"/></svg>`);
  const shot = await page.screenshot();
  await page.close();
  await sharp(shot).webp({ quality: 80 }).toFile(`public/photobook/${name}-lg.webp`);
  await sharp(shot).resize({ width: 640, height: 640, fit: "inside" }).webp({ quality: 76 }).toFile(`public/photobook/${name}-sm.webp`);
}
await browser.close();
