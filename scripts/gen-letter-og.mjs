// Tạo lại ảnh xem trước khi gửi link thư tay (public/og/thiep-tay-2.jpg, 1200×630):
//   npm run dev   (hoặc npm run start), rồi:   node scripts/gen-letter-og.mjs [http://localhost:3000]
// Dùng ba tấm thiệp đầu trang /cards và phông của web. Không in tên người nhận hay nội dung thư: ảnh này dùng chung cho mọi lá thư.
// Facebook, Zalo nhớ ảnh theo địa chỉ: đổi hình thì đổi luôn tên file ở đây và trong src/cards/meta.ts.
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(path.join(execSync("npm root -g").toString().trim(), "playwright"));
const base = process.argv[2] ?? "http://localhost:3000";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(`${base}/cards`, { waitUntil: "load" });
// Chờ trang chạy xong: React mà dựng lại sau khi ta thay nội dung thì ảnh chụp ra trang web thật
await page.waitForTimeout(3000);
await page.evaluate(() => {
  const titleFont = getComputedStyle(document.querySelector("h1")).fontFamily.replaceAll('"', "'");
  const logo = document.querySelector("header .ui-logo-mark").outerHTML;
  // Ba tấm thiệp đầu trang /cards, đặt lại cạnh nhau
  const cards = [...document.querySelectorAll(".tl")].slice(0, 3).map((c) => c.outerHTML);
  document.body.className = "";
  document.body.innerHTML = `<div style="position:fixed;inset:0;z-index:99999;background:#5b0d1e;font-family:var(--font-be-vietnam);color:#fff;overflow:hidden">
    ${cards
      .map(
        (html, i) =>
          `<div style="position:absolute;top:${[110, 70, 110][i]}px;left:${[590, 735, 910][i]}px;width:${[250, 290, 250][i]}px;transform:rotate(${[-8, 0, 8][i]}deg);z-index:${i === 1 ? 2 : 1};border-radius:6px;overflow:hidden;box-shadow:0 22px 50px rgba(25,2,8,.7)">${html}</div>`,
      )
      .join("")}
    <div style="position:absolute;left:64px;top:0;bottom:0;width:500px;display:flex;flex-direction:column;justify-content:center">
      <div style="display:flex;align-items:center;gap:16px;margin-bottom:44px"><span id="og-logo" style="width:64px;height:64px">${logo}</span><b style="font-size:26px;letter-spacing:7px;font-weight:600">AMOFRAME</b></div>
      <div style="font-family:${titleFont};font-size:92px;line-height:1.05;margin-bottom:24px;font-weight:500">Có một lá thư<br>gửi cho bạn</div>
      <div style="font-size:24px;line-height:1.5;color:#ffffffd9">Chạm để mở thư.</div>
    </div></div>`;
  const svg = document.querySelector("#og-logo svg");
  svg.removeAttribute("class");
  svg.style.cssText = "width:64px;height:64px";
});
await page.evaluate(async () => {
  await document.fonts.ready;
  await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
});
await page.waitForTimeout(600);
await page.screenshot({ path: "public/og/thiep-tay-2.jpg", type: "jpeg", quality: 86 });
await browser.close();
