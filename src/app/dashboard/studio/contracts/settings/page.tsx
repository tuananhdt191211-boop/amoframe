import type { Metadata } from "next";
import Link from "next/link";
import { defaultTerms } from "@/lib/contracts";
import { myContractProfile } from "@/lib/contracts-server";
import { db } from "@/lib/db";
import { ContractSettingsForm, PackageList } from "../SettingsForms";
import { Icon } from "@/components/MenuIcon";
import { getTr } from "@/lib/site-lang-server";

export const metadata: Metadata = { title: "Gói & cài đặt hợp đồng" };

export default async function ContractSettingsPage() {
  const [profile, t] = await Promise.all([myContractProfile(), getTr()]);
  const packages = await db.studioPackage.findMany({
    where: { profileId: profile.id },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, priceVnd: true, details: true, showPublic: true },
  });
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link href="/dashboard/studio/contracts" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
          ← {t("Hợp đồng & thanh toán", "Contracts & payments")}
        </Link>
        <h1 className="mt-2 text-3xl font-bold">
          <Icon name="settings" /> {t("Gói & cài đặt", "Packages & settings")}
        </h1>
      </div>
      <section className="card">
        <h2 className="font-bold">
          <Icon name="box" /> {t("Gói dịch vụ", "Service packages")}
        </h2>
        <p className="mb-4 mt-1 text-xs text-stone-500">
          {t(
            "Gói đánh dấu “Hiện trên trang Studio” thành bảng giá cho khách xem và bấm đặt lịch. Khi lập hợp đồng, chạm một gói là thêm ngay hạng mục, giá và quyền lợi.",
            "Packages marked “Show on my Studio page” become a price list clients can book from. When drafting a contract, tap a package to add its items, price and inclusions.",
          )}
        </p>
        <PackageList packages={packages} />
      </section>
      <section className="card">
        <ContractSettingsForm
          initial={{
            bankBin: profile.bankBin ?? "",
            bankAccountNo: profile.bankAccountNo ?? "",
            bankAccountName: profile.bankAccountName ?? "",
            contractPhone: profile.contractPhone ?? profile.contactZalo ?? "",
            contractAddress: profile.contractAddress ?? "",
            contractTerms: profile.contractTerms ?? "",
            defaultTerms: defaultTerms(profile.role),
          }}
        />
      </section>
    </div>
  );
}
