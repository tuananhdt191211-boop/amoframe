import { Texture } from "pixi.js";
import { registerCustomExterior } from "../data/exterior";
import { registerCustomFurniture } from "../data/furniture";
import type {
  CustomGameCatalog,
  CustomOutfitDef,
  FurnitureSpriteOverrides,
  FurnitureSpriteSide,
} from "@/lib/game-sprites-shared";
import { dishSvg, svgDataUrl } from "../art/svg";

const SIZE = 128;
const cache = new Map<string, Texture | null>();
const missingSprites = new Set<string>();
const spriteListeners = new Map<string, Set<(tex: Texture) => void>>();

// AUTO-SYNC-SPRITES-START
export const SPRITE_ASSET_VERSION = "20261214103823";

/** Danh sách nội thất đã có ảnh 2D tách nền trong public/game/sprites/<id>.webp */
export const SPRITE_FURNITURE_IDS = new Set<string>([
  "bookshelf_wood",
  "chair_cushion",
  "chair_velvet",
  "chair_vip",
  "chair_wood",
  "counter_marble",
  "counter_vip",
  "counter_wood",
  "decor_aquarium",
  "decor_bonsai",
  "decor_fountain_mini",
  "decor_jukebox",
  "decor_lantern",
  "decor_neon_sign",
  "divider_shoji",
  "fence_wood_low",
  "fireplace_brick",
  "fountain_crystal",
  "fridge_drink_red",
  "hedge_outdoor",
  "lamp_stand",
  "painting_wall",
  "palm_pot",
  "peach_blossom_lucky",
  "pillar_stone",
  "plant_pot",
  "sofa_vip_booth",
  "staff_bed",
  "staff_lounge",
  "stage_idol_vip",
  "stair_wood",
  "statue_lucky_cat",
  "stove_basic",
  "stove_gold",
  "stove_pro",
  "table_marble",
  "table_round",
  "table_vip",
  "table_wood",
  "toilet_stall",
  "trash_bin",
  "trophy_golden_chef",
  "vip_bar_counter_gem",
  "vip_koi_pond_gem",
  "vip_piano_gem",
  "vip_wine_tower_gem",
  "w_viet_bookshelf",
  "w_viet_chair_vip",
  "w_viet_chair_wood",
  "w_viet_counter",
  "w_viet_counter_vip",
  "w_viet_fireplace",
  "w_viet_fridge",
  "w_viet_lounge",
  "w_viet_sofa_booth",
  "w_viet_stage_vip",
  "w_viet_stair",
  "w_viet_stove",
  "w_viet_stove_pro",
  "w_viet_trash",
  "window_wall",
]);

/** Danh sách nội thất có thêm góc mặt sau trong public/game/sprites/<id>_back.webp */
export const SPRITE_FURNITURE_BACK_IDS = new Set<string>([
  "bookshelf_wood",
  "chair_cushion",
  "chair_velvet",
  "chair_vip",
  "chair_wood",
  "counter_marble",
  "counter_vip",
  "counter_wood",
  "decor_jukebox",
  "fireplace_brick",
  "fridge_drink_red",
  "sofa_vip_booth",
  "staff_bed",
  "staff_lounge",
  "stage_idol_vip",
  "stair_wood",
  "stove_basic",
  "stove_gold",
  "stove_pro",
  "toilet_stall",
  "trash_bin",
  "vip_bar_counter_gem",
  "vip_piano_gem",
  "vip_wine_tower_gem",
  "w_viet_bookshelf",
  "w_viet_chair_vip",
  "w_viet_chair_wood",
  "w_viet_counter",
  "w_viet_counter_vip",
  "w_viet_fireplace",
  "w_viet_fridge",
  "w_viet_lounge",
  "w_viet_sofa_booth",
  "w_viet_stage_vip",
  "w_viet_stair",
  "w_viet_stove",
  "w_viet_stove_pro",
  "w_viet_trash",
]);
// AUTO-SYNC-SPRITES-END

let spriteOverrides: FurnitureSpriteOverrides = {};
let customOutfitsList: CustomOutfitDef[] = [];
let customOutfitsMap: Record<string, CustomOutfitDef> = {};
let overrideVersion = 0;
const overrideSubs = new Set<() => void>();

function notifyOverrideSubs() {
  overrideVersion += 1;
  for (const cb of overrideSubs) cb();
}

export function setFurnitureSpriteOverrides(next: FurnitureSpriteOverrides) {
  spriteOverrides = next ?? {};
  for (const key of [...cache.keys()]) {
    if (key.startsWith("spr:")) {
      cache.delete(key);
    }
  }
  missingSprites.clear();
  notifyOverrideSubs();
}

