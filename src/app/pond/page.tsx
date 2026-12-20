import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/dal";
import { getFurnitureSpriteOverrides } from "@/lib/game-sprites";
import { PondLoader } from "@/game/pond/PondLoader";
import { PondSplash } from "@/game/pond/PondSplash";

/** Vỏ trang tĩnh; phần đọc phiên đăng nhập nằm trong <Suspense> (Cache Components) */
export default function PondPage() {
  return (
    <Suspense fallback={<PondSplash />}>
      <Gate />
    </Suspense>
  );
}

async function Gate() {
  const user = await getCurrentUser();
  if (!user)
    return (
      <PondSplash loading={false}>
        <Link href="/login?next=/pond" className="rounded-full bg-gradient-to-r from-sky-500 to-cyan-500 px-7 py-3 text-base font-black text-white shadow-lg shadow-cyan-600/30">
          Đăng nhập để ra ao
        </Link>
      </PondSplash>
    );
  const overrides = await getFurnitureSpriteOverrides();
  // Ao dùng ảnh thay thế của ao và của nông trại (biểu tượng trong kho)
  const sprites = Object.fromEntries(Object.entries(overrides).flatMap(([id, o]) => ((id.startsWith("pond_") || id.startsWith("farm_")) && o.front ? [[id, `/media/${o.front}`]] : [])));
  return <PondLoader sprites={sprites} />;
}
