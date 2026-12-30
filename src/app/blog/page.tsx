import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import type { CSSProperties } from "react";
import Link from "next/link";
import { SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { BLOG_CATEGORIES, blogCategoryLabel, isBlogCategory } from "@/lib/blog";
import { getBlogList, getBlogWeekly } from "@/lib/blog-public";
import { SITE_NAME } from "@/lib/site";
import { FeaturedPost, PostCard } from "./PostCard";
import "../luxe.css";
import "./blog.css";
import { Icon } from "@/components/MenuIcon";
import { T } from "@/components/T";

// Đọc ?chu-de= & ?trang= theo từng request; dữ liệu đã cache trong blog-public.ts
export const instant = false;

/** Chủ đề và số trang đọc từ URL (?chu-de=, ?trang=) */
function parse(sp: Awaited<PageProps<"/blog">["searchParams"]>) {
  const rawCat = Array.isArray(sp["chu-de"]) ? sp["chu-de"][0] : sp["chu-de"];
  const n = Number(Array.isArray(sp.trang) ? sp.trang[0] : sp.trang);
  return { category: isBlogCategory(rawCat) ? rawCat : null, page: Number.isInteger(n) && n > 0 && n < 500 ? n : 1 };
}

export async function generateMetadata({ searchParams }: PageProps<"/blog">): Promise<Metadata> {
  const { category, page } = parse(await searchParams);
  const topic = category ? blogCategoryLabel(category) : null;
  return pageMeta(href(category, page), {
    title: `${topic ? `${topic} | Blog cưới` : "Blog cưới: kinh nghiệm chuẩn bị đám cưới"}${page > 1 ? ` (trang ${page})` : ""}`,
    description: topic
      ? `Bài viết về chủ đề ${topic.toLowerCase()} do các cặp đôi trên ${SITE_NAME} chia sẻ.`
      : `Kinh nghiệm cưới, phong tục, chuẩn bị và những câu chuyện tình yêu do chính các cặp đôi trên ${SITE_NAME} chia sẻ.`,
  });
}

function href(cat: string | null, page = 1) {
  const q = new URLSearchParams({ ...(cat && { "chu-de": cat }), ...(page > 1 && { trang: String(page) }) }).toString();
  return q ? `/blog?${q}` : "/blog";
}

export default async function BlogPage({ searchParams }: PageProps<"/blog">) {
  const { category, page } = parse(await searchParams);
  const showFeatured = !category && page === 1;
  const [{ posts, hasMore }, weekly] = await Promise.all([getBlogList(category, page), showFeatured ? getBlogWeekly() : null]);
  const featured = weekly?.featured ?? null;
  const list = featured ? posts.filter((p) => p.id !== featured.id) : posts;

  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="blog" />

      <section className="app-hero relative mx-auto w-full max-w-6xl px-5 pb-10 pt-14 text-center sm:pt-20">
        <div className="pointer-events-none absolute inset-x-0 -top-10 -z-10 mx-auto h-72 max-w-3xl rounded-full bg-[radial-gradient(closest-side,rgb(251_113_133/0.28),transparent)] blur-2xl" aria-hidden />
        <p className="br-eyebrow bl-rise justify-center">
          <T vi="Blog cộng đồng" en="Community blog" />
        </p>
        <h1 className={`${display.className} bl-rise mt-5 text-[2.6rem] leading-[1.08] sm:text-6xl`} style={{ "--d": "0.1s" } as CSSProperties}>
          <T
            vi={<>Chuyện cưới, <em className="br-grad-text pr-1">kể bởi các cặp đôi</em></>}
            en={<>Wedding stories, <em className="br-grad-text pr-1">told by couples</em></>}
          />
        </h1>
        <p className="bl-rise mx-auto mt-5 max-w-xl leading-relaxed text-stone-500" style={{ "--d": "0.2s" } as CSSProperties}>
          <T
            vi="Kinh nghiệm chuẩn bị, phong tục hai miền, chọn áo cưới, chụp ảnh… Đọc, hỏi và chia sẻ câu chuyện của riêng bạn."
            en="Planning tips, Vietnamese traditions, dresses, photography… Read, ask and share your own story."
          />
        </p>
        <div className="bl-rise mt-7 flex justify-center gap-3" style={{ "--d": "0.3s" } as CSSProperties}>
          <Link href="/dashboard/blog/new" className="btn-primary">
            <Icon name="pen" /> <T vi="Viết bài chia sẻ" en="Write a post" />
          </Link>
        </div>
      </section>

      {/* Chủ đề: cuộn ngang trên điện thoại */}
      <nav className="mx-auto w-full max-w-6xl px-5" aria-label="Chủ đề / Topics">
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:flex-wrap sm:justify-center">
          {[{ value: null, label: "Tất cả", en: "All" } as const, ...BLOG_CATEGORIES].map((c) => {
            const active = c.value === category;
            return (
              <Link
                key={c.value ?? "all"}
                href={href(c.value)}
                scroll={false}
                aria-current={active ? "page" : undefined}
                className="br-chip shrink-0"
              >
                <T vi={c.label} en={c.en} />
              </Link>
            );
          })}
        </div>
      </nav>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8">
        {featured && <FeaturedPost post={featured} />}

        {weekly && weekly.week.length > 0 && (
          <section className="mt-8 rounded-3xl bg-white/80 p-5 shadow-sm ring-1 ring-stone-200/70">
            <h2 className="text-sm font-bold uppercase tracking-wider text-rose-600"><Icon name="trend" /> <T vi="Được thích nhiều tuần này" en="Most liked this week" /></h2>
            <ol className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {weekly.week.map((p, i) => (
                <li key={p.id}>
                  <Link href={`/blog/${p.slug}`} className="group flex items-start gap-3">
                    <span className={`${display.className} w-6 shrink-0 text-2xl leading-none text-rose-300`}>{i + 2}</span>
                    <span className="min-w-0">
                      <span className="line-clamp-2 font-semibold text-stone-900 group-hover:text-rose-600">{p.title}</span>
                      <span className="mt-0.5 block text-xs text-stone-500">
                        ♥ +{p.weekLikes} <T vi="tuần này" en="this week" /> · {p.author.name}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        )}

        {list.length > 0 ? (
          <div className={`ui-reveal-grid grid gap-6 sm:grid-cols-2 lg:grid-cols-3 ${featured ? "mt-10" : ""}`}>
            {list.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>
        ) : (
          !featured && (
            <div className="mx-auto mt-6 max-w-md rounded-[2rem] border border-dashed border-stone-200 p-10 text-center">
              <p className={`${display.className} text-2xl`}>
                <T vi="Chưa có bài viết nào" en="No posts yet" />
              </p>
              <p className="mt-2 text-sm text-stone-500">
                <T vi="Hãy là người đầu tiên chia sẻ kinh nghiệm cưới của bạn." en="Be the first to share your wedding experience." />
              </p>
              <Link href="/dashboard/blog/new" className="btn-primary mt-6">
                <T vi="Viết bài đầu tiên" en="Write the first post" />
              </Link>
            </div>
          )
        )}

        {(page > 1 || hasMore) && (
          <div className="mt-12 flex justify-center gap-3">
            {page > 1 && (
              <Link href={href(category, page - 1)} className="btn-secondary">
                ← <T vi="Trang trước" en="Previous" />
              </Link>
            )}
            {hasMore && (
              <Link href={href(category, page + 1)} className="btn-secondary">
                <T vi="Xem thêm" en="More" /> →
              </Link>
            )}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
