/* eslint-disable @next/next/no-img-element -- ảnh đã được nén sẵn khi tải lên */
import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import { moderatePhoto, resolveReports } from "@/app/actions/admin";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { photoUrl } from "@/lib/media";
import { bulkModeratePhotos, bulkResolvePhotoReports } from "@/app/actions/admin-bulk";
import { ActionButton } from "../ActionButton";
import { BulkCheck, BulkForm } from "../BulkForm";
import { Pill, strParam } from "../ui";

export const metadata = { title: "Kiểm duyệt ảnh" };

const TABS = [
  ["", "Chờ duyệt"],
  ["bao-cao", "Bị báo cáo"],
  ["da-duyet", "Đang công khai"],
] as const;

const photoSelect = {
  id: true,
  storageKey: true,
  sharedAt: true,
  likeCount: true,
  wedding: { select: { slug: true, groomName: true, brideName: true, owner: { select: { id: true, email: true } } } },
} as const;

export default async function ModerationPage({ searchParams }: PageProps<"/admin/moderation">) {
  await requirePermission("media:moderate");
  const tab = strParam((await searchParams).tab);

  const [pendingCount, reportCount] = await Promise.all([
    db.photo.count({ where: { shareStatus: "PENDING" } }),
    db.photo.count({ where: { reports: { some: { resolvedAt: null } } } }),
  ]);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Kiểm duyệt ảnh</h1>
      <p className="max-w-2xl text-sm text-stone-600">
        Ảnh cặp đôi xin chia sẻ chỉ hiện trên trang{" "}
        <Link href="/moments" className="text-brand underline">
          Khoảnh khắc
        </Link>{" "}
        sau khi được duyệt. Từ chối ảnh nhạy cảm, ảnh không phải ảnh cưới, ảnh có thông tin cá nhân (số điện thoại, số tài khoản…) hoặc
        ảnh quảng cáo.
      </p>
      <div className="flex flex-wrap gap-1 whitespace-nowrap text-sm">
        {TABS.map(([v, label]) => (
          <Link
            key={v}
            href={v ? `/admin/moderation?tab=${v}` : "/admin/moderation"}
            className={`rounded-full px-3 py-1 ${tab === v ? "bg-stone-900 text-white" : "bg-white text-stone-600"}`}
          >
            {label}
            {v === "" && pendingCount > 0 && ` (${pendingCount})`}
            {v === "bao-cao" && reportCount > 0 && ` (${reportCount})`}
          </Link>
        ))}
      </div>
      {tab === "bao-cao" ? <Reported /> : tab === "da-duyet" ? <Approved /> : <Pending />}
    </div>
  );
}

type Row = {
  id: string;
  storageKey: string;
  wedding: { groomName: string; brideName: string; owner: { id: string; email: string } };
};

function Card({ p, children, extra, check }: { p: Row; children: React.ReactNode; extra?: React.ReactNode; check?: boolean }) {
  return (
    <li className="relative overflow-hidden rounded-2xl bg-white shadow-sm">
      {check && (
        <span className="absolute left-2 top-2 z-10 rounded-md bg-white/90 p-1 shadow">
          <BulkCheck value={p.id} />
        </span>
      )}
      <a href={photoUrl(p.storageKey, "lg")} target="_blank" rel="noopener">
        <img src={photoUrl(p.storageKey, "sm")} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover" />
      </a>
      <div className="space-y-2 p-3 text-sm">
        <p className="font-semibold">
          {p.wedding.groomName} &amp; {p.wedding.brideName}
        </p>
        <Link href={`/admin/users/${p.wedding.owner.id}`} className="block truncate text-xs text-brand hover:underline">
          {p.wedding.owner.email}
        </Link>
        {extra}
        <div className="flex flex-wrap gap-2">{children}</div>
      </div>
    </li>
  );
}

function Grid({ children, empty }: { children: React.ReactNode[]; empty: string }) {
  if (children.length === 0) return <p className="rounded-2xl bg-white p-10 text-center text-stone-500">{empty}</p>;
  return <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{children}</ul>;
}

async function Pending() {
  const photos = await db.photo.findMany({
    where: { shareStatus: "PENDING" },
    orderBy: { sharedAt: "asc" },
    take: 60,
    select: photoSelect,
  });
  if (!photos.length) return <Grid empty="Không có ảnh nào chờ duyệt">{[]}</Grid>;
  return (
    <BulkForm
      actions={[
        { label: "✓ Duyệt", action: bulkModeratePhotos.bind(null, true), tone: "primary" },
        { label: "Từ chối", action: bulkModeratePhotos.bind(null, false), tone: "danger", confirm: "Từ chối {n} ảnh?" },
      ]}
    >
      <Grid empty="Không có ảnh nào chờ duyệt">
        {photos.map((p) => (
          <Card key={p.id} p={p} check>
            <ActionButton tone="primary" action={moderatePhoto.bind(null, p.id, true)}>
              <Icon name="check" /> Duyệt
            </ActionButton>
            <ActionButton tone="danger" action={moderatePhoto.bind(null, p.id, false)}>
              Từ chối
            </ActionButton>
          </Card>
        ))}
      </Grid>
    </BulkForm>
  );
}

async function Reported() {
  const photos = await db.photo.findMany({
    where: { reports: { some: { resolvedAt: null } } },
    take: 60,
    select: {
      ...photoSelect,
      shareStatus: true,
      reports: { where: { resolvedAt: null }, select: { reason: true } },
    },
  });
  photos.sort((a, b) => b.reports.length - a.reports.length);
  if (!photos.length) return <Grid empty="Không có báo cáo nào cần xử lý">{[]}</Grid>;
  return (
    <BulkForm
      actions={[
        { label: "Gỡ ảnh", action: bulkResolvePhotoReports.bind(null, true), tone: "danger", confirm: "Gỡ {n} ảnh khỏi trang Khoảnh khắc?" },
        { label: "Bỏ qua báo cáo", action: bulkResolvePhotoReports.bind(null, false) },
      ]}
    >
    <Grid empty="Không có báo cáo nào cần xử lý">
      {photos.map((p) => {
        const reasons = new Map<string, number>();
        for (const r of p.reports) reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1);
        return (
          <Card
            key={p.id}
            p={p}
            check
            extra={
              <ul className="space-y-1">
                {[...reasons].map(([reason, n]) => (
                  <li key={reason}>
                    <Pill tone="red">
                      {n}× {reason}
                    </Pill>
                  </li>
                ))}
              </ul>
            }
          >
            <ActionButton tone="danger" confirm="Gỡ ảnh này khỏi trang Khoảnh khắc?" action={resolveReports.bind(null, p.id, true)}>
              Gỡ ảnh
            </ActionButton>
            <ActionButton action={resolveReports.bind(null, p.id, false)}>Bỏ qua</ActionButton>
          </Card>
        );
      })}
    </Grid>
    </BulkForm>
  );
}

async function Approved() {
  const photos = await db.photo.findMany({
    where: { shareStatus: "APPROVED" },
    orderBy: { sharedAt: "desc" },
    take: 60,
    select: photoSelect,
  });
  return (
    <Grid empty="Chưa có ảnh nào được công khai">
      {photos.map((p) => (
        <Card key={p.id} p={p} extra={<p className="text-xs text-stone-500"><Icon name="heart" className="fill-current" /> {p.likeCount}</p>}>
          <ActionButton tone="danger" confirm="Gỡ ảnh này khỏi trang Khoảnh khắc?" action={moderatePhoto.bind(null, p.id, false)}>
            Gỡ xuống
          </ActionButton>
        </Card>
      ))}
    </Grid>
  );
}
