import { Icon } from "@/components/MenuIcon";
import type { Metadata } from "next";
import Link from "next/link";
import { display } from "@/components/site/Brand";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { mapsKey } from "@/lib/google-places";
import { VendorForm } from "../VendorForm";
import { getTr } from "@/lib/site-lang-server";

export const metadata: Metadata = { title: "Đăng ký nhà cung cấp · Add a listing" };

export default async function NewVendorPage() {
  const [user, t] = await Promise.all([requireUser(), getTr()]);
  const [profile, key] = await Promise.all([db.creatorProfile.findUnique({ where: { userId: user.id }, select: { id: true } }), mapsKey()]);
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/dashboard/vendors" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
        <Icon name="arrowLeft" /> {t("Dịch vụ của tôi", "My listings")}
      </Link>
      <h1 className={`${display.className} mt-3 text-3xl sm:text-4xl`}>{t("Đăng ký nhà cung cấp", "Add a listing")}</h1>
      <p className="mt-2 text-sm text-stone-500">
        {t(
          "Miễn phí. Trang của bạn hiện ở mục Studio cưới cho các cặp đôi đang tìm quanh khu vực của bạn.",
          "Free. Your page appears under Wedding studios for couples searching near you.",
        )}
      </p>
      <div className="card mt-8">
        <VendorForm
          isAdmin={user.role === "ADMIN"}
          hasStudio={!!profile}
          mapsEnabled={!!key}
          initial={{
            name: "",
            category: "",
            province: "",
            tagline: "",
            description: "",
            address: "",
            priceFrom: "",
            phone: "",
            zalo: "",
            websiteUrl: "",
            facebookUrl: "",
            googlePlaceId: "",
            googlePlaceLabel: "",
            lat: "",
            lng: "",
            linkStudio: true,
            images: [],
          }}
        />
      </div>
    </div>
  );
}
