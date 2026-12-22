// Đóng gói app Studio thành web app cài được, đặt vào public/studio-app của trang chính: npm run build:web-app
// Kết quả được commit, nên Vercel và Docker không phải cài Expo khi build web.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const target = path.resolve(root, "../public/studio-app");

fs.rmSync(dist, { recursive: true, force: true });
execFileSync("npx", ["expo", "export", "-p", "web", "--clear", "--output-dir", "dist"], { cwd: root, stdio: "inherit", env: { ...process.env, STUDIO_WEB_BASE: "/studio-app", EXPO_PUBLIC_API_URL: "" } });

// Thư mục tên node_modules bị git và Vercel bỏ qua: đổi tên và sửa đường dẫn trong mã
fs.renameSync(path.join(dist, "assets/node_modules"), path.join(dist, "assets/lib"));
for (const f of fs.readdirSync(dist, { recursive: true, encoding: "utf8" })) {
  if (!/\.(js|html)$/.test(f)) continue;
  const file = path.join(dist, f);
  const text = fs.readFileSync(file, "utf8");
  const next = text.replaceAll("/assets/node_modules/", "/assets/lib/");
  if (next !== text) fs.writeFileSync(file, next);
}
fs.rmSync(path.join(dist, "metadata.json"), { force: true });
fs.rmSync(target, { recursive: true, force: true });
fs.cpSync(dist, target, { recursive: true });
console.log("Đã ghi", path.relative(process.cwd(), target));
