import { requirePermission } from "@/lib/dal";
import { ensureCustomCatalogLoaded, getCustomPrompts, getFurnitureSpriteOverrides } from "@/lib/game-sprites";
import { FurnitureSpritesClient } from "./FurnitureSpritesClient";

export default async function AdminFurnitureSpritesPage() {
  await requirePermission("decor:manage");
  const [catalog, overrides, customPrompts] = await Promise.all([
    ensureCustomCatalogLoaded(true),
    getFurnitureSpriteOverrides(),
    getCustomPrompts(),
  ]);
  return (
    <FurnitureSpritesClient
      initialOverrides={overrides}
      initialCatalog={catalog}
      initialPrompts={customPrompts}
    />
  );
}
