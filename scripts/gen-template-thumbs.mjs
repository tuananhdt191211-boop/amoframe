#!/usr/bin/env node
/*
 * Chụp ảnh đại diện cho từng mẫu thiệp: màn đầu thiệp thật (đã mở, ảnh cưới mẫu) thay cho ảnh vẽ CSS (TemplateThumb).
 * Mẫu có màn mở trong shot-kinds.ts thì chụp chính màn mở (thứ khách thấy đầu tiên, và là điểm khác nhau của các mẫu này).
 * Cần dev server đang chạy (`npm run dev`, trang /templates/[id]/cover chỉ có ở dev) và Google Chrome.
 *
 *   node scripts/gen-template-thumbs.mjs              # chỉ mẫu chưa có ảnh
 *   node scripts/gen-template-thumbs.mjs --all        # chụp lại tất cả
 *   node scripts/gen-template-thumbs.mjs thu-nga ...  # chỉ các mẫu này
 *   node scripts/gen-template-thumbs.mjs --inside     # mặt trong của các mẫu có màn mở vẽ bằng shader ({id}-trong.webp, thẻ mẫu mở ra khi rê chuột)
 *
 * Ghi public/thiep-mau/{id}.webp (450×800) và src/templates/covers.ts (id → mã phiên bản, để trình duyệt lấy ảnh mới).
 * Biến môi trường: BASE (mặc định http://localhost:3000), CHROME (đường dẫn Chrome), JOBS (số tab song song, mặc định 4).
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = path.join(ROOT, "public/thiep-mau");
const MANIFEST = path.join(ROOT, "src/templates/covers.ts");
const BASE = process.env.BASE ?? "http://localhost:3000";
const JOBS = Number(process.env.JOBS ?? 4);
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = Number(process.env.PORT ?? 9533); // cổng riêng, tránh Chrome khác đang chạy
const W = 390;
const H = 693; // 9:16: trọn màn đầu của thiệp trên điện thoại, tên hai bạn không bị cắt
const WAIT = Number(process.env.WAIT ?? 2500); // chờ phông chữ, ảnh và hiệu ứng mở đầu chạy xong

// Khoá của 25 màn mở trong shot-kinds.ts; id mẫu = {màn}-{bảng màu}
const INTROS = new Set([...fs.readFileSync(path.join(ROOT, "src/templates/shot-kinds.ts"), "utf8").matchAll(/^ {2}(\w+): \{ vi: /gm)].map((m) => m[1]));

const args = process.argv.slice(2);
const all = args.includes("--all");
const inside = args.includes("--inside");
const only = args.filter((a) => !a.startsWith("--"));

/** Lấy danh sách id từ dev server (trang sitemap liệt kê mọi mẫu) */
async function templateIds() {
  const xml = await (await fetch(`${BASE}/sitemap.xml`)).text();
  const ids = [...xml.matchAll(/\/templates\/([a-z0-9-]+)<\/loc>/g)].map((m) => m[1]);
  return [...new Set(ids)];
}

function readManifest() {
  if (!fs.existsSync(MANIFEST)) return {};
  const m = fs.readFileSync(MANIFEST, "utf8").match(/= (\{[\s\S]*\});/);
  return m ? JSON.parse(m[1]) : {};
}

