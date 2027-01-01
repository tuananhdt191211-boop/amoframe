/* eslint-disable @next/next/no-img-element -- ảnh đã được nén sẵn khi tải lên */
import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import type { ReactNode } from "react";
import { moderatePhoto } from "@/app/actions/admin";
import { cancelLetterOrder, cancelStudioOrder, cancelStudioPlanOrder, confirmLetterOrder, confirmStudioOrder, confirmStudioPlanOrder } from "@/app/actions/admin-studio";
import { moderateBlogPost } from "@/app/actions/blog";
import { adminDismissFeedReports, adminSetFeedHidden } from "@/app/actions/community";
import { moderateVendor } from "@/app/actions/vendors";
import { provinceName } from "@/lib/vendors";
import { QUEUES, type QueueKey, queueCounts, totalQueued } from "@/lib/admin-queues";
import { requirePanelUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { photoUrl } from "@/lib/media";
import { orderCutoff } from "@/lib/payments";
import { hasPermission } from "@/lib/permissions";
import { PLANS, formatVnd } from "@/lib/plans";
import { STUDIO_PLANS } from "@/lib/studio-plans";
import { ActionButton } from "../ActionButton";
import { RejectButton } from "../blog/RejectButton";
import { ConfirmButton } from "../orders/ConfirmButton";
import { PromptButton } from "../PromptButton";
import { Card, Empty, PageHeader, dateTimeFmt } from "../ui";

export const metadata = { title: "Cần xử lý" };

const SHOW = 6;

/**
 * Một hộp gom mọi hàng chờ người này được phép xử lý, mỗi hàng vài mục mới nhất kèm nút xử lý nhanh.
 * Việc cần xem kỹ (ảnh bị báo cáo, yêu cầu nhận trang có ảnh xác minh) thì dẫn sang trang riêng.
 */
export default async function InboxPage() {
  const user = await requirePanelUser();
  const counts = await queueCounts(user);
  const can = (k: QueueKey) => k in counts;
  const total = totalQueued(counts);
  const cutoff = orderCutoff();

  const [photos, orders, studioOrders, studioPlanOrders, letterOrders, blog, feed, vendors, claims, owed] = await Promise.all([
    can("photos")
      ? db.photo.findMany({
          where: { shareStatus: "PENDING" },
          orderBy: { createdAt: "asc" },
          take: 12,
          select: { id: true, storageKey: true, wedding: { select: { groomName: true, brideName: true } } },
        })
      : [],
    can("orders")
      ? db.order.findMany({
          where: { status: "PENDING", createdAt: { gt: cutoff } },
          orderBy: { createdAt: "desc" },
          take: SHOW,
          select: { id: true, code: true, plan: true, amount: true, paidAmount: true, createdAt: true, wedding: { select: { groomName: true, brideName: true } } },
        })
      : [],
    can("studioOrders")
      ? db.studioOrder.findMany({
          where: { status: "PENDING", createdAt: { gt: cutoff } },
          orderBy: { createdAt: "desc" },
          take: SHOW,
          select: { id: true, code: true, amount: true, paidAmount: true, createdAt: true, album: { select: { title: true, profile: { select: { displayName: true } } } } },
        })
      : [],
    can("studioPlanOrders")
      ? db.studioPlanOrder.findMany({
          where: { status: "PENDING", createdAt: { gt: cutoff } },
          orderBy: { createdAt: "desc" },
          take: SHOW,
          select: { id: true, code: true, plan: true, months: true, amount: true, paidAmount: true, createdAt: true, profile: { select: { displayName: true } } },
        })
      : [],
    can("letterOrders")
      ? db.letterOrder.findMany({
          where: { status: "PENDING", createdAt: { gt: cutoff } },
          orderBy: { createdAt: "desc" },
          take: SHOW,
          select: { id: true, code: true, amount: true, paidAmount: true, createdAt: true, user: { select: { email: true } } },
        })
      : [],
    can("blog")
      ? db.blogPost.findMany({
          where: { status: "PENDING" },
          orderBy: { updatedAt: "asc" },
          take: SHOW,
          select: { id: true, title: true, updatedAt: true, author: { select: { name: true } } },
        })
      : [],
    can("community")
      ? db.feedPost.findMany({
          where: { reports: { some: { resolvedAt: null } } },
          orderBy: { createdAt: "desc" },
          take: SHOW,
          select: {
            id: true,
            title: true,
            body: true,
            hiddenAt: true,
            author: { select: { name: true } },
            reports: { where: { resolvedAt: null }, select: { reason: true } },
          },
        })
      : [],
    can("vendors")
      ? db.vendor.findMany({
          where: { status: "PENDING" },
          orderBy: { updatedAt: "asc" },
          take: SHOW,
          select: { id: true, name: true, slug: true, province: true, owner: { select: { email: true } } },
        })
      : [],
    can("vendors") ? db.vendorClaim.count({ where: { status: "PENDING" } }) : 0,
    can("payouts") ? db.studioOrder.aggregate({ where: { status: "PAID", payoutAt: null }, _sum: { amount: true } }) : null,
  ]);
  const canConfirm = hasPermission(user, "order:confirm");
  const reportedPhotos = can("photos") ? (counts.photos ?? 0) - photos.length : 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Cần xử lý" sub={total ? `${total} việc đang chờ` : "Không còn việc nào đang chờ."} />

      <div className="flex flex-wrap gap-2">
        {(Object.keys(counts) as QueueKey[]).map((k) => (
          <Link
            key={k}
            href={QUEUES[k].href}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm ${counts[k] ? "bg-rose-50 font-semibold text-rose-700" : "bg-white text-stone-500"}`}
          >
            {QUEUES[k].label}: {counts[k]}
          </Link>
        ))}
      </div>

      {total === 0 && (
        <Card>
          <Empty><Icon name="check" /> Mọi thứ đã được xử lý.</Empty>
        </Card>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        {orders.length > 0 && (
          <Queue k="orders" count={counts.orders}>
            <ul className="divide-y divide-stone-100 text-sm">
              {orders.map((o) => {
                const left = o.amount - (o.paidAmount ?? 0);
                return (
                  <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <span className="font-mono font-semibold">{o.code}</span> · {PLANS[o.plan].label} · <b>{formatVnd(o.amount)}</b>
                      <p className="truncate text-xs text-stone-500">
                        {o.wedding.groomName} &amp; {o.wedding.brideName} · {dateTimeFmt.format(o.createdAt)}
                      </p>
                    </div>
                    {canConfirm && <ConfirmButton orderId={o.id} code={o.code} amount={formatVnd(left)} />}
                  </li>
                );
              })}
            </ul>
          </Queue>
        )}

        {studioOrders.length > 0 && (
          <Queue k="studioOrders" count={counts.studioOrders}>
            <ul className="divide-y divide-stone-100 text-sm">
              {studioOrders.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <span className="font-mono font-semibold">{o.code}</span> · <b>{formatVnd(o.amount)}</b>
                    <p className="truncate text-xs text-stone-500">
                      {o.album.title} · {o.album.profile.displayName} · {dateTimeFmt.format(o.createdAt)}
                    </p>
                  </div>
                  {canConfirm && (
                    <div className="flex gap-2">
                      <PromptButton
                        tone="primary"
                        question={`Xác nhận đã nhận ${formatVnd(o.amount - (o.paidAmount ?? 0))} cho đơn ${o.code}?\nGhi chú:`}
                        action={confirmStudioOrder.bind(null, o.id)}
                      >
                        <Icon name="check" /> Đã nhận
                      </PromptButton>
                      <ActionButton tone="danger" confirm={`Hủy đơn ${o.code}?`} action={cancelStudioOrder.bind(null, o.id)}>
                        Hủy
                      </ActionButton>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Queue>
        )}

        {studioPlanOrders.length > 0 && (
          <Queue k="studioPlanOrders" count={counts.studioPlanOrders}>
            <ul className="divide-y divide-stone-100 text-sm">
              {studioPlanOrders.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <span className="font-mono font-semibold">{o.code}</span> · {STUDIO_PLANS[o.plan].label} {o.months} tháng · <b>{formatVnd(o.amount)}</b>
                    <p className="truncate text-xs text-stone-500">
                      {o.profile.displayName} · {dateTimeFmt.format(o.createdAt)}
                    </p>
                  </div>
                  {canConfirm && (
                    <div className="flex gap-2">
                      <PromptButton
                        tone="primary"
                        question={`Xác nhận đã nhận ${formatVnd(o.amount - (o.paidAmount ?? 0))} cho đơn ${o.code}?\nGhi chú:`}
                        action={confirmStudioPlanOrder.bind(null, o.id)}
                      >
                        <Icon name="check" /> Đã nhận
                      </PromptButton>
                      <ActionButton tone="danger" confirm={`Hủy đơn ${o.code}?`} action={cancelStudioPlanOrder.bind(null, o.id)}>
                        Hủy
                      </ActionButton>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Queue>
        )}

        {letterOrders.length > 0 && (
          <Queue k="letterOrders" count={counts.letterOrders}>
            <ul className="divide-y divide-stone-100 text-sm">
              {letterOrders.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <span className="font-mono font-semibold">{o.code}</span> · <b>{formatVnd(o.amount)}</b>
                    <p className="truncate text-xs text-stone-500">
                      {o.user.email} · {dateTimeFmt.format(o.createdAt)}
                    </p>
                  </div>
                  {canConfirm && (
                    <div className="flex gap-2">
                      <PromptButton tone="primary" question={`Xác nhận đã nhận ${formatVnd(o.amount - (o.paidAmount ?? 0))} cho đơn ${o.code}?\nGhi chú:`} action={confirmLetterOrder.bind(null, o.id)}>
                        <Icon name="check" /> Đã nhận
                      </PromptButton>
                      <ActionButton tone="danger" confirm={`Hủy đơn ${o.code}?`} action={cancelLetterOrder.bind(null, o.id)}>
                        Hủy
                      </ActionButton>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Queue>
        )}

        {!!counts.payouts && owed && (
          <Queue k="payouts" count={counts.payouts}>
            <p className="text-sm">
              Còn <b className="tabular-nums">{formatVnd(owed._sum.amount ?? 0)}</b> tiền bán ảnh phải chuyển cho {counts.payouts} thợ.
            </p>
          </Queue>
        )}

        {(photos.length > 0 || reportedPhotos > 0) && (
          <Queue k="photos" count={counts.photos} wide>
            {photos.length > 0 && (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {photos.map((p) => (
                  <li key={p.id} className="overflow-hidden rounded-xl border border-stone-200">
                    <img src={photoUrl(p.storageKey, "sm")} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                    <div className="space-y-1.5 p-2">
                      <p className="truncate text-xs text-stone-500">
                        {p.wedding.groomName} &amp; {p.wedding.brideName}
                      </p>
                      <div className="flex gap-1.5">
                        <ActionButton tone="primary" action={moderatePhoto.bind(null, p.id, true)}>
                          Duyệt
                        </ActionButton>
                        <ActionButton tone="danger" action={moderatePhoto.bind(null, p.id, false)}>
                          Từ chối
                        </ActionButton>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {reportedPhotos > 0 && (
              <p className="mt-3 text-sm">
                Có {reportedPhotos} ảnh đang công khai bị báo cáo.{" "}
                <Link href="/admin/moderation?tab=bao-cao" className="font-semibold text-brand">
                  Xem từng ảnh <Icon name="arrowRight" />
                </Link>
              </p>
            )}
          </Queue>
        )}

        {blog.length > 0 && (
          <Queue k="blog" count={counts.blog}>
            <ul className="divide-y divide-stone-100 text-sm">
              {blog.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <Link href={`/admin/blog#bai-${b.id}`} className="font-semibold hover:underline">
                      {b.title || "(chưa có tiêu đề)"}
                    </Link>
                    <p className="truncate text-xs text-stone-500">
                      {b.author.name} · sửa {dateTimeFmt.format(b.updatedAt)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <ActionButton tone="primary" confirm={`Đăng bài "${b.title}"? Nên đọc qua trước ở trang Blog.`} action={moderateBlogPost.bind(null, b.id, "approve", "")}>
                      Duyệt
                    </ActionButton>
                    <RejectButton postId={b.id} mode="reject" />
                  </div>
                </li>
              ))}
            </ul>
          </Queue>
        )}

        {feed.length > 0 && (
          <Queue k="community" count={counts.community}>
            <ul className="divide-y divide-stone-100 text-sm">
              {feed.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <a href={`/community/${f.id}`} target="_blank" rel="noopener" className="font-semibold hover:underline">
                      {f.title || f.body?.slice(0, 60) || "(bài ảnh)"}
                    </a>
                    <p className="truncate text-xs text-stone-500">
                      {f.author.name} · {f.reports.length} báo cáo: {[...new Set(f.reports.map((r) => r.reason))].join(", ")}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {!f.hiddenAt && (
                      <ActionButton tone="danger" action={adminSetFeedHidden.bind(null, f.id, true)}>
                        Ẩn bài
                      </ActionButton>
                    )}
                    <ActionButton action={adminDismissFeedReports.bind(null, f.id)}>Giữ bài</ActionButton>
                  </div>
                </li>
              ))}
            </ul>
          </Queue>
        )}

        {(vendors.length > 0 || claims > 0) && (
          <Queue k="vendors" count={counts.vendors}>
            <ul className="divide-y divide-stone-100 text-sm">
              {vendors.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <Link href="/admin/vendors" className="font-semibold hover:underline">
                      {v.name}
                    </Link>
                    <p className="truncate text-xs text-stone-500">
                      {provinceName(v.province)} · {v.owner?.email ?? "nhập sẵn"}
                    </p>
                  </div>
                  <ActionButton tone="primary" confirm={`Duyệt trang "${v.name}"?`} action={moderateVendor.bind(null, v.id, "approve", "")}>
                    Duyệt
                  </ActionButton>
                </li>
              ))}
            </ul>
            {claims > 0 && (
              <p className="mt-3 text-sm">
                {claims} yêu cầu nhận trang chờ đối chiếu ảnh xác minh.{" "}
                <Link href="/admin/vendors?tab=nhan-trang" className="font-semibold text-brand">
                  Mở <Icon name="arrowRight" />
                </Link>
              </p>
            )}
          </Queue>
        )}
      </div>
    </div>
  );
}

function Queue({ k, count, wide, children }: { k: QueueKey; count?: number; wide?: boolean; children: ReactNode }) {
  const q = QUEUES[k];
  return (
    <Card
      className={wide ? "xl:col-span-2" : ""}
      title={
        <>
          {q.label} <span className="ml-1 rounded-full bg-rose-500 px-1.5 text-xs font-bold text-white">{count ?? 0}</span>
        </>
      }
      action={
        <Link href={q.href} className="text-xs font-semibold text-brand hover:underline">
          Tất cả <Icon name="arrowRight" />
        </Link>
      }
    >
      {children}
    </Card>
  );
}
