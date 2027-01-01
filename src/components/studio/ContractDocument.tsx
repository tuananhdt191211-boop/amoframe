import { Icon } from "@/components/MenuIcon";
import { CONTRACT_STATUS, formatDateTimeVN, formatDateVN, formatVnd, readItems, subtotalOf, vndInWords, type ContractStatusKey } from "@/lib/contracts";
import { bankName } from "@/lib/vietqr";

export type ContractDoc = {
  number: string;
  status: ContractStatusKey;
  title: string;
  clientName: string;
  clientPhone: string | null;
  clientEmail: string | null;
  clientAddress: string | null;
  workDateText: string | null;
  location: string | null;
  items: unknown;
  discountVnd: number;
  totalVnd: number;
  terms: string;
  createdAt: Date;
  signedName: string | null;
  signedAt: Date | null;
  signature: string | null;
  payments: { id: string; label: string; amountVnd: number; dueDate: Date | null; paidAt: Date | null }[];
};

export type ContractParty = {
  displayName: string;
  roleLabel: string;
  phone: string | null;
  address: string | null;
  bankBin: string | null;
  bankAccountNo: string | null;
  bankAccountName: string | null;
};

const Row = ({ k, v }: { k: string; v: string | null | undefined }) =>
  v ? (
    <p>
      <span className="text-stone-500">{k}: </span>
      {v}
    </p>
  ) : null;

