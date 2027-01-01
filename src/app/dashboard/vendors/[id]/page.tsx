import { Icon } from "@/components/MenuIcon";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { display } from "@/components/site/Brand";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { mapsKey } from "@/lib/google-places";
import { vendorImageUrl } from "@/lib/vendors";
import { VendorForm } from "../VendorForm";
import { getTr } from "@/lib/site-lang-server";

export const metadata: Metadata = { title: "Sửa trang dịch vụ · Edit listing" };

export default async function EditVendorPage({ params }: PageProps<"/dashboard/vendors/[id]">) {
  const [{ id }, user, t] = await Promise.all([params, requireUser(), getTr()]);
  const v = await db.vendor.findUnique({
    where: { id },
    include: { images: { select: { id: true, key: true }, orderBy: { sortOrder: "asc" } } },
  });
  // Chỉ chủ trang (hoặc admin) sửa được
  if (!v || (v.ownerId !== user.id && user.role !== "ADMIN")) notFound();
  const [profile, key] = await Promise.all([
    v.ownerId ? db.creatorProfile.findUnique({ where: { userId: v.ownerId }, select: { id: true } }) : null,
    mapsKey(),
  ]);
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/dashboard/vendors" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
        <Icon name="arrowLeft" /> {t("Dịch vụ của tôi", "My listings")}
      </Link>
      <h1 className={`${display.className} mt-3 text-3xl sm:text-4xl`}>{t("Sửa trang dịch vụ", "Edit listing")}</h1>
      {v.status === "APPROVED" && user.role !== "ADMIN" && (
        <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {t("Trang đang hiện công khai. Khi lưu, trang sẽ tạm ẩn và chờ duyệt lại.", "This listing is live. When you save, it is hidden until it is reviewed again.")}
        </p>
      )}
      <div className="card mt-8">
        <VendorForm
          isAdmin={user.role === "ADMIN"}
          hasStudio={!!profile}
          mapsEnabled={!!key}
          initial={{
            id: v.id,
            name: v.name,
            category: v.category,
            province: v.province,
            tagline: v.tagline ?? "",
            description: v.description,
            address: v.address ?? "",
            priceFrom: v.priceFrom != null ? String(v.priceFrom) : "",
            phone: v.phone ?? "",
            zalo: v.zalo ?? "",
            websiteUrl: v.websiteUrl ?? "",
            facebookUrl: v.facebookUrl ?? "",
            googlePlaceId: v.googlePlaceId ?? "",
            googlePlaceLabel: v.googlePlaceId ? t("Đã gắn địa điểm Google Maps", "Linked to a Google Maps place") : "",
            lat: v.lat != null ? String(v.lat) : "",
            lng: v.lng != null ? String(v.lng) : "",
            linkStudio: !!v.profileId,
            images: v.images.map((i) => ({ id: i.id, url: vendorImageUrl(i.key, "sm") })),
          }}
        />
      </div>
    </div>
  );
}
