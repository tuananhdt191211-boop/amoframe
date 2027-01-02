import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import { moderateAdminComment } from "@/app/actions/admin-comments";
import { bulkModerateComments } from "@/app/actions/admin-bulk";
import { COMMENT_PERM, COMMENT_SOURCE, type CommentKind } from "@/lib/admin-audit";
import { requirePanelUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { notFound } from "next/navigation";
import { ActionButton } from "../ActionButton";
import { BulkCheck, BulkForm } from "../BulkForm";
import { Card, Empty, FilterPills, PageHeader, Pagination, Pill, SearchBox, dateTimeFmt, pageParam, strParam } from "../ui";

export const metadata = { title: "Bình luận" };

const PAGE = 50;
/** Dấu hiệu quảng cáo / lừa đảo hay gặp trong bình luận */
const SPAM_WORDS = ["http", "www.", ".com", ".vn", ".net", "zalo", "telegram", "inbox", "kết bạn", "vay ", "casino", "nhà cái"];
const PHONE_RE = /(?:\+?84|0)(?:[\s.-]?\d){8,10}/;
const LINK_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|vn|net|xyz|top)\b)/i;

const FILTERS = [
  ["", "Đang hiện"],
  ["nghi-spam", "Nghi spam"],
  ["da-an", "Đã ẩn"],
  ["tat-ca", "Tất cả"],
] as const;

type Row = { kind: CommentKind; id: string; body: string; hidden: boolean; createdAt: Date; user: { id: string; name: string; email: string }; where: string; href: string; reply: boolean };

/**
 * Bình luận mới nhất của ba nguồn (ảnh Studio, Blog, Cộng đồng), mỗi nguồn chỉ hiện khi người xem có quyền kiểm duyệt nguồn đó.
 * Lọc nghi spam (có link / từ khóa quảng cáo), tìm theo nội dung hoặc email, ẩn / hiện / xóa từng cái hoặc hàng loạt.
 */
