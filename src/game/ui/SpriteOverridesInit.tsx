"use client";

import { useEffect, useRef } from "react";
import type { CustomGameCatalog, FurnitureSpriteOverrides } from "@/lib/game-sprites-shared";
import { applyCustomGameCatalog, setFurnitureSpriteOverrides } from "../engine/textures";

/** Nạp đồng bộ danh mục đồ tùy chỉnh & ảnh Admin trước khi PixiJS và Cửa hàng mount */
export function SpriteOverridesInit({
  overrides,
  catalog,
}: {
  overrides: FurnitureSpriteOverrides;
  catalog: CustomGameCatalog;
}) {
  const sig = JSON.stringify({ overrides, catalog });
  const applied = useRef<string | null>(null);
  if (applied.current !== sig) {
    applyCustomGameCatalog(catalog);
    setFurnitureSpriteOverrides(overrides);
    applied.current = sig;
  }
  useEffect(() => {
    applyCustomGameCatalog(catalog);
    setFurnitureSpriteOverrides(overrides);
  }, [sig, overrides, catalog]);
  return null;
}