export function applyCustomGameCatalog(catalog: CustomGameCatalog | null | undefined) {
  if (!catalog) return;
  registerCustomFurniture(catalog.furniture ?? []);
  registerCustomExterior(catalog.exterior ?? [], catalog.floorTiles ?? []);
  customOutfitsList = [...(catalog.outfits ?? [])];
  customOutfitsMap = Object.fromEntries(customOutfitsList.map((o) => [o.id, o]));
  notifyOverrideSubs();
}

export function getCustomOutfits(): readonly CustomOutfitDef[] {
  return customOutfitsList;
}

export function getCustomOutfit(id?: string): CustomOutfitDef | undefined {
  return id ? customOutfitsMap[id] : undefined;
}

export function getSpriteOverridesVersion(): number {
  return overrideVersion;
}

export function subscribeSpriteOverrides(cb: () => void): () => void {
  overrideSubs.add(cb);
  return () => {
    overrideSubs.delete(cb);
  };
}

export function characterSpriteUrl(id: string): string | null {
  const ov = spriteOverrides[id];
  if (ov?.front) return `/media/${ov.front}`;
  if (id.startsWith("char_co_")) return null;
  if (id.startsWith("char_")) return `/game/sprites/${id}.webp?v=${SPRITE_ASSET_VERSION}`;
  return null;
}

export function hasCharacterSprite(id: string): boolean {
  return characterSpriteUrl(id) !== null;
}

export function furnitureSpriteUrl(itemId: string, side: FurnitureSpriteSide = "front"): string | null {
  if (itemId === "door") return null;
  const ov = spriteOverrides[itemId];
  if (side === "front") {
    if (ov?.front) return `/media/${ov.front}`;
    if (ov?.hideFront) return null;
    if (SPRITE_FURNITURE_IDS.has(itemId)) return `/game/sprites/${itemId}.webp?v=${SPRITE_ASSET_VERSION}`;
    return null;
  }
  if (ov?.back) return `/media/${ov.back}`;
  if (ov?.hideBack) return null;
  if (SPRITE_FURNITURE_BACK_IDS.has(itemId)) return `/game/sprites/${itemId}_back.webp?v=${SPRITE_ASSET_VERSION}`;
  return null;
}

export function hasFurnitureSprite(itemId: string): boolean {
  return furnitureSpriteUrl(itemId, "front") !== null;
}

export function hasFurnitureBackSprite(itemId: string): boolean {
  return furnitureSpriteUrl(itemId, "back") !== null;
}

function resolveSpriteAssetUrl(id: string): string | null {
  if (id.startsWith("char_")) {
    return characterSpriteUrl(id);
  }
  if (id.endsWith("_back")) {
    return furnitureSpriteUrl(id.slice(0, -5), "back");
  }
  return furnitureSpriteUrl(id, "front");
}

function loadSvg(key: string, svg: string) {
  cache.set(key, null);
  const img = new Image();
  img.decoding = "async";
  img.onload = () => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = SIZE;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, SIZE, SIZE);
    cache.set(key, Texture.from(cv));
  };
  img.src = svgDataUrl(svg);
}

function loadDishAsset(key: string, id: string) {
  cache.set(key, null);
  const img = new Image();
  img.decoding = "async";
  img.onload = () => {
    cache.set(key, Texture.from(img));
  };
  img.onerror = () => {
    loadSvg(key, dishSvg(id, SIZE));
  };
  img.src = `/game/sprites/dishes/${id}.webp`;
}

export function dishTexture(id: string): Texture | null {
  const key = `dish:${id}`;
  if (!cache.has(key)) loadDishAsset(key, id);
  return cache.get(key) ?? null;
}

export function preloadDishTextures(ids: readonly string[]) {
  for (const id of ids) dishTexture(id);
}

export function spriteTexture(id: string, onLoad?: (tex: Texture) => void): Texture | null {
  const src = resolveSpriteAssetUrl(id);
  if (!src) return null;
  if (missingSprites.has(src)) return null;
  const key = `spr:${id}:${src}`;
  const existing = cache.get(key);
  if (existing) return existing;

  if (onLoad) {
    let set = spriteListeners.get(key);
    if (!set) {
      set = new Set();
      spriteListeners.set(key, set);
    }
    set.add(onLoad);
  }

  if (!cache.has(key)) {
    cache.set(key, null);
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      const tex = Texture.from(img);
      cache.set(key, tex);
      const cbs = spriteListeners.get(key);
      if (cbs) {
        spriteListeners.delete(key);
        for (const cb of cbs) cb(tex);
      }
    };
    img.onerror = () => {
      missingSprites.add(src);
      cache.delete(key);
      spriteListeners.delete(key);
    };
    img.src = src;
  }
  return null;
}
