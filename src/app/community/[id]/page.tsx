import { Icon } from "@/components/MenuIcon";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { T } from "@/components/T";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site/Brand";
import { feedImageUrl } from "@/lib/community";
import { getFeedPost, type FeedPostData } from "@/lib/community-public";
import { getCommentsFor, getCommunityViewer, getLikedIds } from "@/lib/community-viewer";
import { authorOf, PostCard, titleOf } from "../PostCard";
import "../../luxe.css";
import "../community.css";

// Mỗi bài một id, không prerender; nội dung đã cache trong getFeedPost
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/community/[id]">): Promise<Metadata> {
  const { id } = await params;
  const post = /^[a-z0-9]{10,40}$/.test(id) ? await getFeedPost(id) : null;
  if (!post) return { robots: { index: false } };
  const title = titleOf(post);
  const description = post.body.slice(0, 180) || `${title} · ${authorOf(post).name}`;
  return {
    title,
    description,
    alternates: { canonical: `/community/${id}` },
    openGraph: { title, description, type: "article", ...(post.images[0] ? { images: [feedImageUrl(post.images[0].key)] } : post.video?.posterKey ? { images: [`/media/${post.video.posterKey}`] } : {}) },
  };
}

/** Bài + bình luận theo người xem (đọc cookie) nên nằm trong Suspense */
async function Post({ post }: { post: FeedPostData }) {
  const [viewer, liked, threads] = await Promise.all([getCommunityViewer(), getLikedIds([post.id]), getCommentsFor([post])]);
  const t = threads.get(post.id);
  return (
    <PostCard
      detail
      post={post}
      liked={liked.has(post.id)}
      viewer={viewer && { id: viewer.id, isAdmin: viewer.isAdmin, name: viewer.name, avatar: viewer.avatar }}
      comments={t?.comments ?? []}
      moderator={t?.moderator ?? false}
    />
  );
}

export default async function FeedPostPage({ params }: PageProps<"/community/[id]">) {
  const { id } = await params;
  const post = /^[a-z0-9]{10,40}$/.test(id) ? await getFeedPost(id) : null;
  if (!post) notFound();
  const back = post.kind === "WORK" ? "/community" : "/community?tab=ban-luan";

  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="cong-dong" />

      <main className="mx-auto w-full max-w-2xl flex-1 px-3 pb-20 pt-6 sm:px-5">
        <Link href={back} className="text-sm font-semibold text-stone-500 hover:text-rose-600">
          <Icon name="arrowLeft" /> {post.kind === "WORK" ? <T vi="Bảng tin tác phẩm" en="Work feed" /> : <T vi="Bàn luận" en="Discussions" />}
        </Link>
        <div className="mt-4">
          <Suspense fallback={<div className="cd-card h-96 animate-pulse" />}>
            <Post post={post} />
          </Suspense>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
