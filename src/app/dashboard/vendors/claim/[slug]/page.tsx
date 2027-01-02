/* eslint-disable @next/next/no-img-element -- ảnh nhà cung cấp đã nén sẵn, phát qua /media */
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { display } from "@/components/site/Brand";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { provinceName, VENDOR_LIMITS, vendorCategory, vendorImageUrl } from "@/lib/vendors";
import { ClaimForm } from "./ClaimForm";
import { Icon } from "@/components/MenuIcon";
import { getTr } from "@/lib/site-lang-server";
import { msgIn } from "@/lib/site-messages";

export const metadata: Metadata = { title: "Nhận quản lý trang · Claim a page", robots: { index: false } };

/** Gửi yêu cầu nhận quản lý một trang Studio cưới nhập sẵn (chưa có chủ) */
export default async function ClaimVendorPage({ params }: PageProps<"/dashboard/vendors/claim/[slug]">) {
  const [user, { slug }, t] = await Promise.all([requireUser(), params, getTr()]);
  const vendor = await db.vendor.findFirst({
    where: { slug, status: "APPROVED", hiddenAt: null },
    select: { id: true, slug: true, name: true, category: true, province: true, address: true, isClaimed: true, ownerId: true, images: { select: { key: true }, orderBy: { sortOrder: "asc" }, take: 1 } },
  });
  if (!vendor || vendor.isClaimed || vendor.ownerId) redirect(`/vendors/${encodeURIComponent(slug)}`);

  const [mine, owned, pendingCount] = await Promise.all([
    db.vendorClaim.findFirst({
      where: { vendorId: vendor.id, userId: user.id },
      orderBy: { createdAt: "desc" },
      select: { status: true, rejectReason: true, createdAt: true },
    }),
    db.vendor.count({ where: { ownerId: user.id } }),
    db.vendorClaim.count({ where: { userId: user.id, status: "PENDING" } }),
  ]);
  const cat = vendorCategory(vendor.category);
  const full = user.role !== "ADMIN" && owned + pendingCount >= VENDOR_LIMITS.perOwner && mine?.status !== "PENDING";

  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/vendors/${vendor.slug}`} className="text-sm font-semibold text-stone-500 hover:text-stone-900">
        <Icon name="arrowLeft" /> {t("Về trang", "Back to")} {vendor.name}
      </Link>
      <h1 className={`${display.className} mt-3 text-3xl sm:text-4xl`}>{t("Nhận quản lý trang", "Claim this page")}</h1>
      <p className="mt-2 text-sm leading-relaxed text-stone-500">
        {t("Sau khi đối chiếu, trang sẽ chuyển sang tài khoản của bạn với huy hiệu", "Once verified, the page moves to your account with the")}{" "}
        <b className="text-emerald-700"><Icon name="check" /> {t("Đã xác thực", "Verified")}</b>
        {t(
          ": bạn tự cập nhật ảnh, bảng giá, liên hệ và nhận khách đặt lịch.",
          " badge: you update the photos, prices and contact details yourself and take bookings.",
        )}
      </p>

      <div className="card mt-6 flex items-center gap-4 !p-4">
        <div className="h-16 w-20 shrink-0 overflow-hidden rounded-xl bg-rose-50">
          {vendor.images[0] ? (
            <img src={vendorImageUrl(vendor.images[0].key, "sm")} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full items-center justify-center text-3xl">{cat && <Icon name={cat.icon} className="text-rose-300" />}</span>
          )}
        </div>
        <div className="min-w-0">
          <p className="truncate font-semibold text-stone-900">{vendor.name}</p>
          <p className="truncate text-sm text-stone-500">
            {cat && t(cat.label, cat.en)} · {[vendor.address, provinceName(vendor.province)].filter(Boolean).join(", ")}
          </p>
        </div>
      </div>

      {mine?.status === "PENDING" ? (
        <div className="mt-6 rounded-3xl bg-amber-50 p-6 text-amber-900 ring-1 ring-amber-200">
          <p className="font-semibold"><Icon name="calendar" /> {t("Yêu cầu của bạn đang chờ duyệt", "Your request is waiting for review")}
          </p>
          <p className="mt-1 text-sm">
            {t("Gửi lúc", "Sent at")} {mine.createdAt.toLocaleString(t.lang === "en" ? "en-GB" : "vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}.{" "}
            {t(
              "Chúng tôi thường phản hồi trong 1–2 ngày làm việc, có thể gọi vào số bạn để lại để đối chiếu. Theo dõi ở",
              "We usually reply within 1–2 working days and may call the number you left to verify. Follow it under",
            )}{" "}
            <Link href="/dashboard/vendors" className="font-semibold underline">
              {t("Dịch vụ của tôi", "My listings")}
            </Link>
            .
          </p>
        </div>
      ) : full ? (
        <p className="mt-6 rounded-2xl bg-red-50 px-5 py-4 text-sm text-red-700">
          {t(
            `Mỗi tài khoản quản lý tối đa ${VENDOR_LIMITS.perOwner} trang (tính cả yêu cầu đang chờ duyệt).`,
            `Each account can manage at most ${VENDOR_LIMITS.perOwner} listings (pending claims included).`,
          )}
        </p>
      ) : (
        <>
          {mine?.status === "REJECTED" && (
            <p className="mt-6 rounded-2xl bg-red-50 px-5 py-4 text-sm text-red-700">
              {t("Yêu cầu trước chưa được duyệt", "Your previous request was not approved")}
              {mine.rejectReason ? `: ${msgIn(t.lang, mine.rejectReason)}` : "."}{" "}
              {t("Bạn có thể bổ sung thông tin và gửi lại.", "You can add more information and send it again.")}
            </p>
          )}
          <div className="card mt-6">
            <ClaimForm slug={vendor.slug} defaultName={user.name} />
          </div>
        </>
      )}
    </div>
  );
}
