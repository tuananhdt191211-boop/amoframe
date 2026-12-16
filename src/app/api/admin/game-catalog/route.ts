import { NextResponse } from "next/server";
import { z } from "zod";
import { isBaseExteriorId, isBaseFloorTileId } from "@/game/data/exterior";
import { isBaseFurnitureId } from "@/game/data/furniture";
import type { ExteriorItemDef, FloorTileDef, FurnitureDef } from "@/game/data/types";
import { getCurrentUser } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import {
  ensureCustomCatalogLoaded,
  getFurnitureSpriteOverrides,
  safeDeleteSpriteKey,
  saveCustomGameCatalog,
  saveFurnitureSpriteOverrides,
} from "@/lib/game-sprites";
import { customOutfitPartKey, type CustomOutfitDef } from "@/lib/game-sprites-shared";

const ID_RE = /^[a-z][a-z0-9_]{1,35}$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

const furnitureSchema = z.object({
  kindType: z.literal("furniture"),
  id: z.string().regex(ID_RE, "ID chỉ gồm chữ thường, số và dấu _ (2–36 ký tự, bắt đầu bằng chữ)"),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(180).default(""),
  kind: z.enum(["stove", "counter", "table", "chair", "trash", "rest", "stage", "decor"]),
  style: z.enum([
    "stove", "stove_pro", "counter", "table_square", "table_round", "table_long",
    "chair", "chair_cushion", "chair_vip", "trash", "plant", "lamp", "painting", "window",
    "toilet", "lounge", "mat", "jukebox", "lantern", "aquarium", "trophy", "fountain",
    "peach_tree", "stage_vip", "stair", "divider", "fence", "pillar", "bookshelf",
    "fireplace", "fridge", "sofa_booth", "hedge", "palm",
  ]),
  collection: z.string().max(30).optional(),
  tier: z.enum(["common", "fine", "luxury", "royal"]).optional(),
  mount: z.enum(["floor", "wall"]).default("floor"),
  w: z.number().int().min(1).max(2),
  h: z.number().int().min(1).max(2),
  price: z.number().int().min(0).max(9_999_999).default(100),
  gemPrice: z.number().int().min(0).max(99_999).optional(),
  unlockLevel: z.number().int().min(1).max(150).default(1),
  decorBonus: z.number().int().min(0).max(500).optional(),
  patienceBonus: z.number().int().min(0).max(120).optional(),
  restEnergy: z.number().int().min(0).max(100).optional(),
  cookSpeed: z.number().min(0.2).max(1.5).optional(),
  capacity: z.number().int().min(1).max(8).optional(),
  colors: z.object({ main: z.string().regex(HEX_RE), top: z.string().regex(HEX_RE), accent: z.string().regex(HEX_RE) }),
});

const exteriorSchema = z.object({
  kindType: z.literal("exterior"),
  id: z.string().regex(ID_RE, "ID chỉ gồm chữ thường, số và dấu _"),
  slot: z.enum(["roof", "wall", "sign", "door", "awning", "light"]),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(180).default(""),
  price: z.number().int().min(0).max(9_999_999).default(200),
  gemPrice: z.number().int().min(0).max(99_999).optional(),
  unlockLevel: z.number().int().min(1).max(150).default(1),
  decorBonus: z.number().int().min(0).max(500).default(5),
  colors: z.object({ main: z.string().regex(HEX_RE), top: z.string().regex(HEX_RE), accent: z.string().regex(HEX_RE) }),
});

const floorTileSchema = z.object({
  kindType: z.literal("floorTile"),
  id: z.string().regex(ID_RE, "ID chỉ gồm chữ thường, số và dấu _"),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(180).default(""),
  pattern: z.enum(["flower", "plank", "checker", "marble", "terracotta", "carpet", "star", "water"]),
  price: z.number().int().min(0).max(9_999_999).default(15),
  unlockLevel: z.number().int().min(1).max(150).default(1),
  walkable: z.boolean().default(true),
  colors: z.object({ a: z.string().regex(HEX_RE), b: z.string().regex(HEX_RE), line: z.string().regex(HEX_RE) }),
});

