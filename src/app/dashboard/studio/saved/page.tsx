import Link from "next/link";
import type { GalleryItem } from "@/components/studio/MasonryGallery";
import { LikedGallery, toMeta } from "@/components/studio/StudioServer";
import { getMySavedMedia } from "@/lib/studio-dal";
import { studioProfileImageUrl } from "@/lib/studio-tags";
import { Icon } from "@/components/MenuIcon";
import { getTr } from "@/lib/site-lang-server";

export const metadata = { title: "Tác phẩm đã lưu" };

export default async function SavedWorksPage() {
  const [saved, t] = await Promise.all([getMySavedMedia(), getTr()]);
  const items: GalleryItem[] = saved.map((m) => ({
    id: m.id,
    width: m.width,
    height: m.height,
    caption: m.caption,
    likeCount: m.likeCount,
    metadata: toMeta(m.metadata),
    author: {
      username: m.album.profile.username,
      displayName: m.album.profile.displayName,
      role: m.album.profile.role,
      avatarUrl: studioProfileImageUrl(m.album.profile.id, "avatar", m.album.profile.avatarKey),
    },
    album: { href: `/studio/${m.album.profile.username}/${m.album.slug}`, title: m.album.title },
  }));

  return (
    <>
      <Link href="/dashboard/studio" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
        <Icon name="arrowLeft" /> Creator Studio
      </Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-normal">
          <Icon name="bookmark" /> {t("Tác phẩm đã lưu", "Saved work")}
        </h1>
        <Link href="/explore" className="btn-secondary">
          {t("Khám phá thêm", "Explore more")} <Icon name="arrowRight" />
        </Link>
      </div>
      <p className="mt-1 text-sm text-stone-500">{t("Bấm “", "Tap “")}
        <Icon name="bookmark" /> {t("Lưu” khi xem ảnh trên Khám phá hoặc trang Studio để gom cảm hứng vào đây.", "Save” on Explore or a Studio page to collect inspiration here.")}
      </p>
      <div className="mt-6">
        <LikedGallery items={items} showAuthor emptyText={t("Bạn chưa lưu tác phẩm nào.", "You have not saved anything yet.")} />
      </div>
    </>
  );
}
