import { Icon } from "@/components/MenuIcon";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { T } from "@/components/T";
import { notFound, redirect } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site/Brand";
import { feedImageUrl } from "@/lib/community";
import { getCommunityViewer } from "@/lib/community-viewer";
import { db } from "@/lib/db";
import { studioProfileImageUrl } from "@/lib/studio-tags";
import { EditPostForm } from "../../Composer";
import "../../../luxe.css";
import "../../community.css";

export const instant = false;
export const metadata: Metadata = { title: "Sửa bài đăng · Edit post", robots: { index: false } };

/** Chỉ tác giả sửa được; đọc cookie nên nằm trong Suspense */
async function EditSlot({ id }: { id: string }) {
  const viewer = await getCommunityViewer();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/community/${id}/edit`)}`);
  const post = /^[a-z0-9]{10,40}$/.test(id)
    ? await db.feedPost.findFirst({
        where: { id, authorId: viewer.id },
        select: { id: true, kind: true, title: true, body: true, topic: true, images: { select: { id: true, key: true }, orderBy: { sortOrder: "asc" } }, video: { select: { id: true, posterKey: true, durationSec: true } } },
      })
    : null;
  if (!post) notFound();
  return (
    <EditPostForm
      post={{
        id: post.id,
        kind: post.kind,
        title: post.title ?? "",
        body: post.body,
        topic: post.topic ?? "",
        images: post.images.map((i) => ({ id: i.id, url: feedImageUrl(i.key, "sm") })),
        video: post.video ? { id: post.video.id, poster: post.video.posterKey ? `/media/${post.video.posterKey}` : null, durationSec: post.video.durationSec } : null,
      }}
      viewer={{
        name: viewer.profile?.displayName || viewer.name,
        avatarUrl: viewer.profile ? studioProfileImageUrl(viewer.profile.id, "avatar", viewer.profile.avatarKey) : null,
        hasProfile: !!viewer.profile && viewer.profile.role !== "CLIENT",
        hasStudio: !!viewer.profile,
      }}
    />
  );
}

export default async function EditFeedPostPage({ params }: PageProps<"/community/[id]/edit">) {
  const { id } = await params;
  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="cong-dong" />
      <main className="mx-auto w-full max-w-2xl flex-1 px-3 pb-20 pt-6 sm:px-5">
        <Link href={`/community/${id}`} className="text-sm font-semibold text-stone-500 hover:text-rose-600">
          <Icon name="arrowLeft" /> <T vi="Về bài đăng" en="Back to post" />
        </Link>
        <div className="mt-4">
          <Suspense fallback={<div className="cd-card h-96 animate-pulse" />}>
            <EditSlot id={id} />
          </Suspense>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
