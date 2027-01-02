import { Icon } from "@/components/MenuIcon";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { newContractDraft, readPackages } from "@/lib/contract-draft";
import { myContractProfile } from "@/lib/contracts-server";
import { ContractForm } from "../ContractForm";
import { getTr } from "@/lib/site-lang-server";

export const metadata: Metadata = { title: "Hợp đồng mới" };

/** Lập hợp đồng mới; ?lich=<id> điền sẵn khách, ngày, địa điểm, giá từ lịch hẹn; ?khach=<id> điền sẵn thông tin khách */
export default async function NewContractPage({ searchParams }: PageProps<"/dashboard/studio/contracts/new">) {
  const [profile, sp, t] = await Promise.all([myContractProfile(), searchParams, getTr()]);
  const lich = typeof sp.lich === "string" ? sp.lich : "";
  const khach = typeof sp.khach === "string" ? sp.khach : "";
  const [draft, packages] = await Promise.all([newContractDraft(profile, { bookingId: lich, clientId: khach }), readPackages(profile)]);
  if ("existingId" in draft) redirect(`/dashboard/studio/contracts/${draft.existingId}`);
  const { initial } = draft;
  return (
    <div className="mx-auto max-w-2xl">
      <Link href={initial.bookingId ? "/dashboard/studio/calendar" : "/dashboard/studio/contracts"} className="text-sm font-semibold text-stone-500 hover:text-stone-900">
        <Icon name="arrowLeft" /> {initial.bookingId ? t("Lịch làm việc", "Calendar") : t("Hợp đồng & thanh toán", "Contracts & payments")}
      </Link>
      <h1 className="mb-6 mt-2 text-3xl font-normal">{t("Hợp đồng mới", "New contract")}</h1>
      <ContractForm packages={packages} initial={initial} />
    </div>
  );
}
