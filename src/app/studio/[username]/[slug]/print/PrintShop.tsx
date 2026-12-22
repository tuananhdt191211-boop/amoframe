"use client";
/* eslint-disable @next/next/no-img-element -- ảnh Studio phát qua route có kiểm tra quyền, đã đổi cỡ sẵn */

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { cancelPrintOrder, placePrintOrder } from "@/app/actions/prints";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { PRINT_LIMITS, addToCart, photoRange, printKindOf, productTitle, type CartLine, type PrintProductRule } from "@/lib/studio-print-rules";
import { studioMediaUrl } from "@/lib/studio-tags";

type Product = PrintProductRule & { note: string | null };
type Photo = { id: string; width: number; height: number };

const money = (n: number) => `${n.toLocaleString("vi-VN")}đ`;
const cartKey = (albumId: string) => `print-cart:${albumId}`;

/**
 * Trang đặt in của khách: chọn sản phẩm → chọn ảnh → giỏ (lưu trong máy) → thông tin nhận → gửi đơn.
 * Giá ở đây chỉ để khách xem; server tính lại toàn bộ từ bảng giá (pricePrintCart).
 */
export function PrintShop({
  albumId,
  products,
  photos,
  ship,
  pickup,
  initialPhoto,
}: {
  albumId: string;
  products: Product[];
  photos: Photo[];
  /** Phí giao tận nơi; null = không giao */
  ship: number | null;
  pickup: boolean;
  initialPhoto?: string;
}) {
  const tr = useTr();
  const router = useRouter();
  const photoIds = useMemo(() => new Set(photos.map((p) => p.id)), [photos]);
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const firstSingle = products.find((p) => p.kind !== "album") ?? products[0];
  const [productId, setProductId] = useState<string | null>(initialPhoto && photoIds.has(initialPhoto) ? firstSingle.id : null);
  const [picked, setPicked] = useState<string[]>(initialPhoto && photoIds.has(initialPhoto) ? [initialPhoto] : []);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [delivery, setDelivery] = useState<"ship" | "pickup">(pickup ? "pickup" : "ship");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Giỏ lưu trong máy theo album: khách đóng trang rồi quay lại vẫn còn (bỏ dòng có ảnh / sản phẩm không còn)
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(cartKey(albumId)) ?? "[]") as CartLine[];
      // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc localStorage một lần sau khi hydrate
      setCart(raw.filter((l) => byId.get(l.productId)?.active && l.mediaIds.length && l.mediaIds.every((m) => photoIds.has(m))));
    } catch {}
    setLoaded(true);
  }, [albumId, byId, photoIds]);
  useEffect(() => {
    if (loaded) localStorage.setItem(cartKey(albumId), JSON.stringify(cart));
  }, [albumId, cart, loaded]);

  const product = productId ? byId.get(productId) : undefined;
  const [min, max] = product ? photoRange(product) : [1, 1];
  const isBook = product?.kind === "album";
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : isBook && p.length >= max ? p : [...p, id]));
  const choose = (id: string) => {
    const next = byId.get(id)!;
    // Đổi giữa ảnh lẻ và album thì giữ lựa chọn nếu còn hợp lệ
    if (next.kind === "album") setPicked((p) => p.slice(0, photoRange(next)[1]));
    setProductId(id);
    setError(null);
  };
  const canAdd = !!product && (isBook ? picked.length >= min && picked.length <= max : picked.length > 0);
  const add = () => {
    if (!product || !canAdd) return;
    setCart((c) => (isBook ? addToCart(c, { productId: product.id, mediaIds: picked, qty: 1 }) : picked.reduce((acc, m) => addToCart(acc, { productId: product.id, mediaIds: [m], qty: 1 }), c)));
    setPicked([]);
    setProductId(null);
    document.getElementById("gio-in")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const setQty = (i: number, qty: number) => setCart((c) => c.map((l, j) => (j === i ? { ...l, qty: Math.max(1, Math.min(PRINT_LIMITS.qty, qty)) } : l)));
  const remove = (i: number) => setCart((c) => c.filter((_, j) => j !== i));

  const subtotal = cart.reduce((s, l) => s + (byId.get(l.productId)?.priceVnd ?? 0) * l.qty, 0);
  const shipFee = delivery === "ship" ? (ship ?? 0) : 0;

  const submit = (fd: FormData) => {
    setError(null);
    start(async () => {
      const r = await placePrintOrder(albumId, {
        cart,
        name: String(fd.get("name") ?? ""),
        phone: String(fd.get("phone") ?? ""),
        delivery,
        address: String(fd.get("address") ?? ""),
        note: String(fd.get("note") ?? ""),
        website: String(fd.get("website") ?? ""),
      }).catch(() => ({ ok: false as const, error: tr("Mạng chập chờn, thử gửi lại", "Network problem, try again") }));
      if (!r.ok) return setError(r.error);
      localStorage.removeItem(cartKey(albumId));
      setCart([]);
      router.replace(`?don=${r.token}`, { scroll: true });
      router.refresh();
    });
  };

  return (
    <div className="space-y-6 pb-24">
      <section>
        <h2 className="text-lg font-bold">1. {tr("Chọn loại in", "Choose what to print")}</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {products.map((p) => {
            const kind = printKindOf(p.kind);
            const [a, b] = photoRange(p);
            const on = p.id === productId;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => choose(p.id)}
                className={`flex items-start gap-3 rounded-2xl bg-white p-3.5 text-left ring-1 transition ${on ? "ring-2 ring-rose-500" : "ring-stone-200 hover:ring-stone-300"}`}
              >
                <span className={`grid size-10 shrink-0 place-items-center rounded-full ${on ? "bg-rose-600 text-white" : "bg-rose-50 text-rose-600"}`}>
                  <Icon name={kind.icon} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-semibold text-stone-900">{productTitle(p)}</span>
                  <span className="block text-xs text-stone-500">
                    {tr(kind.label, kind.en)}
                    {p.kind === "album" && ` · ${a === b ? tr(`${a} ảnh`, `${a} photos`) : tr(`${a}–${b} ảnh`, `${a}–${b} photos`)}`}
                  </span>
                  {p.note && <span className="mt-0.5 line-clamp-2 block text-xs text-stone-500">{p.note}</span>}
                </span>
                <span className="shrink-0 text-right font-bold tabular-nums text-rose-600">
                  {money(p.priceVnd)}
                  <span className="block text-[11px] font-normal text-stone-500">{p.kind === "album" ? tr("/ cuốn", "/ book") : tr("/ tấm", "/ print")}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {product && (
        <section>
          <h2 className="text-lg font-bold">2. {isBook ? tr(`Chọn ảnh cho cuốn album (${min === max ? min : `${min}–${max}`} ảnh)`, `Pick photos for the book (${min === max ? min : `${min}–${max}`})`) : tr("Chọn ảnh muốn in", "Pick the photos to print")}</h2>
          <p className="mt-1 text-sm text-stone-500">
            {isBook ? tr("Bấm ảnh theo thứ tự bạn muốn xếp trong cuốn.", "Tap photos in the order you want them in the book.") : tr("Mỗi ảnh chọn là một tấm; đổi số lượng trong giỏ.", "Each photo is one print; change quantities in the cart.")}
          </p>
          <ul className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-6">
            {photos.map((ph) => {
              const n = picked.indexOf(ph.id);
              return (
                <li key={ph.id}>
                  <button type="button" onClick={() => toggle(ph.id)} aria-pressed={n >= 0} className="relative block w-full overflow-hidden rounded-lg bg-stone-100">
                    <img src={studioMediaUrl(ph.id)} alt="" loading="lazy" className={`aspect-square w-full object-cover transition ${n >= 0 ? "scale-[0.92] rounded-md" : ""}`} />
                    <span
                      className={`absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full text-xs font-bold ring-2 ring-white ${n >= 0 ? "bg-rose-600 text-white" : "bg-black/25 text-transparent"}`}
                      aria-hidden
                    >
                      {isBook ? n + 1 || "" : "✓"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="above-tabbar fixed inset-x-3 bottom-3 z-30 mx-auto flex max-w-xl items-center gap-3 rounded-2xl bg-stone-900 p-3 text-white shadow-xl">
            <p className="min-w-0 flex-1 text-sm">
              <span className="block truncate font-semibold">{productTitle(product)}</span>
              <span className="text-white/70">
                {isBook ? tr(`Đã chọn ${picked.length}/${max} ảnh`, `${picked.length}/${max} photos picked`) : tr(`Đã chọn ${picked.length} ảnh`, `${picked.length} photos picked`)}
                {isBook && picked.length < min && ` · ${tr(`cần ít nhất ${min}`, `at least ${min}`)}`}
              </span>
            </p>
            <button type="button" disabled={!canAdd} onClick={add} className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-semibold text-stone-900 disabled:opacity-40">
              {tr("Thêm vào giỏ", "Add to cart")}
              {canAdd && ` · ${money(product.priceVnd * (isBook ? 1 : picked.length))}`}
            </button>
          </div>
        </section>
      )}

      <section id="gio-in" className="scroll-mt-20">
        <h2 className="text-lg font-bold">
          {product ? 3 : 2}. {tr("Giỏ in", "Print cart")}
          {cart.length > 0 && <span className="ml-2 text-sm font-normal text-stone-500">({cart.length})</span>}
        </h2>
        {cart.length === 0 ? (
          <p className="mt-2 rounded-2xl bg-white p-4 text-sm text-stone-500 ring-1 ring-stone-200">{tr("Chưa có ảnh nào. Chọn loại in ở trên rồi chọn ảnh.", "Nothing yet. Choose a print type above, then pick photos.")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-stone-200 overflow-hidden rounded-2xl bg-white ring-1 ring-stone-200">
            {cart.map((l, i) => {
              const p = byId.get(l.productId)!;
              return (
                <li key={`${l.productId}-${l.mediaIds.join(",")}`} className="flex items-center gap-3 p-3">
                  <div className="relative size-14 shrink-0">
                    <img src={studioMediaUrl(l.mediaIds[0])} alt="" className="size-14 rounded-lg object-cover" />
                    {l.mediaIds.length > 1 && <span className="absolute -bottom-1 -right-1 rounded-full bg-stone-900 px-1.5 text-[11px] font-semibold text-white">+{l.mediaIds.length - 1}</span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{productTitle(p)}</p>
                    <p className="text-xs text-stone-500">
                      {money(p.priceVnd)}
                      {p.kind === "album" && ` · ${l.mediaIds.length} ${tr("ảnh", "photos")}`}
                    </p>
                    <div className="mt-1 flex items-center gap-1">
                      <button type="button" onClick={() => setQty(i, l.qty - 1)} disabled={l.qty <= 1} className="grid size-7 place-items-center rounded-full ring-1 ring-stone-300 disabled:opacity-40" aria-label={tr("Bớt", "Less")}>
                        −
                      </button>
                      <span className="w-8 text-center text-sm font-semibold tabular-nums">{l.qty}</span>
                      <button type="button" onClick={() => setQty(i, l.qty + 1)} disabled={l.qty >= PRINT_LIMITS.qty} className="grid size-7 place-items-center rounded-full ring-1 ring-stone-300 disabled:opacity-40" aria-label={tr("Thêm", "More")}>
                        +
                      </button>
                      <button type="button" onClick={() => remove(i)} className="ml-2 text-xs font-semibold text-stone-500 hover:text-red-600">
                        {tr("Bỏ", "Remove")}
                      </button>
                    </div>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">{money(p.priceVnd * l.qty)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {cart.length > 0 && (
        <section>
          <h2 className="text-lg font-bold">
            {product ? 4 : 3}. {tr("Thông tin nhận ảnh", "Delivery details")}
          </h2>
          <form action={submit} className="mt-3 space-y-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
            <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] size-px opacity-0" />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">{tr("Tên người nhận", "Recipient name")}</span>
                <input name="name" required minLength={2} maxLength={80} autoComplete="name" className="field-input" />
              </label>
              <label className="block">
                <span className="field-label">{tr("Số điện thoại", "Phone")}</span>
                <input name="phone" required type="tel" inputMode="tel" maxLength={30} autoComplete="tel" className="field-input" />
              </label>
            </div>
            {ship !== null && pickup && (
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["pickup", tr("Nhận tại studio", "Pick up at the studio")],
                    ["ship", `${tr("Giao tận nơi", "Delivery")} · ${ship ? money(ship) : tr("miễn phí", "free")}`],
                  ] as const
                ).map(([v, label]) => (
                  <label key={v} className={`cursor-pointer rounded-full px-3.5 py-1.5 text-sm ring-1 ${delivery === v ? "bg-rose-50 font-semibold text-rose-700 ring-rose-300" : "bg-white text-stone-600 ring-stone-200"}`}>
                    <input type="radio" name="delivery" value={v} checked={delivery === v} onChange={() => setDelivery(v)} className="sr-only" />
                    {label}
                  </label>
                ))}
              </div>
            )}
            {ship === null && <p className="text-sm text-stone-600">{tr("Nhận ảnh tại studio.", "Pick up at the studio.")}</p>}
            {delivery === "ship" && (
              <label className="block">
                <span className="field-label">{tr("Địa chỉ giao", "Delivery address")}</span>
                <textarea name="address" required minLength={8} maxLength={PRINT_LIMITS.address} rows={2} autoComplete="street-address" className="field-input" />
              </label>
            )}
            <label className="block">
              <span className="field-label">{tr("Ghi chú cho studio (không bắt buộc)", "Note for the studio (optional)")}</span>
              <textarea name="note" maxLength={PRINT_LIMITS.orderNote} rows={2} placeholder={tr("vd Ảnh số 3 in đen trắng", "e.g. Print photo 3 in black and white")} className="field-input" />
            </label>
            <dl className="space-y-1 border-t border-stone-200 pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-stone-500">{tr("Tiền in", "Prints")}</dt>
                <dd className="tabular-nums">{money(subtotal)}</dd>
              </div>
              {delivery === "ship" && (
                <div className="flex justify-between">
                  <dt className="text-stone-500">{tr("Phí giao", "Delivery")}</dt>
                  <dd className="tabular-nums">{shipFee ? money(shipFee) : tr("Miễn phí", "Free")}</dd>
                </div>
              )}
              <div className="flex justify-between text-base font-bold">
                <dt>{tr("Tổng", "Total")}</dt>
                <dd className="tabular-nums text-rose-600">{money(subtotal + shipFee)}</dd>
              </div>
            </dl>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button disabled={pending} className="btn-primary w-full !py-3">
              {pending ? tr("Đang gửi…", "Sending…") : tr("Gửi đơn in", "Send print order")}
            </button>
            <p className="text-center text-xs text-stone-500">{tr("Studio xác nhận đơn rồi báo bạn. Thanh toán bằng chuyển khoản sau khi gửi đơn.", "The studio confirms your order. You pay by bank transfer after sending it.")}</p>
          </form>
        </section>
      )}
    </div>
  );
}

/** Khách hủy đơn khi studio chưa xác nhận */
export function CancelOrderButton({ token }: { token: string }) {
  const tr = useTr();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          confirm(tr("Hủy đơn in này?", "Cancel this print order?")) &&
          start(async () => {
            const r = await cancelPrintOrder(token);
            if (r.error) setError(r.error);
            else router.refresh();
          })
        }
        className="text-xs font-semibold text-stone-500 hover:text-red-600 hover:underline"
      >
        {pending ? "…" : tr("Hủy đơn", "Cancel order")}
      </button>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
