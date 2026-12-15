import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const GEN_DIR = path.join(ROOT, "scripts/furniture-gen");
const ITEMS_DIR = path.join(GEN_DIR, "items");
const SHEETS_DIR = path.join(GEN_DIR, "sheets");
const RAW_OLD_DIR = path.join(GEN_DIR, "raw");
const CACHE_DIR = path.join(GEN_DIR, ".cache");
const SPRITES_DIR = path.join(ROOT, "public/game/sprites");
const MANIFEST_PATH = path.join(GEN_DIR, "manifest.json");
const HTML_PATH = path.join(GEN_DIR, "studio.html");
const PORT = 4321;

const IMG_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

function runPy(cmd, payload) {
  const res = spawnSync("python3", [path.join(GEN_DIR, "img_ops.py"), cmd], {
    input: JSON.stringify(payload || {}),
    encoding: "utf8",
    cwd: ROOT,
  });
  if (res.status !== 0) {
    throw new Error((res.stderr || res.stdout || "Loi xu ly anh Python").trim());
  }
  return JSON.parse(res.stdout.trim());
}

function listImages(dir) {
  if (!fs.existsSync(dir)) return new Map();
  const map = new Map();
  for (const fn of fs.readdirSync(dir)) {
    const ext = path.extname(fn).toLowerCase();
    if (!IMG_EXTS.has(ext) || fn.startsWith(".")) continue;
    const stem = fn.slice(0, -ext.length).toLowerCase();
    map.set(stem, path.join(dir, fn));
  }
  return map;
}

function getState() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
  const spriteSet = new Set(
    fs.existsSync(SPRITES_DIR)
      ? fs.readdirSync(SPRITES_DIR).filter((f) => f.endsWith(".webp") && !f.startsWith("char_"))
      : [],
  );

  const itemImgs = listImages(ITEMS_DIR);
  const sheetImgs = listImages(SHEETS_DIR);
  const oldRawImgs = listImages(RAW_OLD_DIR);

  const items = manifest.items.map((it) => {
    const hasFront = spriteSet.has(it.frontFile);
    const hasBack = it.backFile ? spriteSet.has(it.backFile) : true;
    const pendingFiles = [];
    const f1 = itemImgs.get(it.id.toLowerCase());
    const f2 = itemImgs.get(`${it.id.toLowerCase()}_back`);
    if (f1) pendingFiles.push(f1);
    if (f2) pendingFiles.push(f2);
    return { ...it, hasFront, hasBack, complete: hasFront && hasBack, pendingFiles };
  });

  const sheets = manifest.sheets.map((s) => {
    const rawFile = sheetImgs.get(s.sheetId.toLowerCase()) || null;
    const doneSlots = s.slots.filter((sl) => spriteSet.has(sl.file)).length;
    return { ...s, rawFile, doneSlots };
  });

  const pendingItems = items.filter((it) => it.pendingFiles.length > 0);
  const pendingSheets = sheets.filter((s) => Boolean(s.rawFile));

  return {
    generatedAt: manifest.generatedAt,
    masterRefPrompt: manifest.masterRefPrompt,
    collections: manifest.collections,
    items,
    sheets,
    pendingItems,
    pendingSheets,
    oldRawCount: oldRawImgs.size,
    dirs: { items: ITEMS_DIR, sheets: SHEETS_DIR },
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 5_000_000) reject(new Error("Body qua lon"));
    });
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}

function serveFile(res, fp, contentType) {
  if (!fs.existsSync(fp)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  res.writeHead(200, { "Content-Type": contentType, "Cache-Control": "no-store" });
  fs.createReadStream(fp).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://localhost:${PORT}`);
    const p = url.pathname;

    if (req.method === "GET" && p === "/") {
      return serveFile(res, HTML_PATH, "text/html; charset=utf-8");
    }
    if (req.method === "GET" && p === "/api/state") {
      return sendJson(res, 200, getState());
    }
    if (req.method === "GET" && p.startsWith("/sprites/")) {
      const fn = path.basename(p);
      return serveFile(res, path.join(SPRITES_DIR, fn), "image/webp");
    }
    if (req.method === "GET" && p.startsWith("/cache/")) {
      const fn = path.basename(p);
      return serveFile(res, path.join(CACHE_DIR, fn), "image/png");
    }
    if (req.method === "POST" && p === "/api/slice") {
      const body = await readBody(req);
      const out = runPy("slice", body);
      return sendJson(res, 200, out);
    }
    if (req.method === "POST" && p === "/api/approve") {
      const body = await readBody(req);
      const out = runPy("approve", body);
      return sendJson(res, 200, out);
    }
    if (req.method === "POST" && p === "/api/live/flip") {
      const body = await readBody(req);
      return sendJson(res, 200, runPy("flip", body));
    }
    if (req.method === "POST" && p === "/api/live/swap") {
      const body = await readBody(req);
      return sendJson(res, 200, runPy("swap", body));
    }
    if (req.method === "POST" && p === "/api/live/delete") {
      const body = await readBody(req);
      return sendJson(res, 200, runPy("delete", body));
    }
    if (req.method === "POST" && p === "/api/live/reset-non-starter") {
      return sendJson(res, 200, runPy("reset_non_starter", {}));
    }

    res.writeHead(404);
    res.end("Not found");
  } catch (err) {
    sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`\n=======================================================`);
  console.log(`Furniture Asset Studio v2 dang chay tai:`);
  console.log(`>>>  http://localhost:${PORT}  <<<`);
  console.log(`Thu muc luu anh 1-mon : scripts/furniture-gen/items/`);
  console.log(`Thu muc luu tam 2x2   : scripts/furniture-gen/sheets/`);
  console.log(`Nhan Ctrl + C de tat khi lam xong.`);
  console.log(`=======================================================\n`);
});
