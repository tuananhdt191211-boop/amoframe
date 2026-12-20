import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/dal";
import { getFurnitureSpriteOverrides } from "@/lib/game-sprites";
import { FarmLoader } from "@/game/farm/FarmLoader";
import { FarmSplash } from "@/game/farm/FarmSplash";

/** Vỏ trang tĩnh; phần đọc phiên đăng nhập nằm trong <Suspense> (Cache Components) */
export default function FarmPage() {
  return (
    <Suspense fallback={<FarmSplash />}>
      <Gate />
    </Suspense>
  );
}

async function Gate() {
  const user = await getCurrentUser();
  if (!user)
    return (
      <FarmSplash loading={false}>
        <Link href="/login?next=/farm" className="rounded-full bg-gradient-to-r from-emerald-500 to-lime-500 px-7 py-3 text-base font-black text-white shadow-lg shadow-emerald-600/30">
          Đăng nhập để vào vườn
        </Link>
      </FarmSplash>
    );
  const overrides = await getFurnitureSpriteOverrides();
  // Chỉ gửi ảnh thay thế của nông trại
  const farm = Object.fromEntries(Object.entries(overrides).flatMap(([id, o]) => (id.startsWith("farm_") && o.front ? [[id, `/media/${o.front}`]] : [])));
  return <FarmLoader sprites={farm} />;
}
