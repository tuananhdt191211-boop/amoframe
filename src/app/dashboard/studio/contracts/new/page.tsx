import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { defaultTerms, defaultTitle, workDateLabel } from "@/lib/contracts";
import { myContractProfile } from "@/lib/contracts-server";
import { db } from "@/lib/db";
import { ContractForm } from "../ContractForm";
import { getTr } from "@/lib/site-lang-server";

export const metadata: Metadata = { title: "Hợp đồng mới" };

/** Lập hợp đồng mới; ?lich=<id> điền sẵn khách, ngày, địa điểm, giá từ lịch hẹn; ?khach=<id> điền sẵn thông tin khách */
export default async function NewContractPage({ searchParams }: PageProps<"/dashboard/studio/contracts/new">) {
  const [profile, sp, t] = await Promise.all([myContractProfile(), searchParams, getTr()]);
  const lich = typeof sp.lich === "string" ? sp.lich : "";
  const khach = typeof sp.khach === "string" ? sp.khach : "";
  const [booking, packages, client] = await Promise.all([
    lich
      ? db.studioBooking.findFirst({
          where: { id: lich, profileId: profile.id, isBlock: false },
          select: { id: true, service: true, clientName: true, clientPhone: true, location: true, startAt: true, endAt: true, allDay: true, priceVnd: true, depositVnd: true, contract: { select: { id: true } } },
        })
      : null,
    db.studioPackage.findMany({ where: { profileId: profile.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, priceVnd: true, details: true } }),
    khach ? db.studioClient.findFirst({ where: { id: khach, profileId: profile.id }, select: { name: true, phone: true, email: true, address: true } }) : null,
  ]);
  if (booking?.contract) redirect(`/dashboard/studio/contracts/${booking.contract.id}`);

  const price = booking?.priceVnd ?? 0;
  const deposit = booking?.depositVnd ?? 0;
  return (
    <div className="mx-auto max-w-2xl">
      <Link href={booking ? "/dashboard/studio/calendar" : "/dashboard/studio/contracts"} className="text-sm font-semibold text-stone-500 hover:text-stone-900">
        ← {booking ? t("Lịch làm việc", "Calendar") : t("Hợp đồng & thanh toán", "Contracts & payments")}
      </Link>
      <h1 className="mb-6 mt-2 text-3xl font-bold">{t("Hợp đồng mới", "New contract")}</h1>
      <ContractForm
        packages={packages}
        initial={{
          bookingId: booking?.id,
          title: defaultTitle(profile.role, booking?.service),
          clientName: booking?.clientName ?? client?.name ?? "",
          clientPhone: booking?.clientPhone ?? client?.phone ?? "",
          clientEmail: client?.email ?? "",
          clientAddress: client?.address ?? "",
          workDateText: booking ? workDateLabel(booking) : "",
          location: booking?.location ?? "",
          items: price ? [{ name: booking?.service ?? "Dịch vụ", qty: 1, priceVnd: price }] : [],
          discountVnd: 0,
          payments:
            price && deposit && deposit < price
              ? [
                  { label: "Đặt cọc giữ lịch", amountVnd: deposit },
                  { label: "Thanh toán còn lại khi giao sản phẩm", amountVnd: price - deposit },
                ]
              : price
                ? [{ label: "Thanh toán toàn bộ", amountVnd: price }]
                : [],
          terms: profile.contractTerms || defaultTerms(profile.role),
        }}
      />
    </div>
  );
}
