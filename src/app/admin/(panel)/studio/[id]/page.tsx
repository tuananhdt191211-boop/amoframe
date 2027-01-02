import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import { notFound } from "next/navigation";
import { adminRemoveStudioDomain, endStudioPlan, setStudioHidden, setStudioNote } from "@/app/actions/admin-studio";
import { actionLabel } from "@/lib/admin-audit";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { formatVnd } from "@/lib/plans";
import { STUDIO_PLANS, activeStudioPlan } from "@/lib/studio-plans";
import { DEFAULT_STORAGE_GB, ROLE_LABEL, storageLimitOf } from "@/lib/studio-tags";
import { bankName } from "@/lib/vietqr";
import { ActionButton } from "../../ActionButton";
import { PromptButton } from "../../PromptButton";
import { Card, Empty, Pill, Stat, bytesLabel, dateFmt, dateTimeFmt } from "../../ui";
import { ADMIN_VIDEO_SELECT, VideoTable } from "../VideoTable";
import { StorageLimitForm } from "./StorageLimitForm";

export const metadata = { title: "Chi tiết Studio" };

const VISIBILITY = { PUBLIC: ["Công khai", "green"], PASSCODE: ["Mã PIN", "amber"], PRIVATE: ["Riêng tư", "stone"] } as const;

