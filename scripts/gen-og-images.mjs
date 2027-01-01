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
    vi: ["Thiệp cưới online<br>của riêng đôi mình", "Gửi một đường link. Khách mở thiệp và xác nhận tham dự ngay trên điện thoại."],
    en: ["A wedding invitation<br>that is yours", "Send one link. Guests open it and RSVP on their phones."],
  },
  templates: {
    vi: ["Chọn mẫu<br>thiệp cưới", "Truyền thống, Hàn Quốc, châu Âu, tối giản. Xem thử không cần đăng ký."],
    en: ["Pick your<br>invitation", "Vietnamese, Korean, European, minimal. Preview without signing up."],
  },
};
const CARDS = ["ao-dai", "polaroid"];

const art = {
  home: `<img src="/mau/red-lg.webp" style="position:absolute;right:0;top:0;width:520px;height:630px;object-fit:cover;object-position:50% 25%">`,
  templates: CARDS.map((id, i) => `<img src="/thiep-mau/${id}.webp" style="position:absolute;top:0;right:${(1 - i) * 310}px;width:310px;height:630px;object-fit:cover;object-position:50% 20%">`).join(""),
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const kind of ["home", "templates"])
  for (const lang of ["vi", "en"]) {
    const [title, lead] = COPY[kind][lang];
    await page.goto(base);
    await page.evaluate(
      ({ title, lead, art, room, size }) => {
        document.body.className = "";
        document.body.innerHTML = `<div style="position:fixed;inset:0;z-index:99999;background:#a5122d;font-family:var(--font-be-vietnam);color:#fff;overflow:hidden">
          ${art}
          <div style="position:absolute;left:60px;top:60px;bottom:60px;width:${room}px;display:flex;flex-direction:column;justify-content:space-between">
            <div style="font-size:26px">Amoframe</div>
            <div>
              <div style="font-family:var(--font-imbue);font-weight:300;font-size:${size}px;line-height:1.12;white-space:nowrap">${title}</div>
              <div style="font-size:26px;line-height:1.45;margin-top:22px;max-width:530px">${lead}</div>
            </div>
          </div></div>`;
      },
      { title, lead, art: art[kind], room: kind === "home" ? 590 : 500, size: kind === "home" ? 108 : 118 },
    );
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `public/og/${kind === "home" ? "trang-chu" : "mau-thiep"}-do-${lang}.jpg`, type: "jpeg", quality: 88 });
  }
await browser.close();
