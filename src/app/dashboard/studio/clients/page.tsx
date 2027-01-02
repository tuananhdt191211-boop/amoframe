import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/MenuIcon";
import { dayKey, formatDay, formatVnd } from "@/lib/booking";
import { myContractProfile } from "@/lib/contracts-server";
import { db } from "@/lib/db";
import { getTr } from "@/lib/site-lang-server";
import { syncClients } from "@/lib/studio-clients";
import { loadStudioMoney, moneyByClient, todayMonth } from "@/lib/studio-finance";
import { CLIENT_SOURCES, monthOf } from "@/lib/studio-finance-rules";
import { ClientForm } from "./ClientForms";

export const metadata: Metadata = { title: "Khách hàng" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

export default async function ClientsPage({ searchParams }: PageProps<"/dashboard/studio/clients">) {
  const [profile, sp, t] = await Promise.all([myContractProfile(), searchParams, getTr()]);
  // Lịch / hợp đồng cũ chưa gắn khách: gắn trước khi liệt kê (lần đầu mở trang là gom khách từ dữ liệu sẵn có)
  await syncClients(profile.id);
  const q = one(sp.q).trim().slice(0, 80);
  const source = one(sp.nguon);
  const filter = one(sp.loc);

  const now = new Date();
  const [clients, money] = await Promise.all([
    db.studioClient.findMany({
      where: { profileId: profile.id, ...(source && { source }) },
      orderBy: { updatedAt: "desc" },
      take: 1000,
      select: {
        id: true,
        name: true,
        phone: true,
        source: true,
        createdAt: true,
        _count: { select: { bookings: true, contracts: true, albums: true, reviews: { where: { submittedAt: { not: null } } } } },
        bookings: { where: { status: { in: ["CONFIRMED", "REQUEST"] }, startAt: { gte: now } }, orderBy: { startAt: "asc" }, take: 1, select: { startAt: true, title: true } },
      },
    }),
    loadStudioMoney(profile.id),
  ]);
  const totals = moneyByClient(money.entries, money.debts);
  const needle = fold(q);
  const digits = q.replace(/\D/g, "");
  const shown = clients.filter((c) => {
    if (q && !fold(c.name).includes(needle) && !(digits.length >= 3 && (c.phone ?? "").replace(/\D/g, "").includes(digits))) return false;
    if (filter === "no" && !(totals.get(c.id)?.owed ?? 0)) return false;
    if (filter === "sap-toi" && !c.bookings.length) return false;
    return true;
  });
  const owedTotal = money.debts.reduce((s, d) => s + d.amount, 0);
  const thisMonth = todayMonth();
  const newThisMonth = clients.filter((c) => monthOf(c.createdAt) === thisMonth).length;
  const sourceLabel = (k: string | null) => {
    const s = CLIENT_SOURCES.find((x) => x.key === k);
    return s ? t(s.label, s.en) : null;
  };
  const FILTERS = [
    ["", t("Tất cả", "All")],
    ["sap-toi", t("Có lịch sắp tới", "Upcoming shoot")],
    ["no", t("Còn nợ", "Owes money")],
  ] as const;
  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ ...(q && { q }), ...(source && { nguon: source }), ...(filter && { loc: filter }), ...patch });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    const s = p.toString();
    return s ? `?${s}` : "";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/dashboard/studio" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
            <Icon name="arrowLeft" /> Creator Studio
          </Link>
          <h1 className="mt-2 text-3xl font-normal">
            <Icon name="users" /> {t("Khách hàng", "Clients")}
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            {t(
              "Mỗi khách một hồ sơ: lịch chụp, hợp đồng, tiền đã thu / còn nợ, album đã giao, đánh giá. Lịch và hợp đồng tự gắn vào khách theo số điện thoại.",
              "One record per client: bookings, contracts, money paid / owed, delivered albums, reviews. Bookings and contracts attach to clients by phone number.",
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/api/studio/xuat/khach" download className="btn-secondary !px-4 !py-2 text-sm">
            <Icon name="download" /> {t("Xuất CSV", "Export CSV")}
          </a>
          <Link href="/dashboard/studio/finance" className="btn-secondary !px-4 !py-2 text-sm">
            <Icon name="wallet" /> {t("Thu chi & công nợ", "Income & debts")}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
        {[
          [t("Khách", "Clients"), String(clients.length), ""],
          [t("Mới tháng này", "New this month"), String(newThisMonth), ""],
          [t("Còn phải thu", "Owed to you"), formatVnd(owedTotal), "/dashboard/studio/finance#cong-no"],
        ].map(([label, value, href]) => {
          const inner = (
            <>
              <p className="text-xs font-semibold leading-tight text-stone-500">{label}</p>
              <p className="mt-1 whitespace-nowrap text-lg font-bold tabular-nums text-stone-900 sm:text-xl">{value}</p>
            </>
          );
          return href ? (
            <Link key={label} href={href} className="col-span-2 rounded-2xl bg-white p-3 shadow-sm sm:col-span-1 ring-1 ring-stone-200/70 hover:ring-rose-300 sm:p-4">
              {inner}
            </Link>
          ) : (
            <div key={label} className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-stone-200/70 sm:p-4">
              {inner}
            </div>
          );
        })}
      </div>

      <details className="card group">
        <summary className="cursor-pointer list-none font-semibold text-rose-600">
          <Icon name="plus" /> {t("Thêm khách", "Add a client")}
        </summary>
        <div className="mt-4">
          <ClientForm initial={{ name: "", phone: "", email: "", address: "", source: "", note: "" }} submitLabel={t("Thêm khách", "Add client")} />
        </div>
      </details>

      <div className="space-y-3">
        <form className="flex gap-2">
          <input name="q" defaultValue={q} aria-label={t("Tìm tên hoặc số điện thoại", "Search name or phone")} placeholder={t("Tìm tên hoặc số điện thoại", "Search name or phone")} className="field-input min-w-0 flex-1" />
          {source && <input type="hidden" name="nguon" value={source} />}
          {filter && <input type="hidden" name="loc" value={filter} />}
          <button className="btn-secondary shrink-0 !px-4 !py-2 text-sm">
            <Icon name="search" /> {t("Tìm", "Search")}
          </button>
        </form>
        <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
          {FILTERS.map(([k, label]) => (
            <Link key={k} href={`/dashboard/studio/clients${qs({ loc: k })}`} className={`rounded-md px-3 py-1.5 ${filter === k ? "bg-stone-900 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200 hover:ring-stone-300"}`}>
              {label}
            </Link>
          ))}
          <span className="mx-1 self-center text-stone-300">|</span>
          {CLIENT_SOURCES.map((s) => (
            <Link
              key={s.key}
              href={`/dashboard/studio/clients${qs({ nguon: source === s.key ? "" : s.key })}`}
              className={`rounded-md px-3 py-1.5 ${source === s.key ? "bg-rose-600 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200 hover:ring-stone-300"}`}
            >
              {t(s.label, s.en)}
            </Link>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="card text-center text-sm text-stone-500">
          {clients.length === 0
            ? t("Chưa có khách nào. Thêm lịch chụp hoặc hợp đồng có tên khách là khách tự xuất hiện ở đây.", "No clients yet. Bookings and contracts with a client name show up here automatically.")
            : t("Không có khách nào khớp.", "No matching clients.")}
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {shown.map((c) => {
            const m = totals.get(c.id);
            const next = c.bookings[0];
            return (
              <li key={c.id}>
                <Link href={`/dashboard/studio/clients/${c.id}`} className="block h-full rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/70 transition hover:ring-rose-300">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-stone-900">{c.name}</p>
                      <p className="truncate text-xs text-stone-500">
                        {c.phone ?? t("Chưa có số", "No phone")}
                        {sourceLabel(c.source) && ` · ${sourceLabel(c.source)}`}
                      </p>
                    </div>
                    {!!m?.owed && <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">{t("Nợ", "Owes")} {formatVnd(m.owed)}</span>}
                  </div>
                  <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-600">
                    <span>
                      <Icon name="calendar" /> {c._count.bookings} {t("lịch", "bookings")}
                    </span>
                    <span>
                      <Icon name="contract" /> {c._count.contracts} {t("hợp đồng", "contracts")}
                    </span>
                    {c._count.albums > 0 && (
                      <span>
                        <Icon name="image" /> {c._count.albums} album
                      </span>
                    )}
                    {c._count.reviews > 0 && <span><Icon name="star" className="fill-current" /> {c._count.reviews}</span>}
                    {!!m?.paid && (
                      <span className="text-emerald-700">
                        {t("Đã thu", "Paid")} {formatVnd(m.paid)}
                      </span>
                    )}
                  </p>
                  {next && (
                    <p className="mt-2 truncate rounded-lg bg-sky-50 px-2.5 py-1 text-xs text-sky-800">
                      {t("Sắp tới", "Next")}: {formatDay(dayKey(next.startAt), t.lang)} · {next.title}
                    </p>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
