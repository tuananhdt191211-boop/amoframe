import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/dal";
import { GameLoader } from "@/game/ui/GameLoader";
import { SpriteOverridesInit } from "@/game/ui/SpriteOverridesInit";
import { ensureCustomCatalogLoaded, getFurnitureSpriteOverrides } from "@/lib/game-sprites";
import { GameSplash } from "@/game/ui/GameSplash";

/** Vỏ trang tĩnh; phần đọc phiên đăng nhập nằm trong <Suspense> (Cache Components) */
export default function GamePage() {
  return (
    <Suspense fallback={<GameSplash />}>
      <Gate />
    </Suspense>
  );
}

async function Gate() {
  const user = await getCurrentUser();
  if (!user)
    return (
      <GameSplash loading={false}>
        <Link
          href="/dang-nhap?next=/nha-hang"
          className="rounded-full bg-gradient-to-r from-rose-500 to-orange-400 px-7 py-3 text-base font-black text-white shadow-lg shadow-rose-500/30"
        >
          Đăng nhập để mở quán
        </Link>
      </GameSplash>
    );
  const [customCatalog, spriteOverrides] = await Promise.all([ensureCustomCatalogLoaded(), getFurnitureSpriteOverrides()]);
  return (
    <>
      <SpriteOverridesInit overrides={spriteOverrides} catalog={customCatalog} />
      <GameLoader />
    </>
  );
}
