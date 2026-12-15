import { requireAdmin } from "@/lib/dal";
import { ensureCustomCatalogLoaded, getCustomPrompts, getFurnitureSpriteOverrides } from "@/lib/game-sprites";
import { FurnitureSpritesClient } from "./FurnitureSpritesClient";

export default async function AdminFurnitureSpritesPage() {
  await requireAdmin();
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
