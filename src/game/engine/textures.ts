import { Texture } from "pixi.js";
import { dishSvg, svgDataUrl } from "../art/svg";

/**
 * Texture cache cho ảnh món ăn tách nền (public/game/sprites/dishes/<id>.webp),
 * minh họa SVG dự phòng, và ảnh Sprite nội thất/nhân vật (public/game/sprites/<id>.webp).
 */

const SIZE = 128;
const cache = new Map<string, Texture | null>();
const missingSprites = new Set<string>();
const spriteListeners = new Map<string, Set<(tex: Texture) => void>>();

/** Danh sách nội thất đã có ảnh 2D tách nền trong public/game/sprites/<id>.webp */
export const SPRITE_FURNITURE_IDS = new Set([
  "table_wood",
  "chair_wood",
  "counter_wood",
  "decor_bonsai",
]);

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

/** Ưu tiên nạp ảnh món ăn thật từ /game/sprites/dishes/<id>.webp, thiếu file mới fallback sang SVG */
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

/** Nạp ảnh Sprite vẽ tay từ /game/sprites/<id>.webp nếu có; trả null nếu đang tải hoặc chưa có file */
export function spriteTexture(id: string, onLoad?: (tex: Texture) => void): Texture | null {
  if (missingSprites.has(id)) return null;
  const key = `spr:${id}`;
  const existing = cache.get(key);
  if (existing) return existing;

  if (onLoad) {
    let set = spriteListeners.get(id);
    if (!set) {
      set = new Set();
      spriteListeners.set(id, set);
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
      const cbs = spriteListeners.get(id);
      if (cbs) {
        spriteListeners.delete(id);
        for (const cb of cbs) cb(tex);
      }
    };
    img.onerror = () => {
      missingSprites.add(id);
      cache.delete(key);
      spriteListeners.delete(id);
    };
    img.src = `/game/sprites/${id}.webp`;
  }
  return null;
}
