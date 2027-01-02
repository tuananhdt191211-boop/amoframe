/* eslint-disable @next/next/no-img-element -- ảnh blog đã nén sẵn khi tải lên, phát qua /media */
import Link from "next/link";
import { display } from "@/components/site/Brand";
import { blogCategoryLabel, blogImageUrl, formatBlogDate } from "@/lib/blog";
import type { BlogCard } from "@/lib/blog-public";
import { Icon } from "@/components/MenuIcon";
import { T } from "@/components/T";

const Cat = ({ c }: { c: string }) => <T vi={blogCategoryLabel(c)} en={blogCategoryLabel(c, "en")} />;

const minutes = (words: number) => Math.max(1, Math.round(words / 220));

/** Ảnh giả khi bài không có ảnh bìa: nền nhung với chữ cái đầu tiêu đề */
function NoCover({ title }: { title: string }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-rose-100">
      <span className={`${display.className} text-7xl text-rose-700/50`}>{title.trim()[0]?.toUpperCase()}</span>
    </div>
  );
}

export function PostMeta({ post }: { post: BlogCard }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
      <span className="font-semibold text-stone-700">{post.author.name}</span>
      <span aria-hidden>·</span>
      {post.publishedAt && (
        <time dateTime={post.publishedAt.toISOString()}>
          <T vi={formatBlogDate(post.publishedAt)} en={formatBlogDate(post.publishedAt, "en")} />
        </time>
      )}
      <span aria-hidden>·</span>
      <span>
        <T vi={`${minutes(post.words)} phút đọc`} en={`${minutes(post.words)} min read`} />
      </span>
    </p>
  );
}

export function PostCard({ post }: { post: BlogCard }) {
  return (
    <Link
      href={`/blog/${post.slug}`}
      className="bl-card group relative flex h-full flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white"
    >
      <div className="relative aspect-[16/10] overflow-hidden">
        {post.coverKey ? <img src={blogImageUrl(post.coverKey, "sm")} alt="" loading="lazy" className="h-full w-full object-cover" /> : <NoCover title={post.title} />}
        <span className="absolute left-3 top-3 rounded-md bg-white/90 px-3 py-1 text-[11px] font-semibold text-rose-600 shadow-sm backdrop-blur">
          <Cat c={post.category} />
        </span>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className={`${display.className} text-[1.6rem] text-stone-900 transition group-hover:text-rose-600`}>{post.title}</h3>
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-stone-500">{post.excerpt}</p>
        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <PostMeta post={post} />
          <span className="flex shrink-0 items-center gap-3 text-xs text-stone-500">
            <span><Icon name="heart" className="fill-current" /> {post.likeCount}</span>
            <span><Icon name="comment" /> {post.commentCount}</span>
          </span>
        </div>
      </div>
    </Link>
  );
}

/** Bài nổi bật: ảnh lớn bên trái, chữ bên phải (điện thoại: xếp chồng) */
export function FeaturedPost({ post }: { post: BlogCard }) {
  return (
    <Link
      href={`/blog/${post.slug}`}
      className="bl-card bl-rise group relative grid overflow-hidden rounded-2xl border border-stone-200 bg-white md:grid-cols-[1.25fr_1fr]"
      style={{ "--d": "0.35s" } as React.CSSProperties}
    >
      <div className="relative aspect-[16/10] overflow-hidden md:aspect-auto md:min-h-[22rem]">
        {post.coverKey ? <img src={blogImageUrl(post.coverKey)} alt="" className="h-full w-full object-cover" /> : <NoCover title={post.title} />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent md:bg-gradient-to-r md:from-transparent md:via-transparent md:to-transparent" />
      </div>
      <div className="flex flex-col justify-center p-6 sm:p-10">
        <p className="text-xs font-semibold text-rose-500"><T vi="Nổi bật" en="Featured" /> · <Cat c={post.category} /></p>
        <h2 className={`${display.className} mt-4 text-3xl leading-tight text-stone-900 transition group-hover:text-rose-600 sm:text-4xl`}>{post.title}</h2>
        <p className="mt-4 line-clamp-4 leading-relaxed text-stone-500">{post.excerpt}</p>
        <div className="mt-6">
          <PostMeta post={post} />
        </div>
        <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-rose-600">
          <T vi="Đọc bài" en="Read" /> <span className="transition group-hover:translate-x-1"><Icon name="arrowRight" /></span>
        </span>
      </div>
    </Link>
  );
}
