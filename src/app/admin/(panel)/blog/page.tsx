/* eslint-disable @next/next/no-img-element -- ảnh blog đã nén sẵn khi tải lên */
import Link from "next/link";
import { aiReviewBlogPost, aiReviewPendingBlog } from "@/app/actions/ai-review";
import { deleteBlogPost, moderateBlogPost } from "@/app/actions/blog";
import type { BlogStatus } from "@/generated/prisma/enums";
import { blogCategoryLabel, blogImageUrl, formatBlogDate } from "@/lib/blog";
import { BlogBody } from "@/lib/blog-markdown";
import { aiEnabled, asAiReview } from "@/lib/ai";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { bulkModerateBlog } from "@/app/actions/admin-bulk";
import { ActionButton } from "../ActionButton";
import { BulkCheck, BulkForm } from "../BulkForm";
import { AiReviewBox, AiReviewButton } from "../AiReview";
import { Pagination, Pill, pageParam, strParam } from "../ui";
import { RejectButton } from "./RejectButton";
import "@/app/blog/blog.css";
import { Icon } from "@/components/MenuIcon";

export const metadata = { title: "Duyệt blog" };

const TABS: [string, string, BlogStatus][] = [
  ["", "Chờ duyệt", "PENDING"],
  ["da-dang", "Đã đăng", "PUBLISHED"],
  ["tu-choi", "Bị từ chối", "REJECTED"],
];
const PER_PAGE = 20;