/** Một hồ sơ Creator Studio: chủ, album, tiền bán ảnh, tên miền, lịch / hợp đồng, lịch sử quản trị; ẩn hồ sơ vi phạm */
export default async function AdminStudioDetail({ params }: PageProps<"/admin/studio/[id]">) {
  const actor = await requirePermission("studio:read");
  const { id } = await params;
  const canManage = hasPermission(actor, "studio:manage");
  const canEditAlbums = hasPermission(actor, "studio:edit_any");
  const p = await db.creatorProfile.findUnique({
    where: { id },
    select: {
      id: true,
      username: true,
      displayName: true,
      role: true,
      bio: true,
      location: true,
      contactZalo: true,
      isPublic: true,
      adminHiddenAt: true,
      adminNote: true,
      storageBytes: true,
      storageLimitGb: true,
      studioPlan: true,
      studioPlanUntil: true,
      bookingEnabled: true,
      bankBin: true,
      bankAccountNo: true,
      bankAccountName: true,
      createdAt: true,
      user: { select: { id: true, email: true, name: true, blockedAt: true } },
      domain: { select: { host: true, verifiedAt: true, checkedAt: true, lastError: true } },
      albums: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          slug: true,
          title: true,
          visibility: true,
          allowDownload: true,
          unlockPriceVnd: true,
          viewCount: true,
          createdAt: true,
          _count: { select: { items: true, orders: true } },
        },
      },
      _count: { select: { followers: true, bookings: true, contracts: true, feedPosts: true } },
    },
  });
  if (!p) notFound();

  const [sold, owed, logs, videos] = await Promise.all([
    db.studioOrder.aggregate({ where: { status: "PAID", album: { profileId: id } }, _sum: { amount: true }, _count: true }),
    db.studioOrder.aggregate({ where: { status: "PAID", payoutAt: null, album: { profileId: id } }, _sum: { amount: true } }),
    hasPermission(actor, "audit:read")
      ? db.adminAuditLog.findMany({
          where: { targetId: id },
          orderBy: { createdAt: "desc" },
          take: 10,
          select: { id: true, action: true, note: true, createdAt: true, actor: { select: { name: true, email: true } } },
        })
      : null,
    db.studioAlbumVideo.findMany({ where: { album: { profileId: id } }, orderBy: { createdAt: "desc" }, take: 200, select: ADMIN_VIDEO_SELECT }),
  ]);
  const limit = Number(storageLimitOf(p));
  const plan = activeStudioPlan(p);
  const pct = Math.min(100, Math.round((Number(p.storageBytes) / limit) * 100));

  return (
    <div className="space-y-6">
      <Link href="/admin/studio" className="text-sm font-semibold text-brand">
        <Icon name="arrowLeft" /> Creator Studio
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold">{p.displayName}</h1>
            <Pill tone="stone">{ROLE_LABEL[p.role]}</Pill>
            {p.adminHiddenAt ? <Pill tone="red">Admin ẩn từ {dateFmt.format(p.adminHiddenAt)}</Pill> : p.isPublic ? <Pill tone="green">Công khai</Pill> : <Pill tone="stone">Chủ tự ẩn</Pill>}
            {p.user.blockedAt && <Pill tone="red">Chủ bị khóa</Pill>}
          </div>
          <p className="text-sm text-stone-600">
            <a href={`/studio/${p.username}`} target="_blank" rel="noopener" className="hover:underline">
              /studio/{p.username} <Icon name="external" />
            </a>{" "}
            · chủ{" "}
            <Link href={`/admin/users/${p.user.id}`} className="text-brand hover:underline">
              {p.user.email}
            </Link>
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Tạo {dateTimeFmt.format(p.createdAt)}
            {p.location && ` · ${p.location}`}
            {p.contactZalo && ` · Zalo ${p.contactZalo}`}
          </p>
          {p.adminNote && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Ghi chú nội bộ: {p.adminNote}</p>}
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            {p.adminHiddenAt ? (
              <ActionButton confirm="Bỏ ẩn và công khai lại hồ sơ này?" action={setStudioHidden.bind(null, p.id, false, "")}>
                Bỏ ẩn
              </ActionButton>
            ) : (
              <PromptButton
                tone="danger"
                required
                question="Ẩn hồ sơ này? Trang Studio, album công khai và bài trong Khám phá biến mất; chủ không tự bật lại được. Album mã PIN vẫn trả khách được.\nLý do (ghi nội bộ):"
                action={setStudioHidden.bind(null, p.id, true)}
              >
                Ẩn hồ sơ
              </PromptButton>
            )}
            <PromptButton question="Ghi chú nội bộ về Studio này (chủ không thấy):" defaultValue={p.adminNote ?? ""} action={setStudioNote.bind(null, p.id)}>
              Ghi chú
            </PromptButton>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Album" value={String(p.albums.length)} sub={`${p.albums.reduce((s, a) => s + a._count.items, 0)} ảnh`} />
        <Stat label="Dung lượng" value={bytesLabel(p.storageBytes)} sub={`${pct}% của ${bytesLabel(limit)}${plan ? ` · ${STUDIO_PLANS[plan].label} đến ${dateTimeFmt.format(p.studioPlanUntil!)}` : p.storageLimitGb ? " (admin mở)" : ""}`} alert={pct >= 90} />
        <Stat label="Bán ảnh gốc" value={formatVnd(sold._sum.amount ?? 0)} sub={`${sold._count} đơn · còn nợ thợ ${formatVnd(owed._sum.amount ?? 0)}`} href="/admin/orders?ds=studio" />
        <Stat label="Người theo dõi" value={String(p._count.followers)} sub={`${p._count.bookings} lịch · ${p._count.contracts} hợp đồng · ${p._count.feedPosts} bài`} />
      </div>

      {canManage && (
        <Card title="Dung lượng lưu trữ">
          <StorageLimitForm profileId={p.id} currentGb={p.storageLimitGb ?? DEFAULT_STORAGE_GB} usedBytes={Number(p.storageBytes)} />
          {plan && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4 text-sm">
              <p>
                Đang có gói <b>{STUDIO_PLANS[plan].label}</b> ({STUDIO_PLANS[plan].gb} GB) đến {dateTimeFmt.format(p.studioPlanUntil!)}. Studio được dùng mức cao hơn giữa gói và số ở trên.
              </p>
              <PromptButton tone="danger" question={`Kết thúc gói ${STUDIO_PLANS[plan].label} của ${p.displayName} ngay bây giờ (dùng khi hoàn tiền)? Ảnh vẫn giữ nguyên.\nLý do:`} action={endStudioPlan.bind(null, p.id)}>
                Kết thúc gói
              </PromptButton>
            </div>
          )}
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Tên miền riêng">
          {p.domain ? (
            <div className="space-y-2 text-sm">
              <p>
                <b>{p.domain.host}</b> {p.domain.verifiedAt ? <Pill tone="green">Đang chạy</Pill> : <Pill tone="amber">Chưa xác minh</Pill>}
              </p>
              <p className="text-xs text-stone-500">
                {p.domain.checkedAt && `Kiểm tra lần cuối ${dateTimeFmt.format(p.domain.checkedAt)}`}
                {p.domain.lastError && ` · ${p.domain.lastError}`}
              </p>
              {canManage && (
                <ActionButton tone="danger" confirm={`Gỡ tên miền ${p.domain.host}? Khách mở tên miền này sẽ không vào được trang nữa.`} action={adminRemoveStudioDomain.bind(null, p.id)}>
                  Gỡ tên miền
                </ActionButton>
              )}
            </div>
          ) : (
            <Empty>Chưa gắn tên miền</Empty>
          )}
        </Card>
        <Card title="Nhận tiền & đặt lịch">
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt className="text-stone-500">Tài khoản ngân hàng</dt>
            <dd>{p.bankBin ? `${bankName(p.bankBin)} · ${p.bankAccountNo} · ${p.bankAccountName}` : "Chưa nhập"}</dd>
            <dt className="text-stone-500">Nhận đặt lịch</dt>
            <dd>{p.bookingEnabled ? "Đang bật" : "Tắt"}</dd>
          </dl>
        </Card>
      </div>

      <Card title={`Album (${p.albums.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="text-xs uppercase text-stone-500">
              <tr>
                <th className="py-2">Album</th>
                <th className="py-2">Chế độ</th>
                <th className="py-2 text-right">Ảnh</th>
                <th className="py-2 text-right">Lượt xem</th>
                <th className="py-2 text-right">Bán bản gốc</th>
                {canEditAlbums && <th className="py-2" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {p.albums.map((a) => (
                <tr key={a.id}>
                  <td className="py-2">
                    <a href={`/studio/${p.username}/${a.slug}`} target="_blank" rel="noopener" className="font-semibold hover:underline">
                      {a.title}
                    </a>
                    <p className="text-xs text-stone-500">tạo {dateFmt.format(a.createdAt)}</p>
                  </td>
                  <td className="py-2">
                    <Pill tone={VISIBILITY[a.visibility][1]}>{VISIBILITY[a.visibility][0]}</Pill>
                  </td>
                  <td className="py-2 text-right tabular-nums">{a._count.items}</td>
                  <td className="py-2 text-right tabular-nums">{a.viewCount}</td>
                  <td className="py-2 text-right text-xs">
                    {a.allowDownload ? "Tải tự do" : a.unlockPriceVnd ? `${formatVnd(a.unlockPriceVnd)} · ${a._count.orders} đơn` : "—"}
                  </td>
                  {canEditAlbums && (
                    <td className="py-2 pl-3 text-right">
                      <Link href={`/dashboard/studio/${a.id}`} className="whitespace-nowrap text-xs font-semibold text-brand hover:underline">
                        Quản lý <Icon name="arrowRight" />
                      </Link>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {p.albums.length === 0 && <Empty>Chưa có album</Empty>}
        </div>
      </Card>

      <Card
        title={`Video (${videos.length})`}
        action={<span className="text-xs text-stone-500">{bytesLabel(videos.reduce((s, v) => s + v.sizeBytes, 0))} video tải lên</span>}
      >
        <VideoTable videos={videos} canManage={canManage} />
      </Card>

      {p.bio && (
        <Card title="Giới thiệu">
          <p className="whitespace-pre-line text-sm text-stone-700">{p.bio}</p>
        </Card>
      )}

      {logs && (
        <Card
          title="Lịch sử quản trị"
          action={
            <Link href={`/admin/audit-log?dt=${p.id}`} className="text-xs font-semibold text-brand hover:underline">
              Tất cả <Icon name="arrowRight" />
            </Link>
          }
        >
          <ul className="divide-y divide-stone-100 text-sm">
            {logs.map((l) => (
              <li key={l.id} className="py-2">
                {actionLabel(l.action)} <span className="text-stone-500">bởi {l.actor.name || l.actor.email}</span>
                <p className="text-xs text-stone-500">
                  {dateTimeFmt.format(l.createdAt)}
                  {l.note && ` · ${l.note}`}
                </p>
              </li>
            ))}
            {logs.length === 0 && <Empty>Chưa có thao tác nào</Empty>}
          </ul>
        </Card>
      )}
    </div>
  );
}
