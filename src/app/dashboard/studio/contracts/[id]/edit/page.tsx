import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dayKey } from "@/lib/booking";
import { readItems } from "@/lib/contracts";
import { myContractProfile } from "@/lib/contracts-server";
import { db } from "@/lib/db";
import { ContractForm } from "../../ContractForm";
import { getTr } from "@/lib/site-lang-server";

export const metadata: Metadata = { title: "Sửa hợp đồng" };

export default async function EditContractPage({ params }: PageProps<"/dashboard/studio/contracts/[id]/edit">) {
  const [profile, { id }, t] = await Promise.all([myContractProfile(), params, getTr()]);
  const [c, packages] = await Promise.all([
    db.studioContract.findFirst({ where: { id, profileId: profile.id }, include: { payments: { orderBy: { sortOrder: "asc" } } } }),
    db.studioPackage.findMany({ where: { profileId: profile.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, priceVnd: true, details: true } }),
  ]);
  if (!c) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/dashboard/studio/contracts/${c.id}`} className="text-sm font-semibold text-stone-500 hover:text-stone-900">
        ← {t("Hợp đồng số", "Contract no.")} {c.number}
      </Link>
      <h1 className="mb-6 mt-2 text-3xl font-bold">{t("Sửa hợp đồng", "Edit contract")}</h1>
      {c.status === "CANCELLED" ? (
        <p className="card text-sm text-stone-600">
          {t("Hợp đồng đã hủy. Mở lại ở trang hợp đồng trước khi sửa.", "This contract is cancelled. Reopen it on the contract page before editing.")}
        </p>
      ) : (
        <ContractForm
          packages={packages}
          initial={{
            id: c.id,
            title: c.title,
            clientName: c.clientName,
            clientPhone: c.clientPhone ?? "",
            clientEmail: c.clientEmail ?? "",
            clientAddress: c.clientAddress ?? "",
            workDateText: c.workDateText ?? "",
            location: c.location ?? "",
            items: readItems(c.items),
            discountVnd: c.discountVnd,
            payments: c.payments.map((p) => ({ id: p.id, label: p.label, amountVnd: p.amountVnd, dueDate: p.dueDate ? dayKey(p.dueDate) : "", paid: !!p.paidAt })),
            terms: c.terms,
            signed: c.status === "SIGNED",
          }}
        />
      )}
    </div>
  );
}
