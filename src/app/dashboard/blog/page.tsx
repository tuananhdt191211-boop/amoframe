/* eslint-disable @next/next/no-img-element -- ảnh blog đã nén sẵn khi tải lên, phát qua /media */
import type { Metadata } from "next";
import Link from "next/link";
import { display } from "@/components/site/Brand";
import { blogCategoryLabel, blogImageUrl, formatBlogDate } from "@/lib/blog";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { DeletePostButton } from "./DeletePostButton";
import { Icon } from "@/components/MenuIcon";
import { getTr } from "@/lib/site-lang-server";

export const metadata: Metadata = { title: "Bài viết của tôi · My posts" };

const STATUS = {
  PENDING: { label: "Chờ duyệt", en: "Pending review", cls: "bg-amber-50 text-amber-800 ring-amber-200" },
  PUBLISHED: { label: "Đã đăng", en: "Published", cls: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  REJECTED: { label: "Chưa được duyệt", en: "Not approved", cls: "bg-red-50 text-red-700 ring-red-200" },
} as const;

export default async function MyBlogPage({ searchParams }: PageProps<"/dashboard/blog">) {
  const [user, sp, t] = await Promise.all([requireUser(), searchParams, getTr()]);
  const posts = await db.blogPost.findMany({
    where: { authorId: user.id },
    select: { id: true, slug: true, title: true, excerpt: true, category: true, coverKey: true, status: true, rejectReason: true, likeCount: true, commentCount: true, createdAt: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
  });
  const sent = sp["da-gui"];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="ui-eyebrow">{t("Blog cộng đồng", "Community blog")}</p>
          <h1 className={`${display.className} mt-3 text-3xl sm:text-4xl`}>{t("Bài viết của tôi", "My posts")}</h1>
          <p className="mt-2 text-sm text-stone-500">{t("Chia sẻ kinh nghiệm cưới, mọi bài được duyệt trước khi hiện trên Blog.", "Share your wedding experience; every post is reviewed before it appears on the Blog.")}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/blog" className="btn-secondary px-5 py-2 text-sm">
            {t("Xem Blog", "View the Blog")}
          </Link>
          <Link href="/dashboard/blog/new" className="btn-primary px-5 py-2 text-sm">
            <Icon name="pen" /> {t("Viết bài mới", "New post")}
          </Link>
        </div>
      </div>

      {sent && (
        <p className="mt-6 rounded-2xl bg-emerald-50 px-5 py-4 text-sm text-emerald-800 ring-1 ring-emerald-200">
          {sent === "dang"
            ? t("✓ Bài đã được đăng lên Blog.", "✓ Your post is live on the Blog.")
            : t("✓ Đã gửi bài. Bài sẽ hiện trên Blog ngay khi được duyệt.", "✓ Sent. Your post appears on the Blog as soon as it is approved.")}
        </p>
      )}

      {posts.length === 0 ? (
        <div className="card mt-8 text-center">
          <p className="text-4xl"><Icon name="edit" /></p>
          <p className={`${display.className} mt-3 text-2xl`}>{t("Bạn chưa có bài viết nào", "You have no posts yet")}</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-stone-500">{t("Kinh nghiệm chọn ngày, đặt tiệc, chụp ảnh… của bạn sẽ giúp rất nhiều cặp đôi đang chuẩn bị.", "Your tips on picking a date, booking a venue, photos… help many couples who are planning.")}</p>
          <Link href="/dashboard/blog/new" className="btn-primary mt-6">
            {t("Viết bài đầu tiên", "Write your first post")}
          </Link>
        </div>
      ) : (
        <ul className="mt-8 space-y-4">
          {posts.map((p) => {
            const st = STATUS[p.status];
            return (
              <li key={p.id} className="card flex flex-col gap-4 !p-4 sm:flex-row">
                <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-xl bg-stone-100 sm:w-44">
                  {p.coverKey ? (
                    <img src={blogImageUrl(p.coverKey, "sm")} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className={`${display.className} flex h-full items-center justify-center text-4xl italic text-stone-400`}>{p.title[0]}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded-full px-2.5 py-0.5 font-semibold ring-1 ${st.cls}`}>{t(st.label, st.en)}</span>
                    <span className="text-stone-500">{blogCategoryLabel(p.category, t.lang)}</span>
                    <span className="w-full text-stone-500 sm:w-auto">
                      <span className="hidden sm:inline">· </span>
                      {t("Sửa lần cuối", "Last edited")} {formatBlogDate(p.updatedAt, t.lang)}
                    </span>
                  </div>
                  <p className="mt-2 font-semibold text-stone-900">{p.title}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-stone-500">{p.excerpt}</p>
                  {p.status === "REJECTED" && p.rejectReason && (
                    <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                      {t("Lý do:", "Reason:")} {p.rejectReason} {t("Bạn có thể sửa rồi gửi lại.", "You can edit it and send it again.")}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-4">
                    {p.status === "PUBLISHED" && (
                      <>
                        <Link href={`/blog/${p.slug}`} className="text-sm font-semibold text-brand hover:underline">
                          {t("Xem bài", "View post")} ↗
                        </Link>
                        <span className="text-xs text-stone-500">
                          ♥ {p.likeCount} · <Icon name="comment" /> {p.commentCount}
                        </span>
                      </>
                    )}
                    <Link href={`/dashboard/blog/${p.id}`} className="text-sm font-semibold text-stone-600 hover:text-stone-900">
                      {t("Sửa", "Edit")}
                    </Link>
                    <DeletePostButton postId={p.id} />
                  </div>
                  {p.status === "PUBLISHED" && <p className="mt-2 text-xs text-stone-500">{t("Sửa bài đã đăng sẽ gửi lại để duyệt; bài tạm ẩn khỏi Blog trong lúc chờ.", "Editing a published post sends it for review again; it is hidden from the Blog meanwhile.")}</p>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
