import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { shotOrder } from "@/lib/photo-qc";
import { readCollage } from "@/lib/studio-collage";
import { getMyAlbumPicks, getMyStudioAlbum } from "@/lib/studio-dal";
import { getTr } from "@/lib/site-lang-server";
import { CollageStudio, type StudioShot } from "@/components/studio/CollageStudio";

export const metadata = { title: "Ghép ảnh" };

// Đọc dữ liệu theo người dùng; dashboard/loading.tsx hiện ngay khi bấm
export const instant = false;

const takenAt = (meta: unknown) => {
  const v = meta && typeof meta === "object" && !Array.isArray(meta) ? (meta as Record<string, unknown>).takenAt : null;
  const t = typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? null : t;
};

/** Ghép ảnh cho một album Studio: gợi ý sẵn, tự chọn ảnh, sửa bố cục; ảnh ghép đã lưu hiện ngay trong album khách xem */
export default async function CollagePage({ params }: PageProps<"/dashboard/studio/[albumId]/collage">) {
  const [{ albumId }, t] = await Promise.all([params, getTr()]);
  const album = await getMyStudioAlbum(albumId);
  if (!album) notFound();
  const [rows, guests] = await Promise.all([
    db.studioCollage.findMany({ where: { albumId: album.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, design: true, hiddenAt: true } }),
    getMyAlbumPicks(album.id),
  ]);
  const visible = album.items.filter((m) => !m.hiddenAt);
  const picked = new Set(guests.flatMap((g) => g.picks.map((p) => p.media.id)));
  const ratios = new Map(visible.map((m) => [m.id, m.width / m.height]));
  const shots: StudioShot[] = shotOrder(visible).map((m) => ({
    id: m.id,
    ratio: m.width / m.height,
    time: takenAt(m.metadata),
    skip: m.qcFlags.length > 0,
    picked: picked.has(m.id),
    original: !!m.originalKey,
  }));
  const saved = rows.flatMap((r) => {
    const design = readCollage(r.design, ratios);
    return design ? [{ id: r.id, design, hidden: !!r.hiddenAt }] : [];
  });
  return (
    <>
      <Link href={`/dashboard/studio/${album.id}`} className="text-sm font-semibold text-stone-500 hover:text-stone-900">
        <Icon name="arrowLeft" /> {album.title}
      </Link>
      <h1 className="mt-2 text-2xl font-normal">{t("Ghép ảnh", "Photo collages")}</h1>
      <p className="mt-1 max-w-2xl text-sm text-stone-600">
        {t(
          "Chọn những tấm muốn đi với nhau, máy tính sẵn các bố cục vừa với ảnh ngang, ảnh dọc của bạn. Ảnh ghép đã lưu hiện ở đầu album cho khách xem, và vào luôn phần trình chiếu của album.",
          "Pick the photos that belong together and get layouts that fit your landscape and portrait shots. Saved collages appear at the top of the client album and in its slideshow.",
        )}
      </p>
      <CollageStudio slug={album.slug} shots={shots} owner={{ albumId: album.id, albumPath: `/studio/${album.profile.username}/${album.slug}`, saved }} />
    </>
  );
}
