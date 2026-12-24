#!/usr/bin/env node
/*
 * Chụp khung vòm dát vàng của bìa "Cung điện châu Âu" (scripts/palace-frame/main.ts) thành public/khung/vom-vang.webp.
 * Chạy lại khi đổi hình khối trong src/templates/three/palace.ts. Cần Google Chrome.
 *
 *   node scripts/gen-palace-frame.mjs
 *
 * Biến môi trường: CHROME (đường dẫn Chrome).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { build } from "vite";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "palace-"));
try {
  await build({
    root: ROOT,
    configFile: false,
    publicDir: false,
    logLevel: "warn",
    resolve: { alias: { "@": path.join(ROOT, "src") } },
    build: { outDir: tmp, emptyOutDir: false, lib: { entry: path.join(ROOT, "scripts/palace-frame/main.ts"), formats: ["iife"], name: "f", fileName: () => "f.js" } },
  });
  fs.writeFileSync(path.join(tmp, "i.html"), `<body style="margin:0"><script src="f.js"></script>`);
  const png = path.join(tmp, "f.png");
  execFileSync(CHROME, ["--headless=new", "--hide-scrollbars", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--force-device-scale-factor=2", "--window-size=940,1220", "--default-background-color=00000000", "--virtual-time-budget=8000", `--screenshot=${png}`, `file://${tmp}/i.html`], { stdio: "ignore" });
  fs.mkdirSync(path.join(ROOT, "public/khung"), { recursive: true });
  await sharp(png).resize(940, 1220).modulate({ brightness: 1.2, hue: -5 }).webp({ quality: 82 }).toFile(path.join(ROOT, "public/khung/vom-vang.webp"));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
