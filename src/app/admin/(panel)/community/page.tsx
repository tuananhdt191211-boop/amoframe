/* eslint-disable @next/next/no-img-element -- ảnh cộng đồng đã nén sẵn khi tải lên */
import Link from "next/link";
import { adminDeleteFeedPost, adminDismissFeedReports, adminSetFeedHidden } from "@/app/actions/community";
import type { Prisma } from "@/generated/prisma/client";
import { feedImageUrl, topicLabel } from "@/lib/community";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { bulkFeedReports } from "@/app/actions/admin-bulk";
import { ActionButton } from "../ActionButton";
import { BulkCheck, BulkForm } from "../BulkForm";
import { Pagination, Pill, pageParam, strParam } from "../ui";
import { Icon } from "@/components/MenuIcon";

export const metadata = { title: "Cộng đồng" };

const TABS: [key: string, label: string, where: Prisma.FeedPostWhereInput][] = [
  ["", "Bị báo cáo", { reports: { some: { resolvedAt: null } } }],
  ["tat-ca", "Tất cả bài", {}],
  ["da-an", "Đã ẩn", { hiddenAt: { not: null } }],
];
const PER_PAGE = 20;

export default async function CommunityModerationPage({ searchParams }: PageProps<"/admin/community">) {
  await requirePermission("community:moderate");
  const sp = await searchParams;
  const tabKey = strParam(sp.tab);
  const [, , where] = TABS.find(([k]) => k === tabKey) ?? TABS[0];
  const page = pageParam(sp.trang);

  const [counts, rows] = await Promise.all([
    Promise.all(TABS.map(([, , w]) => db.feedPost.count({ where: w }))),
    db.feedPost.findMany({
      where,
      select: {
        id: true,
        kind: true,
        title: true,
        body: true,
        topic: true,
        likeCount: true,
        commentCount: true,
        hiddenAt: true,
        createdAt: true,
        author: { select: { name: true, email: true, blockedAt: true } },
        images: { select: { id: true, key: true }, orderBy: { sortOrder: "asc" }, take: 4 },
        reports: { where: { resolvedAt: null }, select: { reason: true, user: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE + 1,
    }),
  ]);
  const posts = rows.slice(0, PER_PAGE);
  const href = (p: number) => `/admin/community?${new URLSearchParams({ ...(tabKey && { tab: tabKey }), ...(p > 1 && { trang: String(p) }) })}`;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Cộng đồng</h1>
      <p className="max-w-2xl text-sm text-stone-600">
        Bài trên{" "}
        <Link href="/community" className="text-brand underline">
          /community
        </Link>{" "}
        hiện ngay khi đăng. Người xem báo cáo bài vi phạm; ẩn bài thì nó biến mất khỏi bảng tin, giữ bài thì bỏ qua các báo cáo.
      </p>

      <nav className="flex flex-wrap gap-2 text-sm">
        {TABS.map(([k, label], i) => (
          <Link
            key={k}
            href={k ? `/admin/community?tab=${k}` : "/admin/community"}
            className={`rounded-full px-4 py-1.5 font-semibold ${k === tabKey ? "bg-stone-900 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200"}`}
          >
            {label} <span className="opacity-60">{counts[i]}</span>
          </Link>
        ))}
      </nav>

      {posts.length === 0 ? (
        <p className="rounded-2xl bg-white p-10 text-center text-sm text-stone-500">Không có bài nào.</p>
      ) : (
        <BulkForm
          enabled={tabKey === ""}
          actions={[
            { label: "Ẩn bài", action: bulkFeedReports.bind(null, true), tone: "danger", confirm: "Ẩn {n} bài khỏi bảng tin?" },
            { label: "Giữ bài, bỏ qua báo cáo", action: bulkFeedReports.bind(null, false) },
          ]}
        >
        <ul className="space-y-4">
          {posts.map((p) => (
            <li key={p.id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200">
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                {tabKey === "" && <BulkCheck value={p.id} />}
                <Pill tone="stone">{p.kind === "WORK" ? "Tác phẩm" : `Bàn luận · ${topicLabel(p.topic)}`}</Pill>
                {p.hiddenAt && <Pill tone="red">Đã ẩn</Pill>}
                <span>
                  {p.author.name} · {p.author.email}
                </span>
                {p.author.blockedAt && <Pill tone="red">Tác giả bị khóa</Pill>}
                <span>· {p.createdAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</span>
                <span>
                  · <Icon name="heart" className="fill-current" /> {p.likeCount} · <Icon name="comment" /> {p.commentCount}
                </span>
              </div>
              {p.title && <p className="mt-2 font-semibold">{p.title}</p>}
              {p.body && <p className="mt-1 line-clamp-4 whitespace-pre-line text-sm text-stone-600">{p.body}</p>}
              {p.images.length > 0 && (
                <div className="mt-3 flex gap-2">
                  {p.images.map((img) => (
                    <img key={img.id} src={feedImageUrl(img.key, "sm")} alt="" className="h-24 w-24 rounded-lg object-cover" />
                  ))}
                </div>
              )}
              {p.reports.length > 0 && (
                <ul className="mt-3 space-y-1 rounded-xl bg-rose-50 p-3 text-xs text-rose-800">
                  {p.reports.map((r, i) => (
                    <li key={i}>
                      <Icon name="flag" /> {r.reason} <span className="opacity-70">· {r.user.name}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {!p.hiddenAt && (
                  <Link href={`/community/${p.id}`} target="_blank" className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-semibold text-stone-700 hover:border-stone-500">
                    Xem bài <Icon name="external" />
                  </Link>
                )}
                {p.hiddenAt ? (
                  <ActionButton action={adminSetFeedHidden.bind(null, p.id, false)}>Hiện lại</ActionButton>
                ) : (
                  <ActionButton tone="danger" action={adminSetFeedHidden.bind(null, p.id, true)}>
                    Ẩn bài
                  </ActionButton>
                )}
                {p.reports.length > 0 && !p.hiddenAt && <ActionButton action={adminDismissFeedReports.bind(null, p.id)}>Giữ bài, bỏ qua báo cáo</ActionButton>}
                <ActionButton tone="danger" confirm="Xóa hẳn bài này cùng ảnh và bình luận?" action={adminDeleteFeedPost.bind(null, p.id)}>
                  Xóa hẳn
                </ActionButton>
              </div>
            </li>
          ))}
        </ul>
        </BulkForm>
      )}
      <Pagination page={page} hasMore={rows.length > PER_PAGE} href={href} />
    </div>
  );
}
