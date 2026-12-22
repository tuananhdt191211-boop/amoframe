// Tạo lại toàn bộ biểu tượng app / tab từ một mẫu SVG: node scripts/gen-app-icons.mjs
// Monogram "A" trong hai vòng nhẫn + tim (giống LogoMark trong src/components/site/Brand.tsx).
// - App Amoframe Thiệp (màn hình chính): kem trên đỏ áo dài #a5122d, màu của Amoframe Studio. Studio dùng đỏ rượu đậm #5b0d1e
//   và không có tim, nên hai app cạnh nhau vẫn phân biệt được.
// - Tab trình duyệt (icon.svg): vàng hồng trên nền ngà / hồng phấn như logo web.
// public/app/* được cache 30 ngày: đổi hình thì đổi luôn tên file.
// Icon màn hình chính phủ kín hình vuông, KHÔNG bo góc, KHÔNG trong suốt: Android / iOS tự cắt góc theo máy
// (bo góc sẵn sinh viền trắng / góc đen). Bản maskable giữ monogram trong vùng an toàn 80% của Android.
// Sau khi chạy: đổi VERSION trong public/sw.js để máy đã cài app lấy biểu tượng mới.
import fs from "node:fs";
import sharp from "sharp";

const A_PATH =
  "M167 551Q130 603 122.5 634Q115 665 134 678.5Q153 692 194 693L189 713Q161 711 131 710.5Q101 710 75 710Q50 710 33 710.5Q16 711 0 713L5 693Q19 690 34 680.5Q49 671 67 653Q85 635 105 606L536 0Q540 0 543.5 0Q547 0 551 0L591 629Q594 665 609.5 678.5Q625 692 640 693L636 713Q616 711 586 710.5Q556 710 527 710Q491 710 459 710.5Q427 711 407 713L411 693Q459 691 479 675.5Q499 660 497 609L470 115L477 113ZM247 425H539L531 445H229Z";
const HEART = "M2.3 4C.8 3 0 2.1 0 1.2 0 .5.5 0 1.2 0c.5 0 .9.3 1.1.7C2.5.3 2.9 0 3.4 0c.7 0 1.2.5 1.2 1.2 0 .9-.8 1.8-2.3 2.8z";

const RED = "#a5122d";
const CREAM = "#fff3ea";

const DEFS = `<defs>
  <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#c98a68"/><stop offset=".45" stop-color="#97563c"/><stop offset=".72" stop-color="#b87756"/><stop offset="1" stop-color="#7d4330"/>
  </linearGradient>
  <radialGradient id="bg" cx=".32" cy=".22" r="1.05">
    <stop offset="0" stop-color="#fffaf5"/><stop offset=".55" stop-color="#fbeee6"/><stop offset="1" stop-color="#f3d6cc"/>
  </radialGradient>
  <radialGradient id="glow" cx=".5" cy=".5" r=".5">
    <stop offset=".55" stop-color="#ffffff" stop-opacity=".65"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
  </radialGradient>
</defs>`;

/**
 * Monogram vẽ trong khung 64×64, tâm (32, 32). `k`: tỉ lệ so với cả icon (1 = vòng ngoài sát mép như favicon cũ).
 * Nét dày hơn logo trên web để đọc được ở 48–60px trên màn hình chính.
 */
function monogram(k, ink = "url(#gold)") {
  return `<g transform="translate(${32 - 32 * k} ${32 - 32 * k}) scale(${k})">
    ${ink === CREAM ? "" : `<circle cx="32" cy="32" r="27" fill="url(#glow)"/>`}
    <circle cx="32" cy="32" r="25" fill="none" stroke="${ink}" stroke-width="3.3"/>
    <circle cx="32" cy="32" r="20.6" fill="none" stroke="${ink}" stroke-width="1.6"/>
    <path transform="translate(21.1 22.4) scale(0.0332)" fill="${ink}" stroke="${ink}" stroke-width="14" stroke-linejoin="round" d="${A_PATH}"/>
    <path transform="translate(29.6 13.9) scale(1.05)" fill="${ink}" d="${HEART}"/>
  </g>`;
}

/** Biểu tượng app: phủ kín, không bo góc */
const appSvg = (k) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><rect width="64" height="64" fill="${RED}"/>${monogram(k, CREAM)}</svg>`;
/** Favicon tab: tự bo góc vì trình duyệt không cắt */
const tabSvg = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">${DEFS}<rect width="64" height="64" rx="14" fill="url(#bg)"/>${monogram(1)}</svg>`;

const png = (file, size, k) =>
  sharp(Buffer.from(appSvg(k)), { density: Math.ceil((72 * size) / 64) * 2 })
    .resize(size, size)
    .flatten({ background: RED })
    .png({ compressionLevel: 9 })
    .toFile(file)
    .then(() => console.log("✓", file));

await Promise.all([
  png("public/app/thiep-192.png", 192, 0.9),
  png("public/app/thiep-512.png", 512, 0.9),
  // Android cắt icon maskable theo hình tròn / giọt nước: monogram nằm trong vùng an toàn (bán kính 40%)
  png("public/app/thiep-maskable-512.png", 512, 0.8),
  png("public/app/thiep-shortcut-96.png", 96, 0.9),
  // iPhone tự bo góc, không nhận nền trong suốt
  png("src/app/apple-icon.png", 180, 0.88),
]);
fs.writeFileSync("src/app/icon.svg", tabSvg());
console.log("✓ src/app/icon.svg");
