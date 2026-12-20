import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { EXTERIOR_ITEMS, FLOOR_TILES, registerCustomExterior } from "@/game/data/exterior";
import { FARM_SPRITE_IDS } from "@/game/data/farm";
import { POND_SPRITE_IDS } from "@/game/data/pond";
import { FURNITURE, registerCustomFurniture } from "@/game/data/furniture";
import type { ExteriorItemDef, FloorTileDef, FurnitureDef } from "@/game/data/types";
import { db } from "./db";
import { deleteFile, getFile, putFile } from "./storage";
import {
  CHAR_SPRITE_ID_RE,
  CUSTOM_OUTFIT_PART_RE,
  EMPTY_CUSTOM_CATALOG,
  GAME_SPRITE_KEY_RE,
  type CustomGameCatalog,
  type CustomOutfitDef,
  type FurnitureSpriteOverride,
  type FurnitureSpriteOverrides,
  type FurnitureSpriteSide,
} from "./game-sprites-shared";

const SPRITES_SETTING_KEY = "GAME_FURNITURE_SPRITES";
const CATALOG_SETTING_KEY = "GAME_CUSTOM_CATALOG";
const PROMPTS_SETTING_KEY = "GAME_CUSTOM_PROMPTS";
const STATIC_SPRITES_DIR = path.resolve(/* turbopackIgnore: true */ process.cwd(), "public", "game", "sprites");

const CATALOG_CACHE_MS = 5_000;
let catalogLoadedAt = 0;
let cachedCatalog: CustomGameCatalog = EMPTY_CUSTOM_CATALOG;

function isValidSpriteTargetId(id: string): boolean {
  if (FURNITURE[id] || EXTERIOR_ITEMS[id] || FLOOR_TILES[id]) return true;
  if (CHAR_SPRITE_ID_RE.test(id) || CUSTOM_OUTFIT_PART_RE.test(id)) return true;
  return FARM_SPRITE_IDS.has(id) || POND_SPRITE_IDS.has(id);
}

function sanitizeCatalog(raw: unknown): CustomGameCatalog {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { furniture: [], exterior: [], floorTiles: [], outfits: [] };
  const r = raw as Record<string, unknown>;
  const furniture = Array.isArray(r.furniture)
    ? (r.furniture.filter((x) => x && typeof x === "object" && typeof (x as FurnitureDef).id === "string") as FurnitureDef[])
    : [];
  const exterior = Array.isArray(r.exterior)
    ? (r.exterior.filter((x) => x && typeof x === "object" && typeof (x as ExteriorItemDef).id === "string") as ExteriorItemDef[])
    : [];
  const floorTiles = Array.isArray(r.floorTiles)
    ? (r.floorTiles.filter((x) => x && typeof x === "object" && typeof (x as FloorTileDef).id === "string") as FloorTileDef[])
    : [];
  const outfits = Array.isArray(r.outfits)
    ? (r.outfits.filter((x) => x && typeof x === "object" && typeof (x as CustomOutfitDef).id === "string") as CustomOutfitDef[])
    : [];
  return { furniture, exterior, floorTiles, outfits };
}

export async function getCustomGameCatalog(): Promise<CustomGameCatalog> {
  try {
    const row = await db.setting.findUnique({ where: { key: CATALOG_SETTING_KEY } });
    if (!row?.value) return { furniture: [], exterior: [], floorTiles: [], outfits: [] };
    return sanitizeCatalog(JSON.parse(row.value));
  } catch (e) {
    console.error("getCustomGameCatalog:", e);
    return { furniture: [], exterior: [], floorTiles: [], outfits: [] };
  }
}

export async function ensureCustomCatalogLoaded(force = false): Promise<CustomGameCatalog> {
  const now = Date.now();
  if (!force && catalogLoadedAt > 0 && now - catalogLoadedAt < CATALOG_CACHE_MS) {
    return cachedCatalog;
  }
  const cat = await getCustomGameCatalog();
  registerCustomFurniture(cat.furniture);
  registerCustomExterior(cat.exterior, cat.floorTiles);
  cachedCatalog = cat;
  catalogLoadedAt = now;
  return cat;
}

export async function saveCustomGameCatalog(catalog: CustomGameCatalog): Promise<CustomGameCatalog> {
  const clean = sanitizeCatalog(catalog);
  const empty =
    clean.furniture.length === 0 &&
    clean.exterior.length === 0 &&
    clean.floorTiles.length === 0 &&
    clean.outfits.length === 0;
  if (empty) {
    await db.setting.deleteMany({ where: { key: CATALOG_SETTING_KEY } });
  } else {
    const value = JSON.stringify(clean);
    await db.setting.upsert({
      where: { key: CATALOG_SETTING_KEY },
      create: { key: CATALOG_SETTING_KEY, value },
      update: { value },
    });
  }
  registerCustomFurniture(clean.furniture);
  registerCustomExterior(clean.exterior, clean.floorTiles);
  cachedCatalog = clean;
  catalogLoadedAt = Date.now();
  return clean;
}

