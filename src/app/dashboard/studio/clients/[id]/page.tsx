import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteClient, deleteLedger, mergeClient, setAlbumClient } from "@/app/actions/studio-clients";
import { Icon } from "@/components/MenuIcon";
import { STATUS_META, dayKey, formatDay, formatVnd, rangeLabel, type BookingStatusKey } from "@/lib/booking";
import { CONTRACT_STATUS, type ContractStatusKey } from "@/lib/contracts";
import { myContractProfile } from "@/lib/contracts-server";
import { db } from "@/lib/db";
import { siteUrl } from "@/lib/site";
import { getTr } from "@/lib/site-lang-server";
import { loadStudioMoney } from "@/lib/studio-finance";
import { CLIENT_SOURCES, categoryOf, type LedgerKind } from "@/lib/studio-finance-rules";
import { printStatusOf } from "@/lib/studio-print-rules";
import { InviteForm } from "../../reviews/ReviewForms";
import { ClientForm, CollectButton, LedgerForm } from "../ClientForms";
import { PaidToggle } from "../../contracts/ContractActions";
import { PrintPaidButton } from "../../prints/PrintActions";

export const metadata: Metadata = { title: "Hồ sơ khách" };

export default async function ClientPage({ params }: PageProps<"/dashboard/studio/clients/[id]">) {
  const [{ id }, profile, t] = await Promise.all([params, myContractProfile(), getTr()]);
  const client = await db.studioClient.findFirst({
    where: { id, profileId: profile.id },
    include: {
      bookings: { orderBy: { startAt: "desc" }, select: { id: true, title: true, service: true, status: true, startAt: true, endAt: true, allDay: true, location: true, priceVnd: true, contract: { select: { id: true } } } },
      contracts: {
        orderBy: { createdAt: "desc" },
        select: { id: true, number: true, title: true, status: true, totalVnd: true, payments: { orderBy: { sortOrder: "asc" }, select: { id: true, label: true, amountVnd: true, dueDate: true, paidAt: true } } },
      },
      albums: { orderBy: { createdAt: "desc" }, select: { id: true, title: true, visibility: true, _count: { select: { items: true } } } },
      reviews: { orderBy: { createdAt: "desc" }, select: { id: true, rating: true, body: true, submittedAt: true } },
      printOrders: { orderBy: { createdAt: "desc" }, take: 30, select: { id: true, code: true, status: true, totalVnd: true, paidAt: true, createdAt: true } },
    },
  });
  if (!client) notFound();
  const [money, freeAlbums, others] = await Promise.all([
    loadStudioMoney(profile.id),
    db.studioAlbum.findMany({ where: { profileId: profile.id, clientId: null }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, title: true } }),
    db.studioClient.findMany({ where: { profileId: profile.id, id: { not: client.id } }, orderBy: { name: "asc" }, take: 1000, select: { id: true, name: true, phone: true } }),
  ]);
  const entries = money.entries.filter((e) => e.client?.id === client.id);
  const debts = money.debts.filter((d) => d.client?.id === client.id);
  const paid = entries.filter((e) => e.kind === "in").reduce((s, e) => s + e.amount, 0);
  const spent = entries.filter((e) => e.kind === "out").reduce((s, e) => s + e.amount, 0);
  const owed = debts.reduce((s, d) => s + d.amount, 0);
  const zalo = client.phone?.replace(/\D/g, "").replace(/^84/, "0");
  const source = CLIENT_SOURCES.find((s) => s.key === client.source);
  const date = (d: Date) => formatDay(dayKey(d), t.lang);
  const today = dayKey(new Date());

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/studio/clients" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
          <Icon name="arrowLeft" /> {t("Khách hàng", "Clients")}
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-words text-3xl font-normal">{client.name}</h1>
            <p className="mt-1 text-sm text-stone-500">
              {[client.phone, client.email, source && t(source.label, source.en)].filter(Boolean).join(" · ") || t("Chưa có liên hệ", "No contact details")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {client.phone && (
              <a href={`tel:${client.phone.replace(/[^\d+]/g, "")}`} className="btn-secondary !px-4 !py-2 text-sm">
                <Icon name="call" /> {t("Gọi", "Call")}
              </a>
            )}
            {zalo && (
              <a href={`https://zalo.me/${zalo}`} target="_blank" rel="noopener noreferrer" className="btn-secondary !px-4 !py-2 text-sm">
                Zalo
              </a>
            )}
            <Link href={`/dashboard/studio/contracts/new?khach=${client.id}`} className="btn-primary !px-4 !py-2 text-sm">
              <Icon name="plus" /> {t("Hợp đồng", "Contract")}
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {[
          [t("Đã thu", "Received"), formatVnd(paid), "text-emerald-700"],
          [t("Còn nợ", "Owed"), formatVnd(owed), owed ? "text-amber-700" : "text-stone-900"],
          [t("Chi cho khách", "Spent"), formatVnd(spent), "text-stone-900"],
          [t("Lãi", "Profit"), formatVnd(paid - spent), paid - spent < 0 ? "text-red-600" : "text-stone-900"],
        ].map(([label, value, tone]) => (
          <div key={label} className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-stone-200/70 sm:p-4">
            <p className="text-xs font-semibold text-stone-500">{label}</p>
            <p className={`mt-1 break-words text-lg font-bold tabular-nums sm:text-xl ${tone}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-6">
          {debts.length > 0 && (
            <section className="card space-y-2">
              <h2 className="text-lg font-bold">{t("Còn phải thu", "Still owed")}</h2>
              <ul className="divide-y divide-stone-100 text-sm">
                {debts.map((d) => (
                  <li key={d.id} className="flex items-start gap-3 py-2.5">
                    <Link href={d.href} className="min-w-0 flex-1 hover:underline">
                      <span className="line-clamp-2 break-words">{d.label}</span>
                      {d.due && (
                        <span className={`text-xs ${d.due < today ? "font-semibold text-red-600" : "text-stone-500"}`}>
                          {d.due < today ? t("Quá hạn từ", "Overdue since") : t("Hạn", "Due")} {formatDay(d.due, t.lang)}
                        </span>
                      )}
                    </Link>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className="font-semibold tabular-nums">{formatVnd(d.amount)}</span>
                      {d.source === "payment" ? <PaidToggle id={d.id} paid={false} /> : d.source === "print" ? <PrintPaidButton id={d.id} paid={false} /> : <CollectButton bookingId={d.id} />}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold">
                <Icon name="calendar" /> {t("Lịch chụp", "Bookings")}
              </h2>
              <Link href="/dashboard/studio/calendar" className="text-xs font-semibold text-rose-600 hover:underline">
                {t("Mở lịch", "Calendar")} <Icon name="arrowRight" />
              </Link>
            </div>
            {client.bookings.length === 0 ? (
              <p className="text-sm text-stone-500">{t("Chưa có lịch nào. Thêm lịch có tên / số của khách là tự gắn vào đây.", "No bookings yet. Bookings with this client's name / phone attach here.")}</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {client.bookings.map((b) => {
                  const st = STATUS_META[b.status as BookingStatusKey];
                  return (
                    <li key={b.id}>
                      <Link href={`/dashboard/studio/calendar/${b.id}`} className="block rounded-xl bg-stone-50 px-3 py-2 hover:bg-stone-100">
                        <span className="flex items-center justify-between gap-2">
                          <span className="min-w-0 truncate font-semibold">{b.title}</span>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.chip}`}>{t(st.label, st.en)}</span>
                        </span>
                        <span className="block truncate text-xs text-stone-500">
                          {rangeLabel(b, t.lang)}
                          {b.location && ` · ${b.location}`}
                          {b.priceVnd != null && ` · ${formatVnd(b.priceVnd)}`}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="card space-y-3">
            <h2 className="text-lg font-bold">
              <Icon name="contract" /> {t("Hợp đồng", "Contracts")}
            </h2>
            {client.contracts.length === 0 ? (
              <p className="text-sm text-stone-500">{t("Chưa có hợp đồng.", "No contracts yet.")}</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {client.contracts.map((c) => {
                  const st = CONTRACT_STATUS[c.status as ContractStatusKey];
                  const got = c.payments.reduce((s, p) => s + (p.paidAt ? p.amountVnd : 0), 0);
                  return (
                    <li key={c.id}>
                      <Link href={`/dashboard/studio/contracts/${c.id}`} className="block rounded-xl bg-stone-50 px-3 py-2 hover:bg-stone-100">
                        <span className="flex items-center justify-between gap-2">
                          <span className="min-w-0 truncate font-semibold">
                            {c.number} · {c.title}
                          </span>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.chip}`}>{t(st.label, st.en)}</span>
                        </span>
                        <span className="block text-xs text-stone-500">
                          {formatVnd(c.totalVnd)} · {t("đã thu", "received")} {formatVnd(got)}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="card space-y-3">
            <h2 className="text-lg font-bold">
              <Icon name="image" /> {t("Album đã giao", "Delivered albums")}
            </h2>
            {client.albums.length > 0 && (
              <ul className="space-y-2 text-sm">
                {client.albums.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2">
                    <Link href={`/dashboard/studio/${a.id}`} className="min-w-0 truncate font-semibold hover:underline">
                      {a.title} <span className="font-normal text-stone-500">· {a._count.items} {t("ảnh", "photos")}</span>
                    </Link>
                    <form action={setAlbumClient.bind(null, client.id)}>
                      <input type="hidden" name="albumId" value={a.id} />
                      <input type="hidden" name="detach" value="1" />
                      <button className="text-xs font-semibold text-stone-500 hover:text-red-600">{t("Bỏ gắn", "Detach")}</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            {freeAlbums.length > 0 ? (
              <form action={setAlbumClient.bind(null, client.id)} className="flex gap-2">
                <select name="albumId" aria-label={t("Chọn album để gắn", "Pick an album to attach")} className="field-input min-w-0 flex-1" defaultValue="">
                  <option value="" disabled>
                    {t("Chọn album để gắn…", "Pick an album to attach…")}
                  </option>
                  {freeAlbums.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
                <button className="btn-secondary shrink-0 !px-4 !py-2 text-sm">{t("Gắn", "Attach")}</button>
              </form>
            ) : (
              client.albums.length === 0 && <p className="text-sm text-stone-500">{t("Chưa có album nào để gắn.", "No albums to attach.")}</p>
            )}
          </section>

          {client.printOrders.length > 0 && (
            <section className="card space-y-3">
              <h2 className="text-lg font-bold">
                <Icon name="printer" /> {t("Đơn in ảnh", "Print orders")}
              </h2>
              <ul className="space-y-2 text-sm">
                {client.printOrders.map((o) => {
                  const st = printStatusOf(o.status);
                  return (
                    <li key={o.id}>
                      <Link href={`/dashboard/studio/prints/${o.id}`} className="flex items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2 hover:bg-stone-100">
                        <span className="min-w-0">
                          <span className="font-mono font-semibold">{o.code}</span>
                          <span className="block text-xs text-stone-500">{date(o.createdAt)}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.chip}`}>{t(st.label, st.en)}</span>
                          <span className="font-semibold tabular-nums">{formatVnd(o.totalVnd)}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>

        <div className="space-y-6">
          <section className="card space-y-3">
            <h2 className="text-lg font-bold">{t("Thông tin khách", "Client details")}</h2>
            <ClientForm
              initial={{
                id: client.id,
                name: client.name,
                phone: client.phone ?? "",
                email: client.email ?? "",
                address: client.address ?? "",
                source: client.source ?? "",
                note: client.note ?? "",
              }}
            />
          </section>

          <section className="card space-y-3">
            <h2 className="text-lg font-bold">
              <Icon name="wallet" /> {t("Thu chi với khách này", "Money with this client")}
            </h2>
            {entries.length > 0 && (
              <ul className="divide-y divide-stone-100 text-sm">
                {entries.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0">
                      <span className="block truncate">
                        {e.source === "ledger" ? (e.label || t(categoryOf(e.kind, e.category ?? "").label, categoryOf(e.kind, e.category ?? "").en)) : e.label}
                      </span>
                      <span className="text-xs text-stone-500">{formatDay(e.day, t.lang)}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className={`font-semibold tabular-nums ${e.kind === "in" ? "text-emerald-700" : "text-rose-700"}`}>
                        {e.kind === "in" ? "+" : "−"}
                        {formatVnd(e.amount)}
                      </span>
                      {e.source === "ledger" && (
                        <form action={deleteLedger.bind(null, e.id.slice(2))}>
                          <button aria-label={t("Xóa khoản này", "Delete entry")} className="text-stone-400 hover:text-red-600">
                            ×
                          </button>
                        </form>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-rose-600"><Icon name="plus" /> {t("Ghi khoản thu / chi", "Record income / expense")}</summary>
              <div className="mt-3">
                <LedgerForm clients={[]} clientId={client.id} defaultKind={"out" as LedgerKind} />
              </div>
            </details>
          </section>

          <section className="card space-y-3">
            <h2 className="text-lg font-bold">
              <Icon name="star" /> {t("Đánh giá", "Reviews")}
            </h2>
            {client.reviews.filter((r) => r.submittedAt).map((r) => (
              <div key={r.id} className="rounded-xl bg-stone-50 px-3 py-2 text-sm">
                <span className="text-amber-400">{"★".repeat(r.rating ?? 0)}</span>
                <span className="text-stone-300">{"★".repeat(5 - (r.rating ?? 0))}</span>
                <span className="ml-2 text-xs text-stone-500">{date(r.submittedAt!)}</span>
                {r.body && <p className="mt-1 line-clamp-3 text-stone-700">{r.body}</p>}
              </div>
            ))}
            <InviteForm albums={client.albums.map((a) => ({ id: a.id, title: a.title }))} base={siteUrl()} client={{ id: client.id, name: client.name }} />
          </section>

          {others.length > 0 && (
            <details className="card text-sm">
              <summary className="cursor-pointer font-semibold text-stone-700">{t("Gộp với khách khác (trùng người)", "Merge with another client (duplicate)")}</summary>
              <p className="mt-2 text-stone-500">
                {t(
                  "Mọi lịch, hợp đồng, album, đánh giá, khoản tiền của khách này chuyển sang khách được chọn, rồi hồ sơ này bị xóa.",
                  "All bookings, contracts, albums, reviews and money of this client move to the chosen one, then this record is deleted.",
                )}
              </p>
              <form action={mergeClient.bind(null, client.id)} className="mt-3 flex gap-2">
                <select name="intoId" aria-label={t("Chọn khách để gộp vào", "Client to merge into")} required defaultValue="" className="field-input min-w-0 flex-1">
                  <option value="" disabled>
                    {t("Chọn khách…", "Choose a client…")}
                  </option>
                  {others.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                      {o.phone ? ` · ${o.phone}` : ""}
                    </option>
                  ))}
                </select>
                <button className="btn-secondary shrink-0 !px-4 !py-2 text-sm">{t("Gộp", "Merge")}</button>
              </form>
            </details>
          )}

          {client.bookings.length + client.contracts.length === 0 && (
          <details className="rounded-2xl border border-red-200 bg-red-50/40 p-4 text-sm">
            <summary className="cursor-pointer font-semibold text-red-700">{t("Xóa hồ sơ khách", "Delete client record")}</summary>
            <p className="mt-2 text-stone-600">
              {t("Album, đánh giá và khoản tiền vẫn giữ nguyên, chỉ bỏ gắn khách.", "Albums, reviews and money stay; they are just no longer linked.")}
            </p>
            <form action={deleteClient.bind(null, client.id)} className="mt-3">
              <button className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700">{t("Xóa hồ sơ", "Delete record")}</button>
            </form>
          </details>
          )}
        </div>
      </div>
    </div>
  );
}
