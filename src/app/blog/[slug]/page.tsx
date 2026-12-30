/* eslint-disable @next/next/no-img-element -- ảnh blog đã nén sẵn khi tải lên, phát qua /media */
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { blogCategoryLabel, blogImageUrl, formatBlogDate, readingMinutes } from "@/lib/blog";
import { BlogBody } from "@/lib/blog-markdown";
import { Translatable } from "@/components/Translatable";
import { translateTarget } from "@/lib/translate";
import { getPublishedPost, getRelatedPosts } from "@/lib/blog-public";
import { getBlogViewer } from "@/lib/blog-viewer";
import { PostCard } from "../PostCard";
import { BlogComments, LikeBar } from "./BlogInteractions";
import { T } from "@/components/T";
import { JsonLd } from "@/components/site/JsonLd";
import { articleLd, breadcrumbLd, pageMeta } from "@/lib/seo";
import "../../luxe.css";
import "../blog.css";

// Mỗi bài một slug, không prerender; nội dung đã cache trong getPublishedPost
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) return { robots: { index: false } };
  return pageMeta(`/blog/${post.slug}`, {
    title: post.title,
    description: post.excerpt,
    graph: {
      title: post.title,
      description: post.excerpt,
      type: "article",
      ...(post.publishedAt && { publishedTime: post.publishedAt.toISOString() }),
      ...(post.coverKey && { images: [blogImageUrl(post.coverKey)] }),
    },
  });
}

type Post = NonNullable<Awaited<ReturnType<typeof getPublishedPost>>>;

/** Thích + bình luận: đọc cookie người xem nên nằm trong Suspense */
async function Interactions({ post, part }: { post: Post; part: "like" | "comments" }) {
  const v = await getBlogViewer(post);
  if (part === "like") {
    return <LikeBar postId={post.id} slug={post.slug} title={post.title} initialLiked={v.liked} initialCount={post.likeCount} loggedIn={v.loggedIn} />;
  }
  return <BlogComments postId={post.id} slug={post.slug} initial={v.comments} loggedIn={v.loggedIn} moderator={v.moderator} />;
}

async function Related({ post }: { post: Post }) {
  const related = await getRelatedPosts(post.id, post.category);
  if (!related.length) return null;
  return (
    <section className="mx-auto mt-20 w-full max-w-6xl px-5">
      <p className="br-eyebrow">
        <T vi="Đọc tiếp" en="Read next" />
      </p>
      <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {related.map((p) => (
          <PostCard key={p.id} post={p} />
        ))}
      </div>
    </section>
  );
}

export default async function BlogPostPage({ params }: PageProps<"/blog/[slug]">) {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) notFound();
  const author = post.author.creatorProfile?.isPublic ? post.author.creatorProfile.username : null;

  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col" style={{ "--bl-display": display.style.fontFamily } as CSSProperties}>
      <JsonLd
        data={[
          articleLd({
            title: post.title,
            description: post.excerpt,
            path: `/blog/${post.slug}`,
            image: post.coverKey && blogImageUrl(post.coverKey),
            published: post.publishedAt,
            updated: post.updatedAt,
            author: post.author.name,
            authorPath: author && `/studio/${author}`,
          }),
          breadcrumbLd([["Blog cưới", "/blog"], [blogCategoryLabel(post.category), `/blog?chu-de=${post.category}`], [post.title, `/blog/${post.slug}`]]),
        ]}
      />
      <span className="bl-progress" aria-hidden />
      <SiteHeader active="blog" />

      <article className="flex-1 pb-10">
        <header className="mx-auto max-w-3xl px-5 pb-8 pt-12 text-center sm:pt-16">
          <Link href={`/blog?chu-de=${post.category}`} className="bl-rise inline-block rounded-full border border-stone-200 px-3 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50">
            <T vi={blogCategoryLabel(post.category)} en={blogCategoryLabel(post.category, "en")} />
          </Link>
          <h1 className={`${display.className} bl-rise mt-5 text-[2.2rem] leading-[1.12] text-stone-900 sm:text-5xl`} style={{ "--d": "0.1s" } as CSSProperties}>
            {post.title}
          </h1>
          <p className="bl-rise mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-stone-500" style={{ "--d": "0.2s" } as CSSProperties}>
            {post.excerpt}
          </p>
          <div className="bl-rise mt-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-stone-500" style={{ "--d": "0.3s" } as CSSProperties}>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-rose-400 to-orange-300 text-sm font-bold text-white">
              {post.author.name.trim()[0]?.toUpperCase()}
            </span>
            {author ? (
              <Link href={`/studio/${author}`} className="font-semibold text-stone-900 hover:text-rose-600">
                {post.author.name}
              </Link>
            ) : (
              <span className="font-semibold text-stone-900">{post.author.name}</span>
            )}
            <span aria-hidden>·</span>
            {post.publishedAt && (
              <time dateTime={post.publishedAt.toISOString()}>
                <T vi={formatBlogDate(post.publishedAt)} en={formatBlogDate(post.publishedAt, "en")} />
              </time>
            )}
            <span aria-hidden>·</span>
            <span>
              <T vi={`${readingMinutes(post.body)} phút đọc`} en={`${readingMinutes(post.body)} min read`} />
            </span>
          </div>
        </header>

        {post.coverKey && (
          <div className="mx-auto max-w-5xl px-3 sm:px-5">
            <div className="bl-cover overflow-hidden rounded-[2rem] ring-1 ring-stone-200">
              <img src={blogImageUrl(post.coverKey)} alt="" className="aspect-[16/9] w-full object-cover" />
            </div>
          </div>
        )}

        <div className="mx-auto mt-12 max-w-2xl px-5">
          <Translatable kind="blog" id={post.id} target={translateTarget(`${post.title} ${post.excerpt} ${post.body.slice(0, 2000)}`)} variant="blog">
            <BlogBody body={post.body} />
          </Translatable>

          <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-y border-stone-200 py-5">
            <p className="text-sm text-stone-500">
              <T vi="Bài viết hữu ích? Thả tim cho tác giả nhé." en="Found it useful? Give the author a heart." />
            </p>
            <Suspense fallback={<span className="h-10 w-40 animate-pulse rounded-full bg-stone-100" />}>
              <Interactions post={post} part="like" />
            </Suspense>
          </div>

          <div className="mt-12">
            <Suspense fallback={<p className="text-sm text-stone-500">
                  <T vi="Đang tải bình luận…" en="Loading comments…" />
                </p>}>
              <Interactions post={post} part="comments" />
            </Suspense>
          </div>
        </div>
      </article>

      <Related post={post} />

      <div className="mx-auto mt-16 w-full max-w-3xl px-5 pb-20">
        <div className="relative overflow-hidden rounded-[2rem] border border-rose-100 bg-gradient-to-br from-rose-50 via-white to-amber-50 p-8 shadow-sm text-center sm:p-10">
          <p className={`${display.className} text-2xl sm:text-3xl`}>
            <T
              vi={<>Bạn cũng có <em className="br-grad-text pr-1">câu chuyện</em> muốn kể?</>}
              en={<>Do you have a <em className="br-grad-text pr-1">story</em> to tell too?</>}
            />
          </p>
          <p className="mt-3 text-sm text-stone-500">
            <T vi="Chia sẻ kinh nghiệm cưới để giúp những cặp đôi đang chuẩn bị." en="Share your wedding experience to help couples who are planning theirs." />
          </p>
          <Link href="/dashboard/blog/new" className="btn-primary mt-6">
            <T vi="Viết bài" en="Write a post" />
          </Link>
        </div>
      </div>
      <SiteFooter />
    </div>
  );
}