function sanitizeOverrides(raw: unknown): FurnitureSpriteOverrides {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: FurnitureSpriteOverrides = {};
  for (const [id, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!isValidSpriteTargetId(id) || !val || typeof val !== "object" || Array.isArray(val)) continue;
    const v = val as Record<string, unknown>;
    const entry: FurnitureSpriteOverride = {};
    if (typeof v.front === "string" && GAME_SPRITE_KEY_RE.test(v.front)) entry.front = v.front;
    if (typeof v.back === "string" && GAME_SPRITE_KEY_RE.test(v.back)) entry.back = v.back;
    if (v.hideFront === true) entry.hideFront = true;
    if (v.hideBack === true) entry.hideBack = true;
    if (entry.front || entry.back || entry.hideFront || entry.hideBack) {
      out[id] = entry;
    }
  }
  return out;
}

export async function getFurnitureSpriteOverrides(): Promise<FurnitureSpriteOverrides> {
  await ensureCustomCatalogLoaded();
  try {
    const row = await db.setting.findUnique({ where: { key: SPRITES_SETTING_KEY } });
    if (!row?.value) return {};
    return sanitizeOverrides(JSON.parse(row.value));
  } catch (e) {
    console.error("getFurnitureSpriteOverrides:", e);
    return {};
  }
}

export async function saveFurnitureSpriteOverrides(overrides: FurnitureSpriteOverrides): Promise<FurnitureSpriteOverrides> {
  await ensureCustomCatalogLoaded();
  const clean = sanitizeOverrides(overrides);
  if (Object.keys(clean).length === 0) {
    await db.setting.deleteMany({ where: { key: SPRITES_SETTING_KEY } });
    return {};
  }
  const value = JSON.stringify(clean);
  await db.setting.upsert({
    where: { key: SPRITES_SETTING_KEY },
    create: { key: SPRITES_SETTING_KEY, value },
    update: { value },
  });
  return clean;
}

export function makeSpriteStorageKey(itemId: string, side: FurnitureSpriteSide): string {
  const safeId = itemId.toLowerCase().replace(/[^a-z0-9_-]/g, "");
  const rand = Math.random().toString(36).slice(2, 6);
  return `game-sprites/${safeId}-${side}-${Date.now()}-${rand}.webp`;
}

function floodFillRemoveWhiteBg(data: Buffer, w: number, h: number) {
  const isSeed = (r: number, g: number, b: number) =>
    r >= 232 && g >= 232 && b >= 232 && Math.max(r, g, b) - Math.min(r, g, b) <= 24;
  const isGrow = (r: number, g: number, b: number) =>
    r >= 220 && g >= 220 && b >= 220 && Math.max(r, g, b) - Math.min(r, g, b) <= 32;

  const total = w * h;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const pushIfSeed = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    const o = idx * 4;
    if (data[o + 3] === 0 || isSeed(data[o], data[o + 1], data[o + 2])) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfSeed(x, 0);
    pushIfSeed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfSeed(0, y);
    pushIfSeed(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const o = idx * 4;
    data[o] = 255;
    data[o + 1] = 255;
    data[o + 2] = 255;
    data[o + 3] = 0;

    const x = idx % w;
    const y = (idx - x) / w;
    const tryNeighbor = (n: number) => {
      if (visited[n]) return;
      const no = n * 4;
      if (data[no + 3] === 0 || isGrow(data[no], data[no + 1], data[no + 2])) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    };
    if (x > 0) tryNeighbor(idx - 1);
    if (x + 1 < w) tryNeighbor(idx + 1);
    if (y > 0) tryNeighbor(idx - w);
    if (y + 1 < h) tryNeighbor(idx + w);
  }

  const alphaUpdates: [number, number][] = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const o = idx * 4;
      if (data[o + 3] === 0) continue;
      if (
        data[(idx - 1) * 4 + 3] === 0 ||
        data[(idx + 1) * 4 + 3] === 0 ||
        data[(idx - w) * 4 + 3] === 0 ||
        data[(idx + w) * 4 + 3] === 0
      ) {
        const r = data[o];
        const g = data[o + 1];
        const b = data[o + 2];
        const lum = (r + g + b) / 3;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum > 205 && sat < 35) {
          const na = Math.max(0, Math.min(255, Math.round(((242 - lum) / 42) * 255)));
          alphaUpdates.push([o + 3, na]);
        }
      }
    }
  }
  for (const [pos, na] of alphaUpdates) data[pos] = na;
}

export interface ProcessSpriteOpts {
  removeBg: boolean;
  autoOrient2x1: boolean;
  flipH: boolean;
}