export default async function CommentsPage({ searchParams }: PageProps<"/admin/comments">) {
  const user = await requirePanelUser();
  const kinds = (Object.keys(COMMENT_PERM) as CommentKind[]).filter((k) => hasPermission(user, COMMENT_PERM[k]));
  if (!kinds.length) notFound();
  const sp = await searchParams;
  const q = strParam(sp.q);
  const loc = strParam(sp.loc);
  const want = strParam(sp.nguon);
  const sources = kinds.filter((k) => !want || k === want);
  const page = pageParam(sp.trang);
  const take = Math.min(page, 20) * PAGE + 1;

  const where = {
    ...(loc === "" && { hiddenAt: null }),
    ...(loc === "da-an" && { hiddenAt: { not: null } }),
    ...(loc === "nghi-spam" && { OR: SPAM_WORDS.map((w) => ({ body: { contains: w, mode: "insensitive" as const } })) }),
    ...(q && {
      AND: [{ OR: [{ body: { contains: q, mode: "insensitive" as const } }, { user: { email: { contains: q, mode: "insensitive" as const } } }] }],
    }),
  };
  const userSel = { select: { id: true, name: true, email: true } } as const;
  const base = { id: true, body: true, hiddenAt: true, createdAt: true, parentId: true, user: userSel } as const;

  const [studio, blog, feed] = await Promise.all([
    sources.includes("studio")
      ? db.studioComment.findMany({
          where,
          orderBy: { createdAt: "desc" },
          take,
          select: { ...base, media: { select: { album: { select: { title: true, slug: true, profile: { select: { username: true } } } } } } },
        })
      : [],
    sources.includes("blog")
      ? db.blogComment.findMany({ where, orderBy: { createdAt: "desc" }, take, select: { ...base, post: { select: { title: true, slug: true } } } })
      : [],
    sources.includes("feed")
      ? db.feedComment.findMany({ where, orderBy: { createdAt: "desc" }, take, select: { ...base, post: { select: { id: true, title: true, body: true } } } })
      : [],
  ]);

  const rows: Row[] = [
    ...studio.map((c) => ({
      kind: "studio" as const,
      id: c.id,
      body: c.body,
      hidden: !!c.hiddenAt,
      createdAt: c.createdAt,
      user: c.user,
      reply: !!c.parentId,
      where: `Album ${c.media.album.title}`,
      href: `/studio/${c.media.album.profile.username}/${c.media.album.slug}`,
    })),
    ...blog.map((c) => ({
      kind: "blog" as const,
      id: c.id,
      body: c.body,
      hidden: !!c.hiddenAt,
      createdAt: c.createdAt,
      user: c.user,
      reply: !!c.parentId,
      where: c.post.title,
      href: `/blog/${c.post.slug}`,
    })),
    ...feed.map((c) => ({
      kind: "feed" as const,
      id: c.id,
      body: c.body,
      hidden: !!c.hiddenAt,
      createdAt: c.createdAt,
      user: c.user,
      reply: !!c.parentId,
      where: c.post.title || c.post.body.slice(0, 50) || "Bài ảnh",
      href: `/community/${c.post.id}`,
    })),
  ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const shown = rows.slice((page - 1) * PAGE, page * PAGE);
  const hasMore = rows.length > page * PAGE && page < 20;
  const params = { q, loc, nguon: want };
  const href = (p: number) => `/admin/comments?${new URLSearchParams({ ...params, trang: String(p) })}`;

  return (
    <div className="space-y-5">
      <PageHeader title="Bình luận" sub="Bình luận mới nhất ở ảnh Studio, Blog và Cộng đồng. Ẩn thì chỉ người viết còn thấy; xóa thì mất luôn cả các trả lời." />
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox placeholder="Nội dung hoặc email người viết…" q={q} hidden={Object.fromEntries(Object.entries({ loc, nguon: want }).filter(([, v]) => v))} />
        <FilterPills options={FILTERS} active={loc} href={(v) => `/admin/comments?${new URLSearchParams({ ...params, loc: v })}`} />
      </div>
      {kinds.length > 1 && (
        <FilterPills
          options={[["", "Mọi nguồn"], ...kinds.map((k) => [k, COMMENT_SOURCE[k]] as const)]}
          active={want}
          href={(v) => `/admin/comments?${new URLSearchParams({ ...params, nguon: v })}`}
        />
      )}

      <Card>
        <BulkForm
          actions={[
            { label: "Ẩn", action: bulkModerateComments.bind(null, "hide"), tone: "danger" },
            { label: "Hiện lại", action: bulkModerateComments.bind(null, "show") },
            { label: "Xóa", action: bulkModerateComments.bind(null, "delete"), tone: "danger", confirm: "Xóa hẳn {n} bình luận (kèm các trả lời)?" },
          ]}
        >
          <ul className="divide-y divide-stone-100">
            {shown.map((c) => (
              <li key={`${c.kind}:${c.id}`} className="flex gap-3 py-3">
                <div className="pt-1">
                  <BulkCheck value={`${c.kind}:${c.id}`} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                    <Pill tone="stone">{COMMENT_SOURCE[c.kind]}</Pill>
                    <Link href={`/admin/users/${c.user.id}`} className="font-semibold text-stone-800 hover:underline">
                      {c.user.name || c.user.email}
                    </Link>
                    <span>{dateTimeFmt.format(c.createdAt)}</span>
                    {c.reply && <span>· trả lời</span>}
                    {c.hidden && <Pill tone="red">Đã ẩn</Pill>}
                    {LINK_RE.test(c.body) && <Pill tone="amber">Có link</Pill>}
                    {PHONE_RE.test(c.body) && <Pill tone="amber">Có số ĐT</Pill>}
                  </div>
                  <p className={`mt-1 whitespace-pre-line break-words text-sm ${c.hidden ? "text-stone-400 line-through" : ""}`}>{c.body}</p>
                  <a href={c.href} target="_blank" rel="noopener" className="mt-0.5 block truncate text-xs text-brand hover:underline">
                    {c.where} <Icon name="external" />
                  </a>
                </div>
                <div className="flex shrink-0 flex-col gap-1.5">
                  {c.hidden ? (
                    <ActionButton action={moderateAdminComment.bind(null, c.kind, c.id, "show")}>Hiện lại</ActionButton>
                  ) : (
                    <ActionButton tone="danger" action={moderateAdminComment.bind(null, c.kind, c.id, "hide")}>
                      Ẩn
                    </ActionButton>
                  )}
                  <ActionButton tone="danger" confirm="Xóa hẳn bình luận này (kèm các trả lời)?" action={moderateAdminComment.bind(null, c.kind, c.id, "delete")}>
                    Xóa
                  </ActionButton>
                </div>
              </li>
            ))}
          </ul>
          {shown.length === 0 && <Empty>Không có bình luận nào khớp bộ lọc.</Empty>}
        </BulkForm>
      </Card>
      <Pagination page={page} hasMore={hasMore} href={href} />
    </div>
  );
}
