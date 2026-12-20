import { NextResponse } from "next/server";
import sharp from "sharp";
import { EXTERIOR_ITEMS, FLOOR_TILES } from "@/game/data/exterior";
import { FARM_SPRITE_IDS } from "@/game/data/farm";
import { POND_SPRITE_IDS } from "@/game/data/pond";
import { FURNITURE } from "@/game/data/furniture";
import { getCurrentUser } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import {
  detectAndSplitSideBySide,
  ensureCustomCatalogLoaded,
  getFurnitureSpriteOverrides,
  processFurnitureSpriteImage,
  readCurrentSpriteBuffer,
  safeDeleteSpriteKey,
  saveFurnitureSpriteOverrides,
  saveProcessedSprite,
  splitHorizontalPair,
} from "@/lib/game-sprites";
import {
  CHAR_SPRITE_ID_RE,
  CUSTOM_OUTFIT_PART_RE,
  furnitureNeedsBackView,
  type FurnitureSpriteSide,
} from "@/lib/game-sprites-shared";
import { StorageError } from "@/lib/storage";

const ALLOWED_TYPES = new Set(["image/png", "image/webp", "image/jpeg", "image/jpg", "image/avif"]);
const MAX_BYTES = 15 * 1024 * 1024;

async function assertAdmin() {
  const user = await getCurrentUser();
  if (!user || !hasPermission(user, "decor:manage")) return null;
  return user;
}

function isAllowedItem(itemId: string): boolean {
  if (itemId === "door") return false;
  return Boolean(
    FURNITURE[itemId] ||
      EXTERIOR_ITEMS[itemId] ||
      FLOOR_TILES[itemId] ||
      CHAR_SPRITE_ID_RE.test(itemId) ||
      CUSTOM_OUTFIT_PART_RE.test(itemId) ||
      FARM_SPRITE_IDS.has(itemId) ||
      POND_SPRITE_IDS.has(itemId),
  );
}

function errJson(e: unknown) {
  console.error("admin furniture-sprites:", e);
  const msg = e instanceof StorageError ? e.message : e instanceof Error ? e.message : "Lỗi xử lý ảnh";
  return NextResponse.json({ error: msg }, { status: 500 });
}