function writeManifest(map) {
  if (inside) return;
  const sorted = Object.fromEntries(Object.entries(map).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(
    MANIFEST,
    `/**\n * Ảnh đại diện chụp từ thiệp thật (public/thiep-mau/{id}.webp): id mẫu → mã phiên bản (đổi khi chụp lại).\n * File sinh bởi scripts/gen-template-thumbs.mjs, không sửa tay. Mẫu chưa có ở đây thì dùng ảnh vẽ CSS (TemplateThumb).\n */\nexport const TEMPLATE_COVERS: Record<string, string> = ${JSON.stringify(sorted, null, 2)};\n`,
  );
}

async function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pend = new Map();
  const events = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) {
      pend.get(d.id)(d);
      pend.delete(d.id);
    } else if (d.method && events.has(d.method)) events.get(d.method)();
  };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) =>
    new Promise((r) => {
      const i = ++id;
      pend.set(i, r);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const once = (method) => new Promise((r) => events.set(method, r));
  return { send, once, close: () => ws.close() };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const fileOf = (id) => `${id}${inside ? "-trong" : ""}.webp`;

async function shoot(page, id) {
  const intro = !inside && INTROS.has(id.split("-")[0]);
  // Màn mở: giảm chuyển động để shader chỉ vẽ một khung hình đứng yên
  await page.send("Emulation.setEmulatedMedia", { features: intro ? [{ name: "prefers-reduced-motion", value: "reduce" }] : [] });
  const loaded = page.once("Page.loadEventFired");
  await page.send("Page.navigate", { url: `${BASE}/templates/${id}/${intro ? "frame" : "cover"}` });
  await Promise.race([loaded, sleep(20000)]);
  if (intro) {
    let state = "";
    for (let i = 0; i < 80 && state !== "ready"; i++) {
      await sleep(250);
      const r = await page.send("Runtime.evaluate", { expression: "document.querySelector('.sh[data-ends]')?.classList.contains('is-loading') === false ? 'ready' : ''" });
      state = r.result?.result?.value ?? "";
    }
    if (!state) throw new Error("màn mở không vẽ được (WebGL2?)");
    await page.send("Runtime.evaluate", { expression: "document.head.insertAdjacentHTML('beforeend', '<style>.sh * { transition: none !important }</style>')" });
    await sleep(400);
  } else {
    await sleep(WAIT);
    // Ảnh cưới của mẫu tải xong mới chụp, rồi chờ ảnh hiện hẳn
    const late = await page.send("Runtime.evaluate", { awaitPromise: true, returnByValue: true, expression: "(async()=>{const wait=[...document.images].filter(i=>!i.complete&&i.getBoundingClientRect().top<innerHeight);await Promise.race([Promise.all(wait.map(i=>i.decode().catch(()=>{}))),new Promise(r=>setTimeout(r,8000))]);if(/Không tìm thấy trang|Application error/.test(document.body.innerText)||document.body.innerText.length<20)throw new Error('trang lỗi');return wait.length})()" });
    if (late.result?.exceptionDetails) throw new Error("trang thiệp lỗi");
    // Nhiều tab thì máy chậm, chữ và ảnh còn đang hiện dần: cho mọi chuyển động có điểm dừng chạy tới cuối rồi mới chụp
    for (let i = 0; i < 3; i++) {
      await page.send("Runtime.evaluate", { expression: "document.getAnimations().forEach(a=>{try{const e=a.effect?.getComputedTiming().endTime;if(Number.isFinite(e)&&a.timeline===document.timeline)a.finish()}catch{}})" });
      await sleep(350);
    }
  }
  // Ẩn nút báo lỗi của Next dev, lời mời chạm và các nút nổi
  await page.send("Runtime.evaluate", { expression: "document.querySelectorAll('nextjs-portal, .sh-foot').forEach(e=>e.remove())" });
  const r = await page.send("Page.captureScreenshot", { format: "png" });
  const buf = await sharp(Buffer.from(r.result.data, "base64")).resize(450, 800).webp({ quality: inside ? 62 : 70 }).toBuffer();
  fs.writeFileSync(path.join(OUT, fileOf(id)), buf);
  return createHash("sha1").update(buf).digest("hex").slice(0, 8);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const manifest = readManifest();
  const ids = only.length ? only : (await templateIds()).filter((id) => (!inside || INTROS.has(id.split("-")[0])) && (all || (!inside && !manifest[id]) || !fs.existsSync(path.join(OUT, fileOf(id)))));
  if (!ids.length) return console.log("Mọi mẫu đã có ảnh đại diện.");
  console.log(`Chụp ${ids.length} mẫu…`);

  // Cổng đã có Chrome khác (phiên khác đang dùng) thì dừng, không mở tab vào trình duyệt của người khác
  if (await fetch(`http://127.0.0.1:${PORT}/json/version`).then(() => true, () => false)) throw new Error(`Cổng ${PORT} đang bận, đặt PORT=… khác`);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "thumbs-"));
  const chrome = spawn(CHROME, [`--headless=new`, `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "--hide-scrollbars", "--mute-audio", "--no-first-run", "--disable-crash-reporter", "--disable-breakpad", "about:blank"], { stdio: "ignore" });
  try {
    let ready = false;
    for (let i = 0; i < 480 && !ready; i++) {
      ready = await fetch(`http://127.0.0.1:${PORT}/json/version`).then(() => true, () => false);
      if (!ready) await sleep(250);
    }
    if (!ready) throw new Error(`Chrome không mở được cổng ${PORT}`);
    const queue = [...ids];
    let done = 0;
    const worker = async () => {
      const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
      const page = await cdp(tab.webSocketDebuggerUrl);
      await page.send("Page.enable");
      // Nhiều tab song song: tab nền bị Chrome dừng requestAnimationFrame, hoa văn vẽ bằng canvas (Craft.tsx) sẽ dở dang
      await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
      await page.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: true });
      for (let id = queue.shift(); id; id = queue.shift()) {
        try {
          const version = await shoot(page, id);
          if (!inside) manifest[id] = version;
        } catch (e) {
          console.error(`  ${id}: ${e.message}`);
        }
        done += 1;
        if (done % 10 === 0 || done === ids.length) {
          console.log(`  ${done}/${ids.length}`);
          writeManifest(manifest);
        }
      }
      page.close();
      await fetch(`http://127.0.0.1:${PORT}/json/close/${tab.id}`).catch(() => {});
    };
    await Promise.all(Array.from({ length: Math.min(JOBS, ids.length) }, worker));
    writeManifest(manifest);
    console.log("Xong.");
  } finally {
    const exited = new Promise((r) => chrome.once("exit", r));
    chrome.kill();
    await Promise.race([exited, sleep(5000)]);
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