export async function processFurnitureSpriteImage(input: Buffer, opts: ProcessSpriteOpts): Promise<Buffer> {
  const { data, info } = await sharp(input)
    .rotate()
    .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  if (opts.removeBg) {
    floodFillRemoveWhiteBg(data, w, h);
  }

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    minX = 0;
    minY = 0;
    maxX = w - 1;
    maxY = h - 1;
  }

  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;

  let shouldFlip = opts.flipH;
  if (opts.autoOrient2x1 && !opts.flipH) {
    const band = Math.max(4, Math.floor(ch * 0.08));
    let sumX = 0;
    let cnt = 0;
    for (let y = Math.max(minY, maxY - band + 1); y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (data[(y * w + x) * 4 + 3] >= 120) {
          sumX += x - minX;
          cnt++;
        }
      }
    }
    if (cnt > 0 && sumX / cnt / Math.max(1, cw) < 0.48) {
      shouldFlip = true;
    }
  }

  let out = sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left: minX, top: minY, width: cw, height: ch })
    .resize(508, 508, { fit: "inside", withoutEnlargement: true })
    .extend({ top: 2, bottom: 2, left: 2, right: 2, background: { r: 0, g: 0, b: 0, alpha: 0 } });

  if (shouldFlip) out = out.flop();
  return out.webp({ quality: 92 }).toBuffer();
}

/**
 * Tự nhận biết ảnh ghép ngang 2 góc (Trái = Mặt trước, Phải = Mặt sau) bằng cách tách nền (tùy chọn)
 * và tìm rãnh trống dọc ngăn cách 2 vật thể riêng biệt ở hai nửa trái/phải.
 * Trả null nếu ảnh chỉ chứa 1 vật thể duy nhất.
 */
export async function detectAndSplitSideBySide(
  input: Buffer,
  removeBg: boolean,
): Promise<[Buffer, Buffer] | null> {
  const { data, info } = await sharp(input)
    .rotate()
    .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  if (removeBg) {
    floodFillRemoveWhiteBg(data, w, h);
  }

  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  if (cw < 48 || ch < 24) return null;

  // Đếm số pixel đục theo từng cột trong vùng bbox để tìm rãnh trống dọc
  const colCounts = new Int32Array(cw);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (data[(y * w + x) * 4 + 3] > 25) {
        colCounts[x - minX]++;
      }
    }
  }

  const gapNoiseMax = Math.max(1, Math.floor(ch * 0.005));
  const searchStart = Math.floor(cw * 0.25);
  const searchEnd = Math.floor(cw * 0.75);
  const minGapWidth = Math.max(4, Math.floor(cw * 0.015));

  let bestStart = -1;
  let bestEnd = -1;
  let bestScore = -1;
  let runStart = -1;

  const commitRun = (rs: number, re: number) => {
    const gw = re - rs + 1;
    if (gw < minGapWidth) return;
    const mid = (rs + re) / 2;
    const distFromCenter = Math.abs(mid - cw * 0.5) / cw;
    const score = gw * (1 - distFromCenter * 0.8);
    if (score > bestScore) {
      bestScore = score;
      bestStart = rs;
      bestEnd = re;
    }
  };

  for (let i = searchStart; i <= searchEnd; i++) {
    if (colCounts[i] <= gapNoiseMax) {
      if (runStart < 0) runStart = i;
    } else if (runStart >= 0) {
      commitRun(runStart, i - 1);
      runStart = -1;
    }
  }
  if (runStart >= 0) commitRun(runStart, searchEnd);
  if (bestStart < 0) return null;

  // Kiểm tra 2 nửa trái/phải có đều là vật thể đầy đặn (tránh tách nhầm chấm rác nhỏ)
  const measureRegion = (x0: number, x1: number) => {
    let rMinX = x1;
    let rMaxX = x0 - 1;
    let rMinY = maxY;
    let rMaxY = minY - 1;
    let px = 0;
    for (let y = minY; y <= maxY; y++) {
      for (let x = x0; x <= x1; x++) {
        if (data[(y * w + x) * 4 + 3] > 25) {
          px++;
          if (x < rMinX) rMinX = x;
          if (x > rMaxX) rMaxX = x;
          if (y < rMinY) rMinY = y;
          if (y > rMaxY) rMaxY = y;
        }
      }
    }
    return {
      px,
      w: rMaxX >= rMinX ? rMaxX - rMinX + 1 : 0,
      h: rMaxY >= rMinY ? rMaxY - rMinY + 1 : 0,
    };
  };

  const leftM = measureRegion(minX, minX + bestStart - 1);
  const rightM = measureRegion(minX + bestEnd + 1, maxX);
  if (leftM.w < cw * 0.2 || rightM.w < cw * 0.2) return null;
  if (leftM.h < ch * 0.4 || rightM.h < ch * 0.4) return null;
  if (Math.min(leftM.px, rightM.px) / Math.max(1, Math.max(leftM.px, rightM.px)) < 0.25) return null;

  const splitOffset = Math.floor((bestStart + bestEnd) / 2);
  const leftW = Math.max(1, splitOffset);
  const rightW = Math.max(1, cw - splitOffset);

  const [leftPng, rightPng] = await Promise.all([
    sharp(data, { raw: { width: w, height: h, channels: 4 } })
      .extract({ left: minX, top: minY, width: leftW, height: ch })
      .png()
      .toBuffer(),
    sharp(data, { raw: { width: w, height: h, channels: 4 } })
      .extract({ left: minX + splitOffset, top: minY, width: rightW, height: ch })
      .png()
      .toBuffer(),
  ]);
  return [leftPng, rightPng];
}

