/* eslint-disable @next/next/no-img-element -- ảnh nhà cung cấp đã nén sẵn khi tải lên */
import Link from "next/link";
import { aiReviewClaim } from "@/app/actions/ai-review";
import { approveVendorClaim } from "@/app/actions/vendor-claims";
import { adminDeleteVendor, moderateVendor } from "@/app/actions/vendors";
import type { Prisma } from "@/generated/prisma/client";
import { aiEnabled, asAiReview } from "@/lib/ai";
import { requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { claimRoleLabel, formatPrice, provinceName, vendorCategory, vendorImageUrl } from "@/lib/vendors";
import { bulkModerateVendors } from "@/app/actions/admin-bulk";
import { ActionButton } from "../ActionButton";
import { BulkCheck, BulkForm } from "../BulkForm";
import { AiReviewBox, AiReviewButton } from "../AiReview";
import { Pagination, Pill, pageParam, strParam } from "../ui";
import { ClaimRejectButton, ReasonButton } from "./ReasonButton";
import { Icon } from "@/components/MenuIcon";

export const metadata = { title: "Studio cưới" };

const TABS: [string, string, Prisma.VendorWhereInput][] = [
  ["", "Chờ duyệt", { status: "PENDING" }],
  ["dang-hien", "Đang hiện", { status: "APPROVED", hiddenAt: null }],
  ["da-an", "Đã ẩn", { hiddenAt: { not: null } }],
  ["tu-choi", "Bị từ chối", { status: "REJECTED" }],
  ["nhap-san", "Nhập sẵn (chưa có chủ)", { isClaimed: false }],
];
const CLAIM_TAB = "nhan-trang";
const PER_PAGE = 20;

export default async function AdminVendorsPage({ searchParams }: PageProps<"/admin/vendors">) {
  await requirePermission("vendor:moderate");
  const sp = await searchParams;
  const tabKey = strParam(sp.tab);
  const [, , where] = TABS.find(([k]) => k === tabKey) ?? TABS[0];
  const page = pageParam(sp.trang);
  const claimTab = tabKey === CLAIM_TAB;

  const [counts, claimCount, rows] = await Promise.all([
    Promise.all(TABS.map(([, , w]) => db.vendor.count({ where: w }))),
    db.vendorClaim.count({ where: { status: "PENDING" } }),
    claimTab ? Promise.resolve([]) : db.vendor.findMany({
      where,
      include: {
        owner: { select: { name: true, email: true, blockedAt: true } },
        images: { select: { id: true, key: true }, orderBy: { sortOrder: "asc" } },
      },
      // Chờ duyệt: cũ nhất trước để không ai phải chờ lâu
      orderBy: { updatedAt: tabKey === "" ? "asc" : "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE + 1,
    }),
  ]);
  const vendors = rows.slice(0, PER_PAGE);
  const href = (p: number) => `/admin/vendors?${new URLSearchParams({ ...(tabKey && { tab: tabKey }), ...(p > 1 && { trang: String(p) }) })}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">Studio cưới</h1>
        <Link href="/dashboard/vendors/new" className="rounded-lg bg-stone-900 px-3 py-1.5 text-sm font-semibold text-white">
          <Icon name="plus" /> Thêm nhà cung cấp
        </Link>
      </div>
      <p className="max-w-2xl text-sm text-stone-600">
        Trang nhà cung cấp tự đăng chỉ hiện trên{" "}
        <Link href="/vendors" className="text-brand underline">
          /vendors
        </Link>{" "}
        sau khi được duyệt; trang đã duyệt mà chủ sửa sẽ quay lại hàng chờ. Trang admin tự thêm hiện ngay. Từ chối hoặc ẩn thì ghi lý do để chủ trang sửa.
      </p>

      <nav className="flex flex-wrap gap-2 text-sm">
        {TABS.map(([k, label], i) => (
          <Link
            key={k}
            href={k ? `/admin/vendors?tab=${k}` : "/admin/vendors"}
            className={`rounded-full px-4 py-1.5 font-semibold ${k === tabKey ? "bg-stone-900 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200"}`}
          >
            {label} <span className="opacity-60">{counts[i]}</span>
          </Link>
        ))}
        <Link
          href={`/admin/vendors?tab=${CLAIM_TAB}`}
          className={`rounded-full px-4 py-1.5 font-semibold ${claimTab ? "bg-stone-900 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200"}`}
        >
          Yêu cầu nhận trang <span className="opacity-60">{claimCount}</span>
        </Link>
      </nav>

      {claimTab ? (
        <Claims page={page} />
      ) : vendors.length === 0 ? (
        <p className="rounded-2xl bg-white p-10 text-center text-sm text-stone-500">Không có trang nào.</p>
      ) : (
        <BulkForm
          enabled={tabKey === ""}
          actions={[
            { label: "Duyệt & hiện", action: bulkModerateVendors.bind(null, "approve"), tone: "primary", confirm: "Duyệt {n} trang?" },
            { label: "Từ chối", action: bulkModerateVendors.bind(null, "reject"), tone: "danger", ask: "Lý do từ chối (gửi cho chủ trang):" },
          ]}
        >
        <ul className="space-y-4">
          {vendors.map((v) => {
            const cat = vendorCategory(v.category);
            return (
              <li key={v.id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                  {tabKey === "" && <BulkCheck value={v.id} />}
                  <Pill tone="stone">
                    {cat && <Icon name={cat.icon} />} {cat?.label}
                  </Pill>
                  <span>{provinceName(v.province)}</span>
                  {v.owner ? (
                    <span>
                      · {v.owner.name} · {v.owner.email}
                    </span>
                  ) : (
                    <span>· (không còn chủ)</span>
                  )}
                  {v.owner?.blockedAt && <Pill tone="red">Chủ bị khóa</Pill>}
                  {v.hiddenAt && <Pill tone="amber">Đang ẩn</Pill>}
                  {!v.isClaimed && <Pill tone="stone">Nhập sẵn</Pill>}
                  {v.sourceUrl && (
                    <a href={v.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-brand underline">
                      Nguồn <Icon name="external" />
                    </a>
                  )}
                  {v.googlePlaceId && <Pill tone="green">Google Maps</Pill>}
                </div>
                <p className="mt-2 font-semibold">{v.name}</p>
                {v.tagline && <p className="text-sm text-stone-600">{v.tagline}</p>}
                <p className="mt-1 text-xs text-stone-500">
                  {[v.address, v.phone && `${v.phone}`, v.zalo && `Zalo ${v.zalo}`, v.priceFrom != null && `Từ ${formatPrice(v.priceFrom)}`].filter(Boolean).join(" · ")}
                </p>
                {(v.websiteUrl || v.facebookUrl) && (
                  <p className="mt-1 flex flex-wrap gap-3 text-xs">
                    {[v.websiteUrl, v.facebookUrl].filter(Boolean).map((u) => (
                      <a key={u} href={u!} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-brand underline">
                        {u}
                      </a>
                    ))}
                  </p>
                )}
                {v.rejectReason && <p className="mt-2 text-xs text-rose-700">Lý do: {v.rejectReason}</p>}
                {v.images.length > 0 && (
                  <div className="mt-3 flex gap-2 overflow-x-auto">
                    {v.images.map((img) => (
                      <a key={img.id} href={vendorImageUrl(img.key)} target="_blank" className="shrink-0">
                        <img src={vendorImageUrl(img.key, "sm")} alt="" className="h-20 w-28 rounded-lg object-cover" />
                      </a>
                    ))}
                  </div>
                )}
                {v.description && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm font-semibold text-stone-600">Đọc giới thiệu</summary>
                    <p className="mt-2 whitespace-pre-line rounded-xl bg-stone-50 p-4 text-sm text-stone-700">{v.description}</p>
                  </details>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {(v.status !== "APPROVED" || v.hiddenAt) && (
                    <ActionButton tone="primary" action={moderateVendor.bind(null, v.id, "approve", undefined)}>
                      Duyệt & hiện
                    </ActionButton>
                  )}
                  {v.status === "PENDING" && <ReasonButton id={v.id} mode="reject" />}
                  {v.status === "APPROVED" && !v.hiddenAt && <ReasonButton id={v.id} mode="hide" />}
                  {v.status === "APPROVED" && !v.hiddenAt && (
                    <Link href={`/vendors/${v.slug}`} className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-semibold text-stone-700">
                      Xem trang <Icon name="external" />
                    </Link>
                  )}
                  <Link href={`/dashboard/vendors/${v.id}`} className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-semibold text-stone-700">
                    Sửa
                  </Link>
                  <ActionButton tone="danger" confirm="Xóa hẳn trang này cùng ảnh?" action={adminDeleteVendor.bind(null, v.id)}>
                    Xóa
                  </ActionButton>
                </div>
              </li>
            );
          })}
        </ul>
        </BulkForm>
      )}
      {!claimTab && <Pagination page={page} hasMore={rows.length > PER_PAGE} href={href} />}
    </div>
  );
}

/** Yêu cầu nhận trang đang chờ: đối chiếu liên hệ, link chính thức, ảnh chứng minh (riêng tư) */
async function Claims({ page }: { page: number }) {
  const ai = await aiEnabled();
  const rows = await db.vendorClaim.findMany({
    where: { status: "PENDING" },
    include: {
      user: { select: { name: true, email: true, blockedAt: true, createdAt: true } },
      vendor: { select: { slug: true, name: true, phone: true, address: true, province: true, sourceUrl: true, websiteUrl: true, facebookUrl: true, isClaimed: true } },
    },
    orderBy: { createdAt: "asc" },
    skip: (page - 1) * PER_PAGE,
    take: PER_PAGE + 1,
  });
  const claims = rows.slice(0, PER_PAGE);
  if (!claims.length) return <p className="rounded-2xl bg-white p-10 text-center text-sm text-stone-500">Không có yêu cầu nào chờ xác minh.</p>;
  return (
    <>
      <p className="max-w-2xl text-sm text-stone-600">
        Đối chiếu số điện thoại với số trên trang / nguồn gốc, kiểm tra người gửi quản trị được link chính thức (nhắn tin qua Fanpage), rồi duyệt. Duyệt sẽ giao
        trang cho tài khoản đó và tự từ chối các yêu cầu khác cho cùng trang.
      </p>
      <ul className="space-y-4">
        {claims.map((c) => (
          <li key={c.id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200">
            <p className="text-xs text-stone-500">Gửi {c.createdAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</p>
            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl bg-stone-50 p-3 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">Trang</p>
                <Link href={`/vendors/${c.vendor.slug}`} target="_blank" className="font-semibold text-stone-900 underline">
                  {c.vendor.name}
                </Link>
                <p className="text-stone-600">{[c.vendor.address, provinceName(c.vendor.province)].filter(Boolean).join(", ")}</p>
                {c.vendor.phone && <p className="text-stone-600"><Icon name="call" /> {c.vendor.phone}</p>}
                <p className="mt-1 flex flex-wrap gap-3 text-xs">
                  {[c.vendor.sourceUrl, c.vendor.websiteUrl, c.vendor.facebookUrl].filter(Boolean).map((u) => (
                    <a key={u} href={u!} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-brand underline">
                      {u}
                    </a>
                  ))}
                </p>
              </div>
              <div className="rounded-xl bg-sky-50 p-3 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-sky-700/70">Người gửi</p>
                <p className="font-semibold text-stone-900">
                  {c.contactName} · {claimRoleLabel(c.roleInBusiness)}
                </p>
                <p className="text-stone-600">
                  <Icon name="call" /> {c.contactPhone} · {c.user.email}
                  {c.user.blockedAt && <span className="ml-1 font-semibold text-red-600">(bị khóa)</span>}
                </p>
                {c.officialUrl && (
                  <a href={c.officialUrl} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-xs text-brand underline">
                    {c.officialUrl}
                  </a>
                )}
                {c.proofNote && <p className="mt-2 whitespace-pre-line text-stone-700">{c.proofNote}</p>}
              </div>
            </div>
            {c.proofKeys.length > 0 && (
              <div className="mt-3 flex gap-2 overflow-x-auto">
                {c.proofKeys.map((k) => (
                  <a key={k} href={`/api/admin/claim-images/${k}`} target="_blank" className="shrink-0">
                    <img src={`/api/admin/claim-images/${k}`} alt="Ảnh chứng minh" className="h-24 w-32 rounded-lg object-cover ring-1 ring-stone-200" />
                  </a>
                ))}
              </div>
            )}
            {asAiReview(c.aiReview) && <AiReviewBox review={asAiReview(c.aiReview)!} />}
            <div className="mt-3 flex flex-wrap gap-2">
              {!c.vendor.isClaimed && (
                <ActionButton tone="primary" confirm={`Giao trang “${c.vendor.name}” cho ${c.contactName}?`} action={approveVendorClaim.bind(null, c.id)}>
                  Duyệt, giao trang
                </ActionButton>
              )}
              <ClaimRejectButton id={c.id} suggestion={asAiReview(c.aiReview)?.verdict === "reject" ? asAiReview(c.aiReview)?.suggestion : undefined} />
              {ai && <AiReviewButton action={aiReviewClaim.bind(null, c.id)} label={c.aiReview ? "Kiểm tra lại" : "AI đối chiếu"} />}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
