// Tạo lại ảnh xem trước khi chia sẻ link trang chủ / trang mẫu thiệp (public/og/*.jpg, 1200×630):
//   npm run dev   (hoặc npm run start), rồi:   node scripts/gen-og-images.mjs [http://localhost:3000]
// Vẽ bằng Chromium trên chính trang chủ để dùng đúng phông của web. Cần Playwright cài sẵn trên máy (không phải thư viện của dự án).
// Facebook, Zalo nhớ ảnh theo địa chỉ: đổi hình thì đổi luôn tên file ở đây và trong src/lib/share-image.ts.
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(path.join(execSync("npm root -g").toString().trim(), "playwright"));
const base = process.argv[2] ?? "http://localhost:3000";

const COPY = {
  home: {
    vi: ["Thiệp cưới online", "Thiệp cưới online,<br><em>trang nhã</em> như thiệp in", "Gửi qua Zalo, Facebook. Khách xác nhận tham dự ngay trên điện thoại."],
    en: ["Online wedding invitations", "Online invitations,<br><em>as elegant</em> as print", "Share one link. Guests open it, RSVP and send wishes on their phones."],
  },
  templates: {
    vi: ["Bộ sưu tập mẫu thiệp", "Thiệp cưới<br><em>như một tác phẩm</em>", "Hiện đại, cổ điển, Hàn Quốc, truyền thống. Dùng thử miễn phí 7 ngày."],
    en: ["The collection", "Invitations<br><em>like a work of art</em>", "Modern, classic, Korean, traditional Vietnamese. Free 7-day trial."],
  },
};
const CARDS = ["ao-dai", "anh-hong-phan", "bien-trang-la"];

const art = {
  home: `<img src="/mau/red-lg.webp" style="position:absolute;right:0;top:0;width:500px;height:630px;object-fit:cover;object-position:50% 25%">`,
  templates: CARDS.map(
    (id, i) =>
      `<img src="/thiep-mau/${id}.webp" style="position:absolute;top:${[95, 45, 95][i]}px;left:${[625, 780, 935][i]}px;width:${[225, 260, 225][i]}px;height:${[440, 540, 440][i]}px;object-fit:cover;object-position:top;border-radius:26px;border:6px solid #fff;box-shadow:0 22px 50px rgba(90,40,30,.28);transform:rotate(${[-7, 0, 7][i]}deg);z-index:${i === 1 ? 2 : 1}">`,
  ).join(""),
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const kind of ["home", "templates"])
  for (const lang of ["vi", "en"]) {
    const [label, title, lead] = COPY[kind][lang];
    await page.goto(base);
    await page.evaluate(
      ({ label, title, lead, art }) => {
        const logo = document.querySelector("header svg").outerHTML;
        document.body.className = "";
        document.body.innerHTML = `<div style="position:fixed;inset:0;z-index:99999;background:linear-gradient(120deg,#fffaf6,#fdeee8);font-family:var(--font-be-vietnam);color:#1c1917;overflow:hidden">
          ${art}
          <div style="position:absolute;left:64px;top:0;bottom:0;width:600px;display:flex;flex-direction:column;justify-content:center">
            <div style="display:flex;align-items:center;gap:16px;margin-bottom:44px"><span id="og-logo" style="width:64px;height:64px">${logo}</span><b style="font-size:26px;letter-spacing:7px;font-weight:600">AMOFRAME</b></div>
            <div style="font-size:19px;letter-spacing:3px;text-transform:uppercase;font-weight:600;color:#a5122d">${label}</div>
            <div id="og-t" style="font-family:var(--font-playfair);font-size:58px;line-height:1.16;margin:18px 0 24px;font-weight:500">${title}</div>
            <div style="font-size:24px;line-height:1.5;color:#57534e;max-width:500px">${lead}</div>
          </div></div>`;
        const svg = document.querySelector("#og-logo svg");
        svg.removeAttribute("class");
        svg.style.cssText = "width:64px;height:64px";
        document.querySelectorAll("#og-t em").forEach((e) => (e.style.color = "#a5122d"));
      },
      { label, title, lead, art: art[kind] },
    );
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `public/og/${kind === "home" ? "trang-chu" : "mau-thiep"}-${lang}.jpg`, type: "jpeg", quality: 86 });
  }
await browser.close();
