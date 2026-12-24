// Tạo lại ảnh xem trước khi gửi link photobook (public/og/photobook.jpg, 1200×630):
//   npm run dev   (hoặc npm run start), rồi:   node scripts/gen-photobook-og.mjs [http://localhost:3000]
// Dùng ba bìa mẫu ở /photobook. Ảnh này dùng chung cho mọi cuốn, không in tên hay ảnh của cặp đôi.
// Facebook, Zalo nhớ ảnh theo địa chỉ: đổi hình thì đổi luôn tên file ở đây và trong src/photobook/meta.ts.
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(path.join(execSync("npm root -g").toString().trim(), "playwright"));
const base = process.argv[2] ?? "http://localhost:3000";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(`${base}/photobook`, { waitUntil: "load" });
await page.evaluate(async () => {
  const logo = document.querySelector("header .ui-logo-mark").outerHTML;
  const covers = [...document.querySelectorAll("#mau .pb")];
  const cards = [9, 0, 7].map((i) => covers[i].outerHTML.replaceAll('loading="lazy"', ""));
  document.body.className = "";
  document.body.innerHTML = `<div style="position:fixed;inset:0;z-index:99999;background:linear-gradient(120deg,#fffaf6,#f6e3dc);font-family:var(--font-be-vietnam);color:#1c1917;overflow:hidden">
    ${cards
      .map(
        (html, i) =>
          `<div style="position:absolute;top:${[130, 80, 130][i]}px;left:${[560, 710, 905][i]}px;width:${[250, 300, 250][i]}px;transform:rotate(${[-8, 0, 8][i]}deg);z-index:${i === 1 ? 2 : 1};border-radius:4px 12px 12px 4px;overflow:hidden;box-shadow:0 22px 50px rgba(90,40,30,.32)">${html}</div>`,
      )
      .join("")}
    <div style="position:absolute;left:64px;top:0;bottom:0;width:480px;display:flex;flex-direction:column;justify-content:center">
      <div style="display:flex;align-items:center;gap:16px;margin-bottom:44px"><span id="og-logo" style="width:64px;height:64px">${logo}</span><b style="font-size:26px;letter-spacing:7px;font-weight:600">AMOFRAME</b></div>
      <div style="font-family:var(--font-playfair);font-size:62px;line-height:1.16;margin-bottom:24px;font-weight:500">Một cuốn<br><span style="color:#a5122d">photobook</span></div>
      <div style="font-size:24px;line-height:1.5;color:#57534e">Chạm để mở sách.</div>
    </div></div>`;
  const svg = document.querySelector("#og-logo svg");
  svg.removeAttribute("class");
  svg.style.cssText = "width:64px;height:64px";
  await document.fonts.ready;
  await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
});
await page.waitForTimeout(600);
await page.screenshot({ path: "public/og/photobook.jpg", type: "jpeg", quality: 86 });
await browser.close();