const outfitSchema = z.object({
  kindType: z.literal("outfit"),
  id: z.string().regex(ID_RE, "ID chỉ gồm chữ thường, số và dấu _"),
  name: z.string().trim().min(2).max(40),
  description: z.string().trim().max(160).default(""),
  roleHint: z.enum(["ALL", "CHEF", "WAITER", "CLEANER", "ENTERTAINER"]).default("ALL"),
  color: z.string().regex(HEX_RE),
  accent: z.string().regex(HEX_RE),
});

const upsertSchema = z.discriminatedUnion("kindType", [furnitureSchema, exteriorSchema, floorTileSchema, outfitSchema]);

async function assertAdmin() {
  const user = await getCurrentUser();
  if (!user || !hasPermission(user, "decor:manage")) return null;
  return user;
}

export async function GET() {
  if (!(await assertAdmin())) return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  const [catalog, overrides] = await Promise.all([ensureCustomCatalogLoaded(true), getFurnitureSpriteOverrides()]);
  return NextResponse.json({ catalog, overrides }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  if (!(await assertAdmin())) return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  try {
    const raw = await request.json();
    const parsed = upsertSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ" }, { status: 400 });
    }
    const data = parsed.data;
    const cat = await ensureCustomCatalogLoaded(true);
    const next = {
      furniture: [...cat.furniture],
      exterior: [...cat.exterior],
      floorTiles: [...cat.floorTiles],
      outfits: [...cat.outfits],
    };

    if (data.kindType === "furniture") {
      if (isBaseFurnitureId(data.id)) {
        return NextResponse.json({ error: `Mã "${data.id}" trùng với món mặc định trong game` }, { status: 400 });
      }
      const isGem = Boolean(data.gemPrice && data.gemPrice > 0);
      const def: FurnitureDef = {
        id: data.id,
        name: data.name,
        description: data.description || "Vật trang trí tùy chỉnh.",
        kind: data.kind,
        style: data.style,
        ...(data.collection && data.collection !== "base" ? { collection: data.collection } : {}),
        ...(data.tier ? { tier: data.tier } : {}),
        price: isGem ? 0 : data.price,
        ...(isGem ? { gemPrice: data.gemPrice } : {}),
        unlockLevel: data.unlockLevel,
        w: data.mount === "wall" ? 1 : data.w,
        h: data.mount === "wall" ? 1 : data.h,
        colors: data.colors,
        buyable: true,
        sellable: !isGem,
        ...(data.mount === "wall" ? { mount: "wall" } : {}),
        ...(data.decorBonus ? { decorBonus: data.decorBonus } : {}),
        ...(data.patienceBonus ? { patienceBonus: data.patienceBonus } : {}),
        ...(data.restEnergy ? { restEnergy: data.restEnergy } : {}),
        ...(data.cookSpeed ? { cookSpeed: data.cookSpeed } : {}),
        ...(data.capacity ? { capacity: data.capacity } : {}),
      };
      const idx = next.furniture.findIndex((x) => x.id === def.id);
      if (idx >= 0) next.furniture[idx] = def;
      else next.furniture.unshift(def);
    } else if (data.kindType === "exterior") {
      if (isBaseExteriorId(data.id)) {
        return NextResponse.json({ error: `Mã "${data.id}" trùng với mẫu mặt tiền mặc định` }, { status: 400 });
      }
      const isGem = Boolean(data.gemPrice && data.gemPrice > 0);
      const def: ExteriorItemDef = {
        id: data.id,
        slot: data.slot,
        name: data.name,
        description: data.description || "Mẫu mặt tiền tùy chỉnh.",
        price: isGem ? 0 : data.price,
        ...(isGem ? { gemPrice: data.gemPrice } : {}),
        unlockLevel: data.unlockLevel,
        decorBonus: data.decorBonus,
        colors: data.colors,
      };
      const idx = next.exterior.findIndex((x) => x.id === def.id);
      if (idx >= 0) next.exterior[idx] = def;
      else next.exterior.unshift(def);
    } else if (data.kindType === "floorTile") {
      if (isBaseFloorTileId(data.id)) {
        return NextResponse.json({ error: `Mã "${data.id}" trùng với mẫu gạch mặc định` }, { status: 400 });
      }
      const def: FloorTileDef = {
        id: data.id,
        name: data.name,
        description: data.description || "Mẫu gạch lát sàn tùy chỉnh.",
        pattern: data.pattern,
        price: data.price,
        unlockLevel: data.unlockLevel,
        walkable: data.walkable,
        colors: data.colors,
      };
      const idx = next.floorTiles.findIndex((x) => x.id === def.id);
      if (idx >= 0) next.floorTiles[idx] = def;
      else next.floorTiles.unshift(def);
    } else {
      const def: CustomOutfitDef = {
        id: data.id,
        name: data.name,
        description: data.description || "Bộ trang phục nhân viên tùy chỉnh.",
        roleHint: data.roleHint,
        color: data.color,
        accent: data.accent,
      };
      const idx = next.outfits.findIndex((x) => x.id === def.id);
      if (idx >= 0) next.outfits[idx] = def;
      else next.outfits.unshift(def);
    }

    const saved = await saveCustomGameCatalog(next);
    return NextResponse.json({ ok: true, catalog: saved });
  } catch (e) {
    console.error("admin game-catalog POST:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Lỗi lưu danh mục" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!(await assertAdmin())) return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  try {
    const body = (await request.json()) as { kindType?: string; id?: string };
    const kindType = String(body.kindType ?? "");
    const id = String(body.id ?? "");
    const cat = await ensureCustomCatalogLoaded(true);
    const next = {
      furniture: [...cat.furniture],
      exterior: [...cat.exterior],
      floorTiles: [...cat.floorTiles],
      outfits: [...cat.outfits],
    };

    const keysToClean: string[] = [];
    if (kindType === "furniture") {
      next.furniture = next.furniture.filter((x) => x.id !== id);
      keysToClean.push(id);
    } else if (kindType === "exterior") {
      next.exterior = next.exterior.filter((x) => x.id !== id);
      keysToClean.push(id);
    } else if (kindType === "floorTile") {
      next.floorTiles = next.floorTiles.filter((x) => x.id !== id);
      keysToClean.push(id);
    } else if (kindType === "outfit") {
      next.outfits = next.outfits.filter((x) => x.id !== id);
      keysToClean.push(
        customOutfitPartKey(id, "outfit"),
        customOutfitPartKey(id, "hair"),
        customOutfitPartKey(id, "shoe_l"),
        customOutfitPartKey(id, "shoe_r"),
      );
    } else {
      return NextResponse.json({ error: "Loại không hợp lệ" }, { status: 400 });
    }

    const savedCatalog = await saveCustomGameCatalog(next);
    const overrides = await getFurnitureSpriteOverrides();
    const fileKeys: (string | undefined)[] = [];
    for (const k of keysToClean) {
      if (overrides[k]) {
        fileKeys.push(overrides[k].front, overrides[k].back);
        delete overrides[k];
      }
    }
    const savedOverrides = await saveFurnitureSpriteOverrides(overrides);
    await Promise.all(fileKeys.map((fk) => safeDeleteSpriteKey(fk)));

    return NextResponse.json({ ok: true, catalog: savedCatalog, overrides: savedOverrides });
  } catch (e) {
    console.error("admin game-catalog DELETE:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Lỗi xóa vật phẩm" }, { status: 500 });
  }
}
