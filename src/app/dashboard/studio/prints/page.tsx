import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { Icon } from "@/components/MenuIcon";
import { dayKey, formatDay } from "@/lib/booking";
import { myContractProfile } from "@/lib/contracts-server";
import { db } from "@/lib/db";
import { formatVnd } from "@/lib/plans";
import { getTr } from "@/lib/site-lang-server";
import { PRINT_STATUS, photoRange, printStatusOf, type PrintKind, type PrintStatus } from "@/lib/studio-print-rules";
import { EMPTY_PRODUCT, PrintPaidButton, PrintSettingsForm, ProductForm, ProductRow } from "./PrintActions";

export const metadata: Metadata = { title: "Đơn in ảnh" };

const FILTERS: Record<string, { vi: string; en: string; where: Prisma.StudioPrintOrderWhereInput }> = {
  "": { vi: "Tất cả", en: "All", where: {} },
  moi: { vi: "Mới", en: "New", where: { status: "NEW" } },
  "dang-lam": { vi: "Đang làm", en: "In progress", where: { status: { in: ["CONFIRMED", "PRINTING", "READY"] } } },
  "chua-tra": { vi: "Chưa trả tiền", en: "Unpaid", where: { paidAt: null, status: { notIn: ["NEW", "CANCELLED"] } } },
  xong: { vi: "Đã giao", en: "Delivered", where: { status: "DONE" } },
  huy: { vi: "Đã hủy", en: "Cancelled", where: { status: "CANCELLED" } },
};
const FILTER_KEYS = ["", "moi", "dang-lam", "chua-tra", "xong", "huy"] as const;
type FilterKey = (typeof FILTER_KEYS)[number];