/** Văn bản hợp đồng dạng tờ giấy A4: dùng ở trang khách ký (/contract/[token]) và trang chi tiết của thợ */
export function ContractDocument({ c, party }: { c: ContractDoc; party: ContractParty }) {
  const items = readItems(c.items);
  const subtotal = subtotalOf(items);
  const paid = c.payments.reduce((s, p) => s + (p.paidAt ? p.amountVnd : 0), 0);
  return (
    <article className="relative overflow-hidden rounded-2xl bg-white px-5 py-7 text-[15px] leading-relaxed text-stone-800 shadow-sm ring-1 ring-stone-200 sm:px-10 sm:py-10">
      {c.status === "CANCELLED" && (
        <p className="mb-5 rounded-xl bg-rose-50 px-3 py-2 text-center text-sm font-semibold text-rose-700 ring-1 ring-rose-200">Hợp đồng này đã bị hủy</p>
      )}
      <header className="text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-stone-500">Cộng hòa xã hội chủ nghĩa Việt Nam</p>
        <p className="text-xs text-stone-500">Độc lập – Tự do – Hạnh phúc</p>
        <h1 className="mt-5 text-xl font-normal uppercase tracking-wide text-stone-900 sm:text-2xl">{c.title}</h1>
        <p className="mt-1 text-sm text-stone-500">
          Số {c.number} · lập ngày {formatDateVN(c.createdAt)}
        </p>
      </header>

      <section className="mt-7 grid gap-5 sm:grid-cols-2">
        <div className="rounded-xl bg-stone-50 p-4 text-sm">
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-rose-600">Bên A (bên cung cấp dịch vụ)</p>
          <p className="font-semibold text-stone-900">{party.displayName}</p>
          <Row k="Nghề" v={party.roleLabel} />
          <Row k="Điện thoại" v={party.phone} />
          <Row k="Địa chỉ" v={party.address} />
          {party.bankBin && party.bankAccountNo && <Row k="Tài khoản" v={`${party.bankAccountNo} · ${bankName(party.bankBin)}${party.bankAccountName ? ` · ${party.bankAccountName}` : ""}`} />}
        </div>
        <div className="rounded-xl bg-stone-50 p-4 text-sm">
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-rose-600">Bên B (khách hàng)</p>
          <p className="font-semibold text-stone-900">{c.clientName}</p>
          <Row k="Điện thoại" v={c.clientPhone} />
          <Row k="Email" v={c.clientEmail} />
          <Row k="Địa chỉ" v={c.clientAddress} />
        </div>
      </section>

      {(c.workDateText || c.location) && (
        <section className="mt-5 text-sm">
          <Row k="Thời gian thực hiện" v={c.workDateText} />
          <Row k="Địa điểm" v={c.location} />
        </section>
      )}

      <section className="mt-7">
        <h2 className="text-sm font-bold uppercase tracking-wider text-stone-900">I. Hạng mục và giá trị hợp đồng</h2>
        <ul className="mt-3 divide-y divide-stone-100 rounded-xl ring-1 ring-stone-200">
          {items.map((it, i) => (
            <li key={i} className="flex items-start justify-between gap-3 px-3.5 py-3 text-sm">
              <div className="min-w-0">
                <p className="font-semibold text-stone-900">
                  {i + 1}. {it.name}
                  {it.qty > 1 && <span className="font-normal text-stone-500"> × {it.qty}</span>}
                </p>
                {it.details && <p className="mt-0.5 whitespace-pre-line text-xs text-stone-500">{it.details}</p>}
              </div>
              <span className="shrink-0 font-semibold tabular-nums">{formatVnd(it.qty * it.priceVnd)}</span>
            </li>
          ))}
          {c.discountVnd > 0 && (
            <>
              <li className="flex justify-between px-3.5 py-2 text-sm text-stone-600">
                <span>Cộng</span>
                <span className="tabular-nums">{formatVnd(subtotal)}</span>
              </li>
              <li className="flex justify-between px-3.5 py-2 text-sm text-stone-600">
                <span>Giảm giá</span>
                <span className="tabular-nums">−{formatVnd(c.discountVnd)}</span>
              </li>
            </>
          )}
          <li className="flex items-baseline justify-between bg-rose-50/60 px-3.5 py-3">
            <span className="font-bold">Tổng giá trị</span>
            <span className="text-lg font-bold tabular-nums text-rose-600">{formatVnd(c.totalVnd)}</span>
          </li>
        </ul>
        <p className="mt-1.5 text-right text-xs italic text-stone-500">Bằng chữ: {vndInWords(c.totalVnd)}</p>
      </section>

      <section className="mt-7">
        <h2 className="text-sm font-bold uppercase tracking-wider text-stone-900">II. Lịch thanh toán</h2>
        <ul className="mt-3 space-y-2">
          {c.payments.map((p, i) => (
            <li key={p.id} className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm ring-1 ring-stone-200">
              <div className="min-w-0">
                <p className="font-semibold text-stone-900">
                  Đợt {i + 1}: {p.label}
                </p>
                <p className="text-xs text-stone-500">{p.paidAt ? `Đã nhận ngày ${formatDateVN(p.paidAt)}` : p.dueDate ? `Hạn ${formatDateVN(p.dueDate)}` : "Theo thỏa thuận"}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-semibold tabular-nums">{formatVnd(p.amountVnd)}</p>
                {p.paidAt && <p className="text-[11px] font-semibold text-emerald-700"><Icon name="check" /> Đã thanh toán</p>}
              </div>
            </li>
          ))}
        </ul>
        {paid > 0 && (
          <p className="mt-2 text-right text-xs text-stone-600">
            Đã thanh toán {formatVnd(paid)} · còn lại <b>{formatVnd(Math.max(0, c.totalVnd - paid))}</b>
          </p>
        )}
      </section>

      <section className="mt-7">
        <h2 className="text-sm font-bold uppercase tracking-wider text-stone-900">III. Điều khoản</h2>
        <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-stone-700">{c.terms}</div>
      </section>

      <section className="mt-9 grid grid-cols-2 gap-4 text-center text-sm">
        <div>
          <p className="font-bold uppercase">Bên A</p>
          <p className="mt-12 font-semibold">{party.displayName}</p>
          <p className="text-[11px] text-stone-500">Gửi hợp đồng = đồng ý nội dung</p>
        </div>
        <div>
          <p className="font-bold uppercase">Bên B</p>
          {c.signature ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={c.signature} alt={`Chữ ký của ${c.signedName}`} className="mx-auto h-16 w-auto max-w-full object-contain" />
          ) : (
            <div className="h-16" />
          )}
          <p className="font-semibold">{c.signedName ?? c.clientName}</p>
          {c.signedAt && <p className="text-[11px] text-emerald-700">Đã ký online lúc {formatDateTimeVN(c.signedAt)}</p>}
        </div>
      </section>
      {c.status !== "CANCELLED" && (
        <p className="mt-6 text-center text-[11px] text-stone-400">{CONTRACT_STATUS[c.status].label === "Đã ký" ? "Hợp đồng đã được hai bên xác nhận." : "Hợp đồng có hiệu lực khi Bên B ký."}</p>
      )}
    </article>
  );
}
