/* eslint-disable @next/next/no-img-element -- ảnh nhà cung cấp đã nén sẵn khi tải lên, phát qua /media */
import type { Metadata } from "next";
import Link from "next/link";
import { display } from "@/components/site/Brand";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { provinceName, VENDOR_LIMITS, vendorCategory, vendorImageUrl } from "@/lib/vendors";
import { DeleteVendorButton } from "./DeleteVendorButton";
import { Icon } from "@/components/MenuIcon";
import { getTr } from "@/lib/site-lang-server";
import { msgIn } from "@/lib/site-messages";

export const metadata: Metadata = { title: "Dịch vụ của tôi · My listings" };

const STATUS = {
  PENDING: { label: "Chờ duyệt", en: "Pending review", cls: "bg-amber-50 text-amber-800 ring-amber-200" },
  APPROVED: { label: "Đang hiện", en: "Live", cls: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  REJECTED: { label: "Chưa được duyệt", en: "Not approved", cls: "bg-red-50 text-red-700 ring-red-200" },
} as const;

export default async function MyVendorsPage({ searchParams }: PageProps<"/dashboard/vendors">) {
  const [user, sp, t] = await Promise.all([requireUser(), searchParams, getTr()]);
  const vendors = await db.vendor.findMany({
    where: { ownerId: user.id },
    select: {
      id: true,
      slug: true,
      name: true,
      category: true,
      province: true,
      tagline: true,
      status: true,
      rejectReason: true,
      hiddenAt: true,
      googlePlaceId: true,
      updatedAt: true,
      images: { select: { key: true }, orderBy: { sortOrder: "asc" }, take: 1 },
    },
    orderBy: { updatedAt: "desc" },
  });
  const claims = await db.vendorClaim.findMany({
    where: { userId: user.id, status: { in: ["PENDING", "REJECTED"] } },
    select: { id: true, status: true, rejectReason: true, createdAt: true, vendor: { select: { slug: true, name: true } } },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
  const sent = sp["da-gui"];
  const canAdd = user.role === "ADMIN" || vendors.length < VENDOR_LIMITS.perOwner;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="ui-eyebrow">{t("Dịch vụ cưới", "Wedding services")}</p>
          <h1 className={`${display.className} mt-3 text-3xl sm:text-4xl`}>{t("Dịch vụ của tôi", "My listings")}</h1>
          <p className="mt-2 max-w-xl text-sm text-stone-500">
            {t(
              "Giới thiệu studio, tiệm váy cưới, trang điểm, hoa cưới… của bạn tới các cặp đôi đang tìm dịch vụ quanh khu vực. Mỗi trang được duyệt trước khi hiện.",
              "Show your studio, bridal shop, make-up, flowers… to couples looking for services nearby. Every listing is reviewed before it goes live.",
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/vendors" className="btn-secondary whitespace-nowrap px-5 py-2 text-sm">
            {t("Xem danh bạ", "View directory")}
          </Link>
          {canAdd && (
            <Link href="/dashboard/vendors/new" className="btn-primary whitespace-nowrap px-5 py-2 text-sm">
              ＋ {t("Đăng ký dịch vụ", "Add a listing")}
            </Link>
          )}
        </div>
      </div>

      {sent && (
        <p className="mt-6 rounded-2xl bg-emerald-50 px-5 py-4 text-sm text-emerald-800 ring-1 ring-emerald-200">
          {sent === "dang"
            ? t("✓ Đã lưu, trang hiện ngay trên danh bạ.", "✓ Saved, the listing is live in the directory.")
            : t("✓ Đã gửi. Trang sẽ hiện trên danh bạ ngay khi được duyệt.", "✓ Sent. The listing goes live once it is approved.")}
        </p>
      )}

      {claims.length > 0 && (
        <section className="mt-8">
          <h2 className="font-semibold text-stone-900">{t("Yêu cầu nhận trang", "Page claims")}</h2>
          <ul className="mt-3 space-y-2">
            {claims.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-white px-4 py-3 text-sm ring-1 ring-stone-200">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${c.status === "PENDING" ? STATUS.PENDING.cls : STATUS.REJECTED.cls}`}>
                  {c.status === "PENDING" ? t("Chờ xác minh", "Awaiting verification") : t("Chưa được duyệt", "Not approved")}
                </span>
                <Link href={`/vendors/${c.vendor.slug}`} className="font-semibold text-stone-900 hover:text-rose-600">
                  {c.vendor.name}
                </Link>
                {c.status === "REJECTED" && (
                  <span className="w-full text-xs text-red-700">
                    {c.rejectReason && msgIn(t.lang, c.rejectReason)}{" "}
                    <Link href={`/dashboard/vendors/claim/${c.vendor.slug}`} className="font-semibold underline">
                      {t("Gửi lại", "Send again")}
                    </Link>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {vendors.length === 0 ? (
        <div className="card mt-8 text-center">
          <p className="text-4xl"><Icon name="store" /></p>
          <p className={`${display.className} mt-3 text-2xl`}>{t("Bạn chưa đăng dịch vụ nào", "You have no listings yet")}</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-stone-500">
            {t(
              "Đăng miễn phí, gắn với Google Maps để hiện sao đánh giá, và xuất hiện khi các cặp đôi tìm “gần tôi”.",
              "List for free, link Google Maps to show your stars, and appear when couples search “near me”.",
            )}
          </p>
          <Link href="/dashboard/vendors/new" className="btn-primary mt-6">
            {t("Đăng ký dịch vụ đầu tiên", "Add your first listing")}
          </Link>
        </div>
      ) : (
        <ul className="mt-8 space-y-4">
          {vendors.map((v) => {
            const st = STATUS[v.status];
            const cat = vendorCategory(v.category);
            const live = v.status === "APPROVED" && !v.hiddenAt;
            return (
              <li key={v.id} className="card flex flex-col gap-4 !p-4 sm:flex-row">
                <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-rose-100 to-amber-100 sm:w-40">
                  {v.images[0] ? (
                    <img src={vendorImageUrl(v.images[0].key, "sm")} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-4xl">{cat && <Icon name={cat.icon} className="text-rose-300" />}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded-full px-2.5 py-0.5 font-semibold ring-1 ${st.cls}`}>{t(st.label, st.en)}</span>
                    {v.hiddenAt && <span className="rounded-full bg-stone-100 px-2.5 py-0.5 font-semibold text-stone-600">{t("Đã bị ẩn", "Hidden")}</span>}
                    <span className="text-stone-500">
                      {cat && t(cat.label, cat.en)} · {provinceName(v.province)}
                    </span>
                    {v.googlePlaceId && <span className="text-stone-500">· {t("Đã gắn Google Maps", "Linked to Google Maps")}</span>}
                  </div>
                  <p className="mt-2 font-semibold text-stone-900">{v.name}</p>
                  {v.tagline && <p className="mt-1 line-clamp-2 text-sm text-stone-500">{v.tagline}</p>}
                  {(v.status === "REJECTED" || v.hiddenAt) && v.rejectReason && (
                    <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                      {t("Lý do:", "Reason:")} {msgIn(t.lang, v.rejectReason)} {t("Bạn có thể sửa rồi gửi lại.", "You can edit it and send it again.")}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-4">
                    {live && (
                      <Link href={`/vendors/${v.slug}`} className="text-sm font-semibold text-brand hover:underline">
                        {t("Xem trang", "View page")} ↗
                      </Link>
                    )}
                    <Link href={`/dashboard/vendors/${v.id}`} className="text-sm font-semibold text-stone-600 hover:text-stone-900">
                      {t("Sửa", "Edit")}
                    </Link>
                    <DeleteVendorButton id={v.id} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