export async function GET() {
  if (!(await assertAdmin())) return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  await ensureCustomCatalogLoaded(true);
  const overrides = await getFurnitureSpriteOverrides();
  return NextResponse.json({ overrides }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  if (!(await assertAdmin())) return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  try {
    await ensureCustomCatalogLoaded(true);
    const form = await request.formData();
    const itemId = String(form.get("itemId") ?? "").trim();
    const side = String(form.get("side") ?? "front") as FurnitureSpriteSide | "pair";
    const file = form.get("file");
    const removeBg = String(form.get("removeBg") ?? "true") !== "false";
    const autoOrientReq = String(form.get("autoOrient") ?? "true") !== "false";
    const autoSplitReq = String(form.get("autoSplit") ?? "true") !== "false";
    const flipH = String(form.get("flipH") ?? "false") === "true";

    if (!isAllowedItem(itemId)) {
      return NextResponse.json({ error: "Mã vật phẩm không hợp lệ" }, { status: 400 });
    }
    if (!["front", "back", "pair"].includes(side)) {
      return NextResponse.json({ error: "Góc ảnh không hợp lệ" }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Thiếu tệp ảnh" }, { status: 400 });
    }
    if (file.size === 0 || file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Ảnh phải nhỏ hơn 15MB" }, { status: 400 });
    }
    if (file.type && !ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json({ error: "Chỉ hỗ trợ ảnh PNG, WebP, JPG, AVIF" }, { status: 400 });
    }

    const inputBuf = Buffer.from(await file.arrayBuffer());
    const furnDef = FURNITURE[itemId];
    const autoOrient2x1 = Boolean(autoOrientReq && furnDef && furnDef.mount !== "wall" && furnDef.w !== furnDef.h);
    const supportsTwoAngles = Boolean(furnDef && furnitureNeedsBackView(furnDef));
    const overrides = await getFurnitureSpriteOverrides();
    const entry = { ...(overrides[itemId] ?? {}) };

    const savePair = async (leftRaw: Buffer, rightRaw: Buffer, needRemoveBgOnHalves: boolean, autoSplit: boolean) => {
      const [frontBuf, backBuf] = await Promise.all([
        processFurnitureSpriteImage(leftRaw, { removeBg: needRemoveBgOnHalves, autoOrient2x1, flipH }),
        processFurnitureSpriteImage(rightRaw, { removeBg: needRemoveBgOnHalves, autoOrient2x1, flipH }),
      ]);
      const oldFront = entry.front;
      const oldBack = entry.back;
      entry.front = await saveProcessedSprite(itemId, "front", frontBuf);
      entry.back = await saveProcessedSprite(itemId, "back", backBuf);
      delete entry.hideFront;
      delete entry.hideBack;
      overrides[itemId] = entry;
      const saved = await saveFurnitureSpriteOverrides(overrides);
      await Promise.all([safeDeleteSpriteKey(oldFront), safeDeleteSpriteKey(oldBack)]);
      return NextResponse.json({ ok: true, autoSplit, overrides: saved });
    };

    if (side === "pair") {
      const { pair, bgAlreadyRemoved } = await splitHorizontalPair(inputBuf, removeBg);
      return savePair(pair[0], pair[1], removeBg && !bgAlreadyRemoved, false);
    }

    // Tự nhận biết ảnh ghép 2 góc khi Admin kéo thả thẳng vào ô Mặt trước / Mặt sau
    if (autoSplitReq && supportsTwoAngles) {
      const detected = await detectAndSplitSideBySide(inputBuf, removeBg);
      if (detected) {
        return savePair(detected[0], detected[1], false, true);
      }
    }

    const processed = await processFurnitureSpriteImage(inputBuf, { removeBg, autoOrient2x1, flipH });
    const oldKey = side === "front" ? entry.front : entry.back;
    const newKey = await saveProcessedSprite(itemId, side, processed);
    if (side === "front") {
      entry.front = newKey;
      delete entry.hideFront;
    } else {
      entry.back = newKey;
      delete entry.hideBack;
    }
    overrides[itemId] = entry;
    const saved = await saveFurnitureSpriteOverrides(overrides);
    await safeDeleteSpriteKey(oldKey);
    return NextResponse.json({ ok: true, autoSplit: false, overrides: saved });
  } catch (e) {
    return errJson(e);
  }
}

export async function PATCH(request: Request) {
  if (!(await assertAdmin())) return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  try {
    await ensureCustomCatalogLoaded(true);
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action ?? "");
    const overrides = await getFurnitureSpriteOverrides();

    if (action === "splitExisting") {
      const itemId = String(body.itemId ?? "");
      const side = (body.side === "back" ? "back" : "front") as FurnitureSpriteSide;
      const autoOrientReq = body.autoOrient !== false;
      const furnDef = FURNITURE[itemId];
      if (!furnDef || !furnitureNeedsBackView(furnDef)) {
        return NextResponse.json({ error: "Món này không dùng chế độ 2 góc" }, { status: 400 });
      }
      const curBuf = await readCurrentSpriteBuffer(itemId, side, overrides);
      if (!curBuf) return NextResponse.json({ error: "Chưa có ảnh để tách đôi" }, { status: 400 });

      const { pair, bgAlreadyRemoved } = await splitHorizontalPair(curBuf, true);
      const autoOrient2x1 = Boolean(autoOrientReq && furnDef.mount !== "wall" && furnDef.w !== furnDef.h);
      const [frontBuf, backBuf] = await Promise.all([
        processFurnitureSpriteImage(pair[0], { removeBg: !bgAlreadyRemoved, autoOrient2x1, flipH: false }),
        processFurnitureSpriteImage(pair[1], { removeBg: !bgAlreadyRemoved, autoOrient2x1, flipH: false }),
      ]);
      const entry = { ...(overrides[itemId] ?? {}) };
      const oldFront = entry.front;
      const oldBack = entry.back;
      entry.front = await saveProcessedSprite(itemId, "front", frontBuf);
      entry.back = await saveProcessedSprite(itemId, "back", backBuf);
      delete entry.hideFront;
      delete entry.hideBack;
      overrides[itemId] = entry;
      const saved = await saveFurnitureSpriteOverrides(overrides);
      await Promise.all([safeDeleteSpriteKey(oldFront), safeDeleteSpriteKey(oldBack)]);
      return NextResponse.json({ ok: true, overrides: saved });
    }

    if (action === "flip") {
      const itemId = String(body.itemId ?? "");
      const side = (body.side === "back" ? "back" : "front") as FurnitureSpriteSide;
      if (!isAllowedItem(itemId)) return NextResponse.json({ error: "Không tìm thấy vật phẩm" }, { status: 400 });
      const curBuf = await readCurrentSpriteBuffer(itemId, side, overrides);
      if (!curBuf) return NextResponse.json({ error: "Món này chưa có ảnh để lật" }, { status: 400 });
      const flipped = await sharp(curBuf).flop().webp({ quality: 92 }).toBuffer();
      const entry = { ...(overrides[itemId] ?? {}) };
      const oldKey = side === "front" ? entry.front : entry.back;
      const newKey = await saveProcessedSprite(itemId, side, flipped);
      if (side === "front") {
        entry.front = newKey;
        delete entry.hideFront;
      } else {
        entry.back = newKey;
        delete entry.hideBack;
      }
      overrides[itemId] = entry;
      const saved = await saveFurnitureSpriteOverrides(overrides);
      await safeDeleteSpriteKey(oldKey);
      return NextResponse.json({ ok: true, overrides: saved });
    }

    if (action === "swapSides") {
      const itemId = String(body.itemId ?? "");
      if (!isAllowedItem(itemId)) return NextResponse.json({ error: "Không tìm thấy vật phẩm" }, { status: 400 });
      const [bufF, bufB] = await Promise.all([
        readCurrentSpriteBuffer(itemId, "front", overrides),
        readCurrentSpriteBuffer(itemId, "back", overrides),
      ]);
      if (!bufF && !bufB) return NextResponse.json({ error: "Chưa có ảnh để đổi" }, { status: 400 });
      const entry = { ...(overrides[itemId] ?? {}) };
      const oldFront = entry.front;
      const oldBack = entry.back;
      if (bufB) {
        entry.front = await saveProcessedSprite(itemId, "front", await sharp(bufB).webp({ quality: 92 }).toBuffer());
        delete entry.hideFront;
      } else {
        delete entry.front;
        entry.hideFront = true;
      }
      if (bufF) {
        entry.back = await saveProcessedSprite(itemId, "back", await sharp(bufF).webp({ quality: 92 }).toBuffer());
        delete entry.hideBack;
      } else {
        delete entry.back;
        entry.hideBack = true;
      }
      overrides[itemId] = entry;
      const saved = await saveFurnitureSpriteOverrides(overrides);
      await Promise.all([safeDeleteSpriteKey(oldFront), safeDeleteSpriteKey(oldBack)]);
      return NextResponse.json({ ok: true, overrides: saved });
    }

    if (action === "swapItems") {
      const itemA = String(body.itemA ?? "");
      const itemB = String(body.itemB ?? "");
      const side = (body.side === "back" ? "back" : "front") as FurnitureSpriteSide;
      if (!isAllowedItem(itemA) || !isAllowedItem(itemB) || itemA === itemB) {
        return NextResponse.json({ error: "Cần chọn 2 món khác nhau" }, { status: 400 });
      }
      const [bufA, bufB] = await Promise.all([
        readCurrentSpriteBuffer(itemA, side, overrides),
        readCurrentSpriteBuffer(itemB, side, overrides),
      ]);
      if (!bufA && !bufB) return NextResponse.json({ error: "Cả 2 món đều chưa có ảnh" }, { status: 400 });

      const eA = { ...(overrides[itemA] ?? {}) };
      const eB = { ...(overrides[itemB] ?? {}) };
      const oldA = side === "front" ? eA.front : eA.back;
      const oldB = side === "front" ? eB.front : eB.back;

      const applyBuf = async (id: string, entry: typeof eA, buf: Buffer | null) => {
        if (buf) {
          const key = await saveProcessedSprite(id, side, await sharp(buf).webp({ quality: 92 }).toBuffer());
          if (side === "front") {
            entry.front = key;
            delete entry.hideFront;
          } else {
            entry.back = key;
            delete entry.hideBack;
          }
        } else if (side === "front") {
          delete entry.front;
          entry.hideFront = true;
        } else {
          delete entry.back;
          entry.hideBack = true;
        }
      };

      await Promise.all([applyBuf(itemA, eA, bufB), applyBuf(itemB, eB, bufA)]);
      overrides[itemA] = eA;
      overrides[itemB] = eB;
      const saved = await saveFurnitureSpriteOverrides(overrides);
      await Promise.all([safeDeleteSpriteKey(oldA), safeDeleteSpriteKey(oldB)]);
      return NextResponse.json({ ok: true, overrides: saved });
    }

    if (action === "hide") {
      const itemId = String(body.itemId ?? "");
      const side = (body.side === "back" ? "back" : "front") as FurnitureSpriteSide;
      if (!isAllowedItem(itemId)) return NextResponse.json({ error: "Không tìm thấy vật phẩm" }, { status: 400 });
      const entry = { ...(overrides[itemId] ?? {}) };
      const oldKey = side === "front" ? entry.front : entry.back;
      if (side === "front") {
        delete entry.front;
        entry.hideFront = true;
      } else {
        delete entry.back;
        entry.hideBack = true;
      }
      overrides[itemId] = entry;
      const saved = await saveFurnitureSpriteOverrides(overrides);
      await safeDeleteSpriteKey(oldKey);
      return NextResponse.json({ ok: true, overrides: saved });
    }

    return NextResponse.json({ error: "Hành động không hợp lệ" }, { status: 400 });
  } catch (e) {
    return errJson(e);
  }
}

export async function DELETE(request: Request) {
  if (!(await assertAdmin())) return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  try {
    await ensureCustomCatalogLoaded(true);
    const body = (await request.json()) as { itemId?: string; side?: FurnitureSpriteSide | "both" };
    const itemId = String(body.itemId ?? "");
    const side = body.side ?? "both";
    if (!isAllowedItem(itemId)) return NextResponse.json({ error: "Không tìm thấy vật phẩm" }, { status: 400 });

    const overrides = await getFurnitureSpriteOverrides();
    const entry = { ...(overrides[itemId] ?? {}) };
    const toDelete: (string | undefined)[] = [];

    if (side === "front" || side === "both") {
      toDelete.push(entry.front);
      delete entry.front;
      delete entry.hideFront;
    }
    if (side === "back" || side === "both") {
      toDelete.push(entry.back);
      delete entry.back;
      delete entry.hideBack;
    }
    if (!entry.front && !entry.back && !entry.hideFront && !entry.hideBack) {
      delete overrides[itemId];
    } else {
      overrides[itemId] = entry;
    }
    const saved = await saveFurnitureSpriteOverrides(overrides);
    await Promise.all(toDelete.map((k) => safeDeleteSpriteKey(k)));
    return NextResponse.json({ ok: true, overrides: saved });
  } catch (e) {
    return errJson(e);
  }
}
