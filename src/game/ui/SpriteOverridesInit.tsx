"use client";

import { useEffect, useState } from "react";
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
  // Phải chạy ngay trong lúc render (không chờ effect) để các component phía sau đọc được danh mục mới
  const [appliedSig, setAppliedSig] = useState<string | null>(null);
  if (appliedSig !== sig) {
    applyCustomGameCatalog(catalog);
    setFurnitureSpriteOverrides(overrides);
    setAppliedSig(sig);
  }
  useEffect(() => {
    applyCustomGameCatalog(catalog);
    setFurnitureSpriteOverrides(overrides);
  }, [sig, overrides, catalog]);
  return null;
}
