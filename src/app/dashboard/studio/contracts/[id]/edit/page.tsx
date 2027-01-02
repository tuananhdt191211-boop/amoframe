import { Icon } from "@/components/MenuIcon";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { contractToEdit, readPackages } from "@/lib/contract-draft";
import { myContractProfile } from "@/lib/contracts-server";
import { ContractForm } from "../../ContractForm";
import { getTr } from "@/lib/site-lang-server";

export const metadata: Metadata = { title: "Sửa hợp đồng" };

export default async function EditContractPage({ params }: PageProps<"/dashboard/studio/contracts/[id]/edit">) {
  const [profile, { id }, t] = await Promise.all([myContractProfile(), params, getTr()]);
  const [c, packages] = await Promise.all([contractToEdit(profile, id), readPackages(profile)]);
  if (!c) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/dashboard/studio/contracts/${c.initial.id}`} className="text-sm font-semibold text-stone-500 hover:text-stone-900">
        <Icon name="arrowLeft" /> {t("Hợp đồng số", "Contract no.")} {c.number}
      </Link>
      <h1 className="mb-6 mt-2 text-3xl font-normal">{t("Sửa hợp đồng", "Edit contract")}</h1>
      {c.cancelled ? (
        <p className="card text-sm text-stone-600">
          {t("Hợp đồng đã hủy. Mở lại ở trang hợp đồng trước khi sửa.", "This contract is cancelled. Reopen it on the contract page before editing.")}
        </p>
      ) : (
        <ContractForm packages={packages} initial={c.initial} />
      )}
    </div>
  );
}
