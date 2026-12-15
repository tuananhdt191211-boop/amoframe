"use client";

import { useSyncExternalStore } from "react";

import { INGREDIENTS } from "../data/ingredients";
import type { FurnitureDef } from "../data/types";
import { furnitureSpriteUrl, getSpriteOverridesVersion, subscribeSpriteOverrides } from "../engine/textures";
import { boltSvg, dishSvg, furnitureSvg, ingredientSvg, scrollSvg, starSvg, svgDataUrl } from "../art/svg";

/**
 * Minh họa vector nhiều lớp của game (React) kết hợp ảnh món ăn & bộ icon 2D trong public/game/.
 */

const cache = new Map<string, string>();
const url = (key: string, make: () => string) => {
  let u = cache.get(key);
  if (!u) {
    u = `url("${svgDataUrl(make())}")`;
    cache.set(key, u);
  }
  return u;
};

function Art({ k, make, className, label }: { k: string; make: () => string; className: string; label?: string }) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`inline-block shrink-0 bg-contain bg-center bg-no-repeat align-middle ${className}`}
      style={{ backgroundImage: url(k, make) }}
    />
  );
}

function IconImg({ name, className, label }: { name: string; className: string; label?: string }) {
  return (
    <img
      src={`/game/icons/${name}.webp`}
      alt={label ?? ""}
      aria-hidden={label ? undefined : true}
      draggable={false}
      className={`inline-block shrink-0 object-contain align-middle ${className}`}
    />
  );
}

type P = { className?: string; label?: string };

/** Ảnh món ăn tách nền trong public/game/sprites/dishes/<id>.webp (tự fallback về SVG nếu thiếu file) */
export function DishIllustration({ id, className = "size-12", label }: P & { id: string }) {
  return (
    <img
      key={id}
      src={`/game/sprites/dishes/${id}.webp`}
      alt={label ?? ""}
      aria-hidden={label ? undefined : true}
      draggable={false}
      loading="lazy"
      onError={(e) => {
        const el = e.currentTarget;
        if (el.dataset.fb) return;
        el.dataset.fb = "1";
        el.src = svgDataUrl(dishSvg(id, 128));
      }}
      className={`inline-block shrink-0 object-contain align-middle ${className}`}
    />
  );
}

/** 20 nguyên liệu: khung bạc cho loại thường, khung vàng ánh kim cho loại hiếm */
const INGREDIENT_IMG_IDS = new Set<string>(["trung", "thit_bo", "thit_heo", "ga", "vit", "ca_loc", "xuc_xich", "dau_hu", "gao", "bun_pho", "banh_mi", "bot_mi", "mi_soi", "mi_y", "banh_gao", "rong_bien", "ca_chua", "rau_thom", "nam", "ot", "nuoc_mam", "dau_xanh", "chanh", "hanh_toi", "khoai_tay", "kim_chi", "xi_dau", "sa_rieng", "dau_phong", "la_que", "dau_tay", "bo_trai", "sua", "duong", "tra", "ca_phe", "nuoc_dua", "kem_tuoi", "mat_ong", "matcha", "ca_hoi", "tom", "pho_mai", "bo", "muc", "cua", "socola", "bo_wagyu", "nam_truffle", "tom_hum", "ca_ngu", "ruou_vang"]);

export function IngredientIllustration({ id, className = "size-8", framed = true, label }: P & { id: string; framed?: boolean }) {
  if (INGREDIENT_IMG_IDS.has(id)) {
    return (
      <img
        src={`/game/ingredients/${id}.webp?v=3`}
        alt=""
        aria-hidden
        draggable={false}
        className={`inline-block shrink-0 object-contain align-middle ${className}`}
      />
    );
  }
  const rare = INGREDIENTS[id]?.rarity === "rare";
  return <Art k={`i:${id}:${framed}`} make={() => ingredientSvg(id, rare, framed, 96)} className={className} label={label} />;
}

export function FurnitureIllustration({ def, className = "size-14" }: { def: FurnitureDef; className?: string }) {
  useSyncExternalStore(subscribeSpriteOverrides, getSpriteOverridesVersion, () => 0);
  const src = furnitureSpriteUrl(def.id, "front");
  if (src) {
    return (
      <img
        src={src}
        alt=""
        aria-hidden
        draggable={false}
        className={`inline-block shrink-0 object-contain align-middle ${className}`}
      />
    );
  }
  return <Art k={`f:${def.id}`} make={() => furnitureSvg(def, 128)} className={className} />;
}

export function CoinIcon({ className = "size-5", label }: P) {
  return <IconImg name="gold_bars" className={className} label={label} />;
}

export function CashIcon({ className = "size-5", label }: P) {
  return <IconImg name="cash" className={className} label={label} />;
}

export function StarIcon({ className = "size-5", on = true, label }: P & { on?: boolean }) {
  return <Art k={`star:${on}`} make={() => starSvg(64, on)} className={className} label={label} />;
}

export function EnergyBoltIcon({ className = "size-5", label }: P) {
  return <Art k="bolt" make={() => boltSvg(64)} className={className} label={label} />;
}

export function GiftBoxIcon({ className = "size-6", label }: P) {
  return <IconImg name="gift" className={className} label={label} />;
}

export function SettingsIcon({ className = "size-5", label }: P) {
  return <IconImg name="settings" className={className} label={label} />;
}

export function ChefHatIcon({ className = "size-6", label }: P) {
  return <IconImg name="chef_hat" className={className} label={label} />;
}

export function LockIcon({ className = "size-5", label }: P) {
  return <IconImg name="lock" className={className} label={label} />;
}

export function ShopIcon({ className = "size-6", label }: P) {
  return <IconImg name="shop" className={className} label={label} />;
}

export function WarehouseIcon({ className = "size-6", label }: P) {
  return <IconImg name="warehouse" className={className} label={label} />;
}

export function DecorPlantIcon({ className = "size-6", label }: P) {
  return <IconImg name="decor_plant" className={className} label={label} />;
}

export function QuizScrollIcon({ className = "size-6", label }: P) {
  return <Art k="quiz" make={() => scrollSvg(64)} className={className} label={label} />;
}