export default async function PrintsPage({ searchParams }: PageProps<"/dashboard/studio/prints">) {
  const [sp, profile, t] = await Promise.all([searchParams, myContractProfile(), getTr()]);
  const tab = sp.tab === "gia" ? "gia" : "don";
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const loc = (FILTER_KEYS as readonly string[]).includes(one(sp.loc)) ? (one(sp.loc) as FilterKey) : "";
  const albumId = one(sp.album) || null;

  const [newCount, products, settings] = await Promise.all([
    db.studioPrintOrder.count({ where: { profileId: profile.id, status: "NEW" } }),
    db.studioPrintProduct.findMany({ where: { profileId: profile.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.creatorProfile.findUnique({ where: { id: profile.id }, select: { printShipVnd: true, printPickup: true, printNote: true, _count: { select: { albums: { where: { allowPrints: true } } } } } }),
  ]);
  const href = (q: Record<string, string | null>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ tab: tab === "gia" ? "gia" : null, loc: loc || null, album: albumId, ...q })) if (v) p.set(k, v);
    const s = p.toString();
    return `/dashboard/studio/prints${s ? `?${s}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/studio" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
          <Icon name="arrowLeft" /> Creator Studio
        </Link>
        <h1 className="mt-2 text-3xl font-normal">{t("Đơn in ảnh", "Print orders")}</h1>
        <p className="mt-1 text-sm text-stone-500">
          {t("Khách chọn ảnh trong album để đặt in lẻ, khung, album in theo bảng giá của bạn; tiền chuyển thẳng vào tài khoản của bạn.", "Clients pick photos in an album to order prints, frames and photo books from your price list; the money goes straight to your account.")}
        </p>
      </div>

      <nav className="flex gap-1 rounded-lg bg-stone-100 p-1 text-sm font-semibold sm:inline-flex">
        <Link href="/dashboard/studio/prints" aria-current={tab === "don" ? "page" : undefined} className={`flex-1 rounded-lg px-4 py-2 text-center ${tab === "don" ? "bg-white shadow-sm" : "text-stone-500"}`}>
          {t("Đơn in", "Orders")}
          {newCount > 0 && <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">{newCount}</span>}
        </Link>
        <Link href="/dashboard/studio/prints?tab=gia" aria-current={tab === "gia" ? "page" : undefined} className={`flex-1 rounded-lg px-4 py-2 text-center ${tab === "gia" ? "bg-white shadow-sm" : "text-stone-500"}`}>
          {t("Bảng giá & giao hàng", "Prices & delivery")}
        </Link>
      </nav>

      {tab === "gia" ? (
        <PriceTab profile={profile} products={products} settings={settings!} t={t} />
      ) : (
        <Orders profileId={profile.id} loc={loc} albumId={albumId} href={href} hasProducts={products.some((p) => p.active)} printAlbums={settings!._count.albums} t={t} />
      )}
    </div>
  );
}

type Tr = Awaited<ReturnType<typeof getTr>>;

async function Orders({ profileId, loc, albumId, href, hasProducts, printAlbums, t }: { profileId: string; loc: FilterKey; albumId: string | null; href: (q: Record<string, string | null>) => string; hasProducts: boolean; printAlbums: number; t: Tr }) {
  const [orders, album] = await Promise.all([
    db.studioPrintOrder.findMany({
      where: { profileId, ...FILTERS[loc].where, ...(albumId && { albumId }) },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true,
        code: true,
        customerName: true,
        status: true,
        totalVnd: true,
        paidAt: true,
        delivery: true,
        createdAt: true,
        album: { select: { title: true } },
        items: { select: { qty: true, kind: true, mediaIds: true } },
      },
    }),
    albumId ? db.studioAlbum.findFirst({ where: { id: albumId, profileId }, select: { title: true } }) : null,
  ]);

  return (
    <section className="space-y-4">
      {(!hasProducts || printAlbums === 0) && (
        <div className="card !p-4 text-sm">
          <p className="font-semibold">{t("Bắt đầu nhận đơn in trong 2 bước", "Start taking print orders in 2 steps")}</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-stone-600">
            <li className={hasProducts ? "text-emerald-700" : ""}>
              {hasProducts ? "✓ " : ""}
              <Link href="/dashboard/studio/prints?tab=gia" className="font-semibold underline">
                {t("Lập bảng giá in", "Set up your print prices")}
              </Link>{" "}
              {t("(ảnh lẻ, khung, album in) và cách giao.", "(prints, frames, photo books) and delivery.")}
            </li>
            <li className={printAlbums > 0 ? "text-emerald-700" : ""}>
              {printAlbums > 0 ? "✓ " : ""}
              {t("Mở album gửi khách, bật “Cho khách đặt in ảnh” trong cài đặt album.", "Open a client album and turn on “Let clients order prints” in its settings.")}
            </li>
          </ol>
        </div>
      )}

      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 text-sm">
        {FILTER_KEYS.map((k) => (
          <Link key={k} href={href({ loc: k || null })} className={`shrink-0 rounded-lg px-3.5 py-1.5 font-semibold ring-1 ${loc === k ? "bg-stone-900 text-white ring-stone-900" : "bg-white text-stone-600 ring-stone-200"}`}>
            {t(FILTERS[k].vi, FILTERS[k].en)}
          </Link>
        ))}
      </div>
      {album && (
        <p className="text-sm text-stone-600">
          {t("Album", "Album")}: <b>{album.title}</b>{" "}
          <Link href={href({ album: null })} className="ml-1 text-stone-400 hover:text-stone-700" aria-label={t("Bỏ lọc album", "Clear album filter")}>
            <Icon name="close" />
          </Link>
        </p>
      )}

      {orders.length === 0 ? (
        <p className="card !p-6 text-center text-sm text-stone-500">{t("Chưa có đơn in nào.", "No print orders yet.")}</p>
      ) : (
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl bg-white ring-1 ring-stone-200">
          {orders.map((o) => {
            const st = printStatusOf(o.status);
            const photos = o.items.reduce((n, i) => n + i.mediaIds.length * (i.kind === "album" ? 1 : i.qty), 0);
            return (
              <li key={o.id} className="flex items-start gap-3 px-4 py-3">
                <Link href={`/dashboard/studio/prints/${o.id}`} className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="truncate font-semibold text-stone-900">{o.customerName}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.chip}`}>{t(st.label, st.en)}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-stone-500">
                    <span className="font-mono">{o.code}</span> · {formatDay(dayKey(o.createdAt), t.lang)} · {o.items.length} {t("dòng", "lines")} · {photos} {t("ảnh", "photos")} ·{" "}
                    {o.delivery === "ship" ? t("giao tận nơi", "delivery") : t("nhận tại studio", "pick-up")}
                  </p>
                  {o.album && <p className="truncate text-xs text-stone-400">{o.album.title}</p>}
                </Link>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="font-semibold tabular-nums">{formatVnd(o.totalVnd)}</span>
                  {o.status !== "CANCELLED" && <PrintPaidButton id={o.id} paid={!!o.paidAt} />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

type Product = Awaited<ReturnType<typeof db.studioPrintProduct.findMany>>[number];

function PriceTab({
  profile,
  products,
  settings,
  t,
}: {
  profile: { bankBin: string | null; bankAccountNo: string | null };
  products: Product[];
  settings: { printShipVnd: number | null; printPickup: boolean; printNote: string | null };
  t: Tr;
}) {
  const hasBank = !!(profile.bankBin && profile.bankAccountNo);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <section className="card !p-4 sm:!p-6">
        <h2 className="text-lg font-bold">{t("Bảng giá in", "Print price list")}</h2>
        <p className="mt-1 text-sm text-stone-500">
          {t("Khách thấy theo đúng thứ tự này. Ảnh lẻ và khung tính theo từng ảnh, album in tính theo cuốn.", "Clients see them in this order. Prints and frames are priced per photo, photo books per book.")}
        </p>
        {products.length > 0 && (
          <ul className="mt-3 divide-y divide-stone-200">
            {products.map((p, i) => {
              const [min, max] = photoRange(p);
              return (
                <ProductRow
                  key={p.id}
                  first={i === 0}
                  last={i === products.length - 1}
                  product={{
                    id: p.id,
                    kind: p.kind as PrintKind,
                    name: p.name,
                    size: p.size ?? "",
                    price: String(p.priceVnd),
                    minPhotos: String(p.minPhotos),
                    maxPhotos: String(p.maxPhotos),
                    note: p.note ?? "",
                    active: p.active,
                    summary: p.kind === "album" ? (min === max ? t(`${min} ảnh / cuốn`, `${min} photos per book`) : t(`${min}–${max} ảnh / cuốn`, `${min}–${max} photos per book`)) : t("mỗi ảnh", "per photo"),
                  }}
                />
              );
            })}
          </ul>
        )}
        <div className="mt-4 rounded-2xl bg-stone-50 p-4 ring-1 ring-stone-200">
          <p className="mb-3 text-sm font-semibold">{t("Thêm sản phẩm", "Add a product")}</p>
          <ProductForm initial={EMPTY_PRODUCT} />
        </div>
      </section>
      <div className="space-y-6">
        <section className="card !p-4 sm:!p-6">
          <h2 className="text-lg font-bold">{t("Giao ảnh in", "Delivery")}</h2>
          <div className="mt-3">
            <PrintSettingsForm shipVnd={settings.printShipVnd} pickup={settings.printPickup} note={settings.printNote ?? ""} />
          </div>
        </section>
        <section className={`rounded-2xl p-4 text-sm ring-1 ${hasBank ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-amber-50 text-amber-800 ring-amber-200"}`}>
          <p className="font-semibold">
            <Icon name="card" /> {t("Nhận tiền", "Getting paid")}
          </p>
          <p className="mt-1">
            {hasBank
              ? t("Khách quét mã VietQR vào tài khoản ngân hàng của bạn, nội dung là mã đơn. Tiền về thì bấm “Đánh dấu đã nhận tiền”.", "Clients scan a VietQR code to your bank account with the order code as the note. Tap “Mark paid” when it arrives.")
              : t("Chưa có tài khoản nhận tiền nên khách chưa có mã VietQR, chỉ thấy “studio sẽ liên hệ”.", "No receiving account yet, so clients get no VietQR code, only “the studio will contact you”.")}{" "}
            <Link href="/dashboard/studio/contracts/settings" className="font-semibold underline">
              {hasBank ? t("Đổi tài khoản", "Change account") : t("Thêm tài khoản", "Add an account")}
            </Link>
          </p>
        </section>
        <p className="text-xs text-stone-500">
          {t("Trạng thái đơn:", "Order steps:")} {(["NEW", "CONFIRMED", "PRINTING", "READY", "DONE"] as PrintStatus[]).map((s) => t(PRINT_STATUS[s].label, PRINT_STATUS[s].en)).join(" → ")}
        </p>
      </div>
    </div>
  );
}
