import "server-only";
import { dayKey } from "./booking";
import { db } from "./db";
import { bookingDue, depositMonth, monthOf, type LedgerKind } from "./studio-finance-rules";
import { printOwes, printPaid } from "./studio-print-rules";

/**
 * Thu chi & công nợ của Studio (luật tính ở studio-finance-rules.ts). Tải một lần toàn bộ tiền của Studio
 * (đợt thanh toán hợp đồng, lịch chưa có hợp đồng, khoản tự ghi) rồi tính theo tháng / khách / công nợ trong bộ nhớ:
 * một Studio có vài trăm tới vài nghìn dòng nên không cần gộp ở cơ sở dữ liệu.
 */

export type MoneyEntry = {
  id: string;
  source: "payment" | "deposit" | "ledger" | "print";
  kind: LedgerKind;
  amount: number;
  day: string;
  month: string;
  label: string;
  category?: string;
  note?: string | null;
  client: { id: string; name: string } | null;
  href?: string;
};

export type Debt = {
  id: string;
  source: "payment" | "booking" | "print";
  amount: number;
  label: string;
  /** Hạn trả ("YYYY-MM-DD"), lịch chưa có hợp đồng lấy ngày chụp */
  due: string | null;
  client: { id: string; name: string } | null;
  clientName: string;
  href: string;
};

export async function loadStudioMoney(profileId: string) {
  const [payments, bookings, ledger, prints] = await Promise.all([
    db.studioPayment.findMany({
      where: { contract: { profileId } },
      select: {
        id: true,
        label: true,
        amountVnd: true,
        dueDate: true,
        paidAt: true,
        contract: { select: { id: true, number: true, title: true, status: true, clientName: true, client: { select: { id: true, name: true } } } },
      },
    }),
    db.studioBooking.findMany({
      where: { profileId, isBlock: false, contract: null, OR: [{ priceVnd: { not: null } }, { depositVnd: { not: null } }] },
      select: {
        id: true,
        title: true,
        status: true,
        startAt: true,
        clientName: true,
        priceVnd: true,
        depositVnd: true,
        depositPaid: true,
        depositPaidAt: true,
        client: { select: { id: true, name: true } },
      },
    }),
    db.studioLedger.findMany({
      where: { profileId },
      orderBy: [{ day: "desc" }, { createdAt: "desc" }],
      take: 5000,
      select: { id: true, kind: true, amountVnd: true, category: true, note: true, day: true, bookingId: true, client: { select: { id: true, name: true } } },
    }),
    // Đơn in ảnh: đã nhận tiền (thu), đã nhận làm mà chưa trả (công nợ); đơn mới / đã hủy không tính
    db.studioPrintOrder.findMany({
      where: { profileId, status: { notIn: ["NEW", "CANCELLED"] } },
      take: 5000,
      select: { id: true, code: true, status: true, totalVnd: true, paidAt: true, customerName: true, client: { select: { id: true, name: true } } },
    }),
  ]);

  const entries: MoneyEntry[] = [];
  for (const p of payments) {
    if (!p.paidAt) continue;
    const day = dayKey(p.paidAt);
    entries.push({
      id: `p:${p.id}`,
      source: "payment",
      kind: "in",
      amount: p.amountVnd,
      day,
      month: day.slice(0, 7),
      label: `${p.label} · HĐ ${p.contract.number}`,
      category: "show",
      client: p.contract.client,
      href: `/dashboard/studio/contracts/${p.contract.id}`,
    });
  }
  for (const b of bookings) {
    const month = depositMonth({ ...b, hasContract: false });
    if (!month || !b.depositPaidAt) continue;
    const day = dayKey(b.depositPaidAt);
    entries.push({
      id: `d:${b.id}`,
      source: "deposit",
      kind: "in",
      amount: b.depositVnd!,
      day,
      month,
      label: `Cọc · ${b.title}`,
      category: "show",
      client: b.client,
      href: `/dashboard/studio/calendar/${b.id}`,
    });
  }
  const ledgerInByBooking = new Map<string, number>();
  for (const l of ledger) {
    const kind = l.kind === "out" ? "out" : "in";
    if (kind === "in" && l.bookingId) ledgerInByBooking.set(l.bookingId, (ledgerInByBooking.get(l.bookingId) ?? 0) + l.amountVnd);
    entries.push({
      id: `l:${l.id}`,
      source: "ledger",
      kind,
      amount: l.amountVnd,
      day: l.day,
      month: l.day.slice(0, 7),
      label: l.note || "",
      category: l.category,
      note: l.note,
      client: l.client,
    });
  }
  for (const o of prints) {
    if (!printPaid(o)) continue;
    const day = dayKey(o.paidAt!);
    entries.push({
      id: `i:${o.id}`,
      source: "print",
      kind: "in",
      amount: o.totalVnd,
      day,
      month: day.slice(0, 7),
      label: `Đơn in ${o.code}`,
      category: "extra",
      client: o.client,
      href: `/dashboard/studio/prints/${o.id}`,
    });
  }
  entries.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));

  const debts: Debt[] = [];
  for (const p of payments) {
    if (p.paidAt || p.contract.status === "CANCELLED") continue;
    debts.push({
      id: p.id,
      source: "payment",
      amount: p.amountVnd,
      label: `${p.label} · HĐ ${p.contract.number}`,
      due: p.dueDate ? dayKey(p.dueDate) : null,
      client: p.contract.client,
      clientName: p.contract.client?.name ?? p.contract.clientName,
      href: `/dashboard/studio/contracts/${p.contract.id}`,
    });
  }
  for (const b of bookings) {
    const due = bookingDue({ ...b, hasContract: false }, ledgerInByBooking.get(b.id) ?? 0);
    if (!due) continue;
    debts.push({
      id: b.id,
      source: "booking",
      amount: due,
      label: b.title,
      due: dayKey(b.startAt),
      client: b.client,
      clientName: b.client?.name ?? b.clientName ?? "",
      href: `/dashboard/studio/calendar/${b.id}`,
    });
  }
  for (const o of prints) {
    if (!printOwes(o)) continue;
    debts.push({
      id: o.id,
      source: "print",
      amount: o.totalVnd,
      label: `Đơn in ${o.code}`,
      // Đơn in không có hạn trả: không bao giờ hiện "quá hạn"
      due: null,
      client: o.client,
      clientName: o.client?.name ?? o.customerName,
      href: `/dashboard/studio/prints/${o.id}`,
    });
  }
  // Chưa có hạn xuống cuối, còn lại hạn gần trước
  debts.sort((a, b) => (a.due ?? "9999") .localeCompare(b.due ?? "9999"));

  return { entries, debts };
}

/** Tổng tiền theo khách: đã thu, còn nợ, đã chi cho khách đó */
export function moneyByClient(entries: MoneyEntry[], debts: Debt[]) {
  const out = new Map<string, { paid: number; owed: number; spent: number }>();
  const get = (id: string) => out.get(id) ?? (out.set(id, { paid: 0, owed: 0, spent: 0 }), out.get(id)!);
  for (const e of entries) if (e.client) get(e.client.id)[e.kind === "in" ? "paid" : "spent"] += e.amount;
  for (const d of debts) if (d.client) get(d.client.id).owed += d.amount;
  return out;
}

export const todayMonth = () => monthOf(new Date());