export default async function BlogModerationPage({ searchParams }: PageProps<"/admin/blog">) {
  await requirePermission("blog:moderate");
  const sp = await searchParams;
  const tabKey = strParam(sp.tab);
  const [, , status] = TABS.find(([k]) => k === tabKey) ?? TABS[0];
  const page = pageParam(sp.trang);

  const [counts, rows, ai] = await Promise.all([
    db.blogPost.groupBy({ by: ["status"], _count: true }),
    db.blogPost.findMany({
      where: { status },
      select: {
        id: true,
        slug: true,
        title: true,
        excerpt: true,
        body: true,
        category: true,
        coverKey: true,
        rejectReason: true,
        likeCount: true,
        commentCount: true,
        updatedAt: true,
        aiAssisted: true,
        aiReview: true,
        author: { select: { id: true, name: true, email: true, blockedAt: true } },
      },
      // Chờ duyệt: bài cũ nhất trước để không ai phải chờ lâu
      orderBy: { updatedAt: status === "PENDING" ? "asc" : "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE + 1,
    }),
    aiEnabled(),
  ]);
  const count = (s: BlogStatus) => counts.find((c) => c.status === s)?._count ?? 0;
  const posts = rows.slice(0, PER_PAGE);
  const href = (p: number) => `/admin/blog?${new URLSearchParams({ ...(tabKey && { tab: tabKey }), ...(p > 1 && { trang: String(p) }) })}`;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Duyệt blog</h1>
      <p className="max-w-2xl text-sm text-stone-600">
        Bài người dùng gửi chỉ hiện trên{" "}
        <Link href="/blog" className="text-brand underline">
          /blog
        </Link>{" "}
        sau khi được duyệt. Bài đã đăng mà tác giả sửa sẽ quay lại hàng chờ. Từ chối hoặc gỡ bài thì ghi lý do để tác giả sửa.
      </p>

      <nav className="flex flex-wrap gap-2 text-sm">
        {TABS.map(([k, label, s]) => (
          <Link
            key={k}
            href={k ? `/admin/blog?tab=${k}` : "/admin/blog"}
            className={`rounded-full px-4 py-1.5 font-semibold ${k === tabKey ? "bg-stone-900 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200"}`}
          >
            {label} <span className="opacity-60">{count(s)}</span>
          </Link>
        ))}
      </nav>

      {ai && status === "PENDING" && posts.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-violet-50/60 px-4 py-3 text-sm text-stone-600 ring-1 ring-violet-100">
          <span>AI đọc trước và ghi chú spam, ngôn từ, quảng cáo trá hình… Bạn vẫn là người quyết định.</span>
          <AiReviewButton action={aiReviewPendingBlog} label="Kiểm tra 5 bài chưa kiểm tra" />
        </div>
      )}

      {posts.length === 0 ? (
        <p className="rounded-2xl bg-white p-10 text-center text-sm text-stone-500">Không có bài nào.</p>
      ) : (
        <BulkForm
          enabled={status === "PENDING"}
          actions={[
            { label: "Duyệt đăng", action: bulkModerateBlog.bind(null, "approve"), tone: "primary", confirm: "Đăng {n} bài? Nên đọc qua từng bài trước." },
            { label: "Từ chối", action: bulkModerateBlog.bind(null, "reject"), tone: "danger", ask: "Lý do từ chối (các tác giả đều thấy):" },
          ]}
        >
        <ul className="space-y-4">
          {posts.map((p) => (
            <li key={p.id} id={`bai-${p.id}`} className="scroll-mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200">
              <div className="flex flex-col gap-4 sm:flex-row">
                {status === "PENDING" && <BulkCheck value={p.id} />}
                {p.coverKey && <img src={blogImageUrl(p.coverKey, "sm")} alt="" className="aspect-[16/10] w-full shrink-0 rounded-xl object-cover sm:w-40" />}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                    <Pill tone="stone">{blogCategoryLabel(p.category)}</Pill>
                    <span>
                      {p.author.name} · {p.author.email}
                    </span>
                    {p.author.blockedAt && <Pill tone="red">Tác giả bị khóa</Pill>}
                    {p.aiAssisted && <Pill tone="stone"><Icon name="sparkle" /> Có dùng Trợ lý AI</Pill>}
                    <span>· {formatBlogDate(p.updatedAt)}</span>
                  </div>
                  <p className="mt-2 font-semibold">{p.title}</p>
                  <p className="mt-1 text-sm text-stone-600">{p.excerpt}</p>
                  {p.rejectReason && <p className="mt-2 text-xs text-rose-700">Lý do: {p.rejectReason}</p>}
                  {status === "PENDING" && asAiReview(p.aiReview) && <AiReviewBox review={asAiReview(p.aiReview)!} />}
                  {status === "PUBLISHED" && (
                    <p className="mt-1 text-xs text-stone-500">
                      <Icon name="heart" className="fill-current" /> {p.likeCount} · <Icon name="comment" /> {p.commentCount} ·{" "}
                      <Link href={`/blog/${p.slug}`} className="text-brand underline">
                        Xem trên blog
                      </Link>
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {status !== "PUBLISHED" && (
                      <ActionButton tone="primary" action={moderateBlogPost.bind(null, p.id, "approve", undefined)}>
                        Duyệt đăng
                      </ActionButton>
                    )}
                    {status === "PENDING" && <RejectButton postId={p.id} mode="reject" suggestion={asAiReview(p.aiReview)?.suggestion} />}
                    {ai && status === "PENDING" && (
                      <AiReviewButton action={aiReviewBlogPost.bind(null, p.id)} label={p.aiReview ? "Kiểm tra lại" : "AI kiểm tra"} />
                    )}
                    {status === "PUBLISHED" && <RejectButton postId={p.id} mode="unpublish" />}
                    <ActionButton tone="danger" confirm="Xóa hẳn bài này cùng bình luận?" action={deleteBlogPost.bind(null, p.id)}>
                      Xóa
                    </ActionButton>
                  </div>
                </div>
              </div>
              {/* Đọc toàn văn trước khi duyệt; nền tối như trên blog để thấy đúng bài sẽ hiện ra */}
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-semibold text-stone-600">Đọc toàn bài</summary>
                <div className="mt-3 rounded-xl border border-stone-200 bg-white p-5 sm:p-8">
                  <BlogBody body={p.body} />
                </div>
              </details>
            </li>
          ))}
        </ul>
        </BulkForm>
      )}
      <Pagination page={page} hasMore={rows.length > PER_PAGE} href={href} />
    </div>
  );
}
