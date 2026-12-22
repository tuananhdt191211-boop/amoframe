import "server-only";
import { dayKey } from "./booking";
import { defaultTerms, defaultTitle, readItems, workDateLabel, type ContractInitial } from "./contracts";
import { db } from "./db";

/** Nội dung điền sẵn cho form hợp đồng, dùng chung cho trang web và API của app Amoframe Studio. Mọi câu hỏi vào cơ sở dữ liệu đều lọc theo profileId */
type Owner = { id: string; role: "PHOTOGRAPHER" | "ARTIST" | "CLIENT"; contractTerms: string | null };

/** Hợp đồng mới: điền sẵn khách, ngày, địa điểm, giá từ lịch hẹn, hoặc thông tin từ hồ sơ khách. Lịch đã có hợp đồng thì trả `existingId` */
export async function newContractDraft(profile: Owner, from: { bookingId?: string; clientId?: string }): Promise<{ initial: ContractInitial } | { existingId: string }> {
  const [booking, client] = await Promise.all([
    from.bookingId
      ? db.studioBooking.findFirst({
          where: { id: from.bookingId, profileId: profile.id, isBlock: false },
          select: { id: true, service: true, clientName: true, clientPhone: true, location: true, startAt: true, endAt: true, allDay: true, priceVnd: true, depositVnd: true, contract: { select: { id: true } } },
        })
      : null,
    from.clientId ? db.studioClient.findFirst({ where: { id: from.clientId, profileId: profile.id }, select: { name: true, phone: true, email: true, address: true } }) : null,
  ]);
  if (booking?.contract) return { existingId: booking.contract.id };
  const price = booking?.priceVnd ?? 0;
  const deposit = booking?.depositVnd ?? 0;
  return {
    initial: {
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
    },
  };
}

/** Hợp đồng đã lưu, dạng form sửa */
export async function contractToEdit(profile: { id: string }, id: string) {
  const c = await db.studioContract.findFirst({ where: { id, profileId: profile.id }, include: { payments: { orderBy: { sortOrder: "asc" } } } });
  if (!c) return null;
  const initial: ContractInitial = {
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
  };
  return { number: c.number, cancelled: c.status === "CANCELLED", initial };
}

export const readPackages = (profile: { id: string }) =>
  db.studioPackage.findMany({ where: { profileId: profile.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, priceVnd: true, details: true, showPublic: true } });