/** Tách ảnh ghép ngang 1x2: ưu tiên cắt đúng rãnh trống giữa 2 vật thể, không thấy rãnh mới cắt đôi w/2 */
export async function splitHorizontalPair(
  input: Buffer,
  removeBg = true,
): Promise<{ pair: [Buffer, Buffer]; bgAlreadyRemoved: boolean }> {
  const smart = await detectAndSplitSideBySide(input, removeBg);
  if (smart) {
    return { pair: smart, bgAlreadyRemoved: removeBg };
  }
  const normalized = await sharp(input).rotate().ensureAlpha().png().toBuffer({ resolveWithObject: true });
  const w = normalized.info.width;
  const h = normalized.info.height;
  if (w < 8 || h < 4) throw new Error("Ảnh quá nhỏ để tách 2 góc");
  const hw = Math.floor(w / 2);
  const mx = Math.floor(w * 0.01);
  const my = Math.floor(h * 0.01);
  const left = await sharp(normalized.data)
    .extract({ left: mx, top: my, width: Math.max(1, hw - mx * 2), height: Math.max(1, h - my * 2) })
    .png()
    .toBuffer();
  const right = await sharp(normalized.data)
    .extract({ left: hw + mx, top: my, width: Math.max(1, w - hw - mx * 2), height: Math.max(1, h - my * 2) })
    .png()
    .toBuffer();
  return { pair: [left, right], bgAlreadyRemoved: false };
}

export async function readCurrentSpriteBuffer(
  itemId: string,
  side: FurnitureSpriteSide,
  overrides: FurnitureSpriteOverrides,
): Promise<Buffer | null> {
  const ov = overrides[itemId];
  const customKey = side === "front" ? ov?.front : ov?.back;
  if (customKey) {
    const buf = await getFile(customKey);
    if (buf) return buf;
  }
  const hidden = side === "front" ? ov?.hideFront : ov?.hideBack;
  if (hidden) return null;

  const fileName = side === "front" ? `${itemId}.webp` : `${itemId}_back.webp`;
  try {
    return await readFile(path.join(/* turbopackIgnore: true */ STATIC_SPRITES_DIR, path.basename(fileName)));
  } catch {
    return null;
  }
}

export async function safeDeleteSpriteKey(key?: string) {
  if (!key || !GAME_SPRITE_KEY_RE.test(key)) return;
  await deleteFile(key).catch(() => {});
}

export async function saveProcessedSprite(itemId: string, side: FurnitureSpriteSide, webpBuf: Buffer): Promise<string> {
  const key = makeSpriteStorageKey(itemId, side);
  await putFile(key, webpBuf);
  return key;
}


export async function getCustomPrompts(): Promise<Record<string, string>> {
  try {
    const row = await db.setting.findUnique({ where: { key: PROMPTS_SETTING_KEY } });
    if (!row?.value) return {};
    const parsed = JSON.parse(row.value) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim()) out[k] = v.trim().slice(0, 2500);
    }
    return out;
  } catch (e) {
    console.error("getCustomPrompts:", e);
    return {};
  }
}

export async function saveCustomPrompt(itemId: string, prompt: string | null): Promise<Record<string, string>> {
  const cleanId = itemId.trim().slice(0, 80);
  if (!cleanId) throw new Error("Thiếu mã vật phẩm");
  const current = await getCustomPrompts();
  if (!prompt || !prompt.trim()) {
    delete current[cleanId];
  } else {
    current[cleanId] = prompt.trim().slice(0, 2500);
  }
  if (Object.keys(current).length === 0) {
    await db.setting.deleteMany({ where: { key: PROMPTS_SETTING_KEY } });
  } else {
    const value = JSON.stringify(current);
    await db.setting.upsert({
      where: { key: PROMPTS_SETTING_KEY },
      create: { key: PROMPTS_SETTING_KEY, value },
      update: { value },
    });
  }
  return current;
}
