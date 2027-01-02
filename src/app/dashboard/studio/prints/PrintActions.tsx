"use client";

import { useActionState, useState, useTransition } from "react";
import { deletePrintProduct, movePrintProduct, savePrintProduct, savePrintSettings, setPrintPaid, setPrintStatus } from "@/app/actions/prints";
import type { PrintState } from "@/lib/print-save";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";
import { parseMoney } from "@/lib/booking";
import { PRINT_KINDS, PRINT_LIMITS, PRINT_STATUS, nextPrintStatus, type PrintKind, type PrintStatus } from "@/lib/studio-print-rules";

const money = (n: number) => `${n.toLocaleString("vi-VN")}đ`;

/** "Đánh dấu đã nhận" / "✓ Đã nhận" tiền của một đơn in */
export function PrintPaidButton({ id, paid }: { id: string; paid: boolean }) {
  const [pending, start] = useTransition();
  const tr = useTr();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => setPrintPaid(id, !paid))}
      className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition ${paid ? "bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200" : "bg-white text-stone-700 ring-1 ring-stone-300 hover:ring-emerald-400"}`}
    >
      {pending ? "…" : paid ? tr("✓ Đã nhận tiền", "✓ Paid") : tr("Đánh dấu đã nhận tiền", "Mark paid")}
    </button>
  );
}

/** Nút sang bước kế tiếp + hủy / mở lại đơn */
export function PrintStatusActions({ id, status }: { id: string; status: PrintStatus }) {
  const [pending, start] = useTransition();
  const tr = useTr();
  const next = nextPrintStatus(status);
  const NEXT_LABEL: Partial<Record<PrintStatus, [string, string]>> = {
    CONFIRMED: ["Xác nhận đơn", "Confirm order"],
    PRINTING: ["Bắt đầu in", "Start printing"],
    READY: ["Đã in xong", "Printed"],
    DONE: ["Đã giao cho khách", "Delivered"],
  };
  const go = (to: PrintStatus) => start(() => setPrintStatus(id, to));
  return (
    <div className="flex flex-wrap items-center gap-2">
      {next && (
        <button type="button" disabled={pending} onClick={() => go(next)} className="btn-primary !px-4 !py-2 text-sm">
          {pending ? "…" : tr(...NEXT_LABEL[next]!)} <Icon name="arrowRight" />
        </button>
      )}
      {status !== "DONE" && status !== "CANCELLED" && (
        <button
          type="button"
          disabled={pending}
          onClick={() => confirm(tr("Hủy đơn in này? Khách sẽ thấy đơn đã hủy.", "Cancel this print order? The client will see it as cancelled.")) && go("CANCELLED")}
          className="px-2 text-xs font-semibold text-amber-700 hover:underline"
        >
          {tr("Hủy đơn", "Cancel order")}
        </button>
      )}
      {status === "CANCELLED" && (
        <button type="button" disabled={pending} onClick={() => go("NEW")} className="btn-secondary !px-4 !py-2 text-sm">
          {tr("Mở lại đơn", "Reopen order")}
        </button>
      )}
    </div>
  );
}

/** Chọn bước bất kỳ (sửa khi bấm nhầm) */
export function PrintStatusSelect({ id, status }: { id: string; status: PrintStatus }) {
  const [pending, start] = useTransition();
  const tr = useTr();
  return (
    <label className="inline-flex items-center gap-2 text-xs text-stone-500">
      {tr("Đổi trạng thái", "Set status")}
      <select
        disabled={pending}
        value={status}
        onChange={(e) => start(() => setPrintStatus(id, e.target.value))}
        className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs text-stone-800"
      >
        {(Object.keys(PRINT_STATUS) as PrintStatus[]).map((s) => (
          <option key={s} value={s}>
            {tr(PRINT_STATUS[s].label, PRINT_STATUS[s].en)}
          </option>
        ))}
      </select>
    </label>
  );
}

export type ProductValues = { id?: string; kind: PrintKind; name: string; size: string; price: string; minPhotos: string; maxPhotos: string; note: string; active: boolean };

export const EMPTY_PRODUCT: ProductValues = { kind: "print", name: "", size: "", price: "", minPhotos: "20", maxPhotos: "40", note: "", active: true };

/** Thêm / sửa một sản phẩm trong bảng giá in */
export function ProductForm({ initial, onDone }: { initial: ProductValues; onDone?: () => void }) {
  const tr = useTr();
  const [kind, setKind] = useState<PrintKind>(initial.kind);
  const [price, setPrice] = useState(initial.price);
  const [state, action, pending] = useActionState<PrintState, FormData>(async (prev, fd) => {
    const r = await savePrintProduct(prev, fd);
    if (r.ok && !initial.id) setPrice("");
    if (r.ok) onDone?.();
    return r;
  }, {});
  const parsed = parseMoney(price);
  const PLACEHOLDER: Record<PrintKind, [string, string]> = {
    print: ["vd Ảnh in lụa", "e.g. Silk photo print"],
    frame: ["vd Khung gỗ sồi", "e.g. Oak frame"],
    album: ["vd Album ép gỗ 30 trang", "e.g. Hardcover photo book, 30 pages"],
  };
  return (
    <form action={action} className="space-y-3">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="kind" value={kind} />
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={tr("Loại", "Type")}>
        {PRINT_KINDS.map((k) => (
          <button
            key={k.key}
            type="button"
            role="radio"
            aria-checked={kind === k.key}
            onClick={() => setKind(k.key)}
            className={`rounded-xl px-2 py-2.5 text-center text-xs font-semibold ring-1 transition ${kind === k.key ? "bg-rose-50 text-rose-700 ring-rose-300" : "bg-white text-stone-600 ring-stone-200 hover:ring-stone-300"}`}
          >
            <Icon name={k.icon} />
            <span className="mt-1 block">{tr(k.label, k.en)}</span>
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">{tr("Tên sản phẩm", "Product name")}</span>
          <input name="name" required maxLength={PRINT_LIMITS.name} defaultValue={initial.name} placeholder={tr(...PLACEHOLDER[kind])} className="field-input" />
        </label>
        <label className="block">
          <span className="field-label">{tr("Kích thước / chất liệu", "Size / material")}</span>
          <input name="size" maxLength={PRINT_LIMITS.size} defaultValue={initial.size} placeholder={kind === "album" ? "25x25 cm" : "13x18 cm"} className="field-input" />
        </label>
        <label className="block">
          <span className="field-label">{kind === "album" ? tr("Giá một cuốn", "Price per book") : tr("Giá một tấm", "Price each")}</span>
          <input name="price" required inputMode="decimal" maxLength={14} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="50k" className="field-input" />
          <span className="mt-1 block text-xs text-stone-500">{parsed ? money(parsed) : tr("Gõ tắt được: 50k, 1tr2", "Shorthand works: 50k, 1tr2")}</span>
        </label>
        {kind === "album" && (
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="field-label">{tr("Ít nhất (ảnh)", "Min photos")}</span>
              <input name="minPhotos" inputMode="numeric" maxLength={3} defaultValue={initial.minPhotos} className="field-input" />
            </label>
            <label className="block">
              <span className="field-label">{tr("Nhiều nhất (ảnh)", "Max photos")}</span>
              <input name="maxPhotos" inputMode="numeric" maxLength={3} defaultValue={initial.maxPhotos} className="field-input" />
            </label>
          </div>
        )}
      </div>
      <label className="block">
        <span className="field-label">{tr("Mô tả ngắn (không bắt buộc)", "Short description (optional)")}</span>
        <input name="note" maxLength={PRINT_LIMITS.note} defaultValue={initial.note} placeholder={tr("vd Giấy lụa Fuji, ép plastic chống nước", "e.g. Fuji silk paper, waterproof laminate")} className="field-input" />
      </label>
      <label className="flex items-center gap-2 text-sm text-stone-700">
        <input type="checkbox" name="active" defaultChecked={initial.active} className="size-4 accent-rose-600" />
        {tr("Đang bán (khách thấy trên trang đặt in)", "On sale (shown to clients)")}
      </label>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      <div className="flex flex-wrap gap-2">
        <button disabled={pending} className="btn-primary !px-5 !py-2 text-sm">
          {pending ? "…" : initial.id ? tr("Lưu sản phẩm", "Save product") : tr("＋ Thêm vào bảng giá", "＋ Add to price list")}
        </button>
        {onDone && initial.id && (
          <button type="button" onClick={onDone} className="btn-secondary !px-4 !py-2 text-sm">
            {tr("Thôi", "Cancel")}
          </button>
        )}
      </div>
    </form>
  );
}

/** Một dòng trong bảng giá: sửa tại chỗ, lên / xuống, xóa */
export function ProductRow({ product, first, last }: { product: ProductValues & { id: string; summary: string }; first: boolean; last: boolean }) {
  const tr = useTr();
  const [edit, setEdit] = useState(false);
  const [pending, start] = useTransition();
  const kind = PRINT_KINDS.find((k) => k.key === product.kind)!;
  if (edit) {
    return (
      <li className="py-3">
        <ProductForm initial={product} onDone={() => setEdit(false)} />
      </li>
    );
  }
  return (
    <li className={`flex items-start gap-3 py-3 ${product.active ? "" : "opacity-60"}`}>
      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-rose-50 text-rose-600">
        <Icon name={kind.icon} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="break-words font-semibold text-stone-900">
          {product.name}
          {product.size && <span className="font-normal text-stone-500"> · {product.size}</span>}
        </p>
        <p className="text-xs text-stone-500">
          {tr(kind.label, kind.en)} · {product.summary}
          {!product.active && ` · ${tr("ngừng bán", "not on sale")}`}
        </p>
        {product.note && <p className="mt-0.5 line-clamp-2 text-xs text-stone-500">{product.note}</p>}
        <div className="mt-1.5 flex flex-wrap gap-3 text-xs font-semibold">
          <button type="button" onClick={() => setEdit(true)} className="text-stone-700 hover:underline">
            {tr("Sửa", "Edit")}
          </button>
          {!first && (
            <button type="button" disabled={pending} onClick={() => start(() => movePrintProduct(product.id, -1))} className="text-stone-500 hover:underline" aria-label={tr("Đưa lên", "Move up")}>
              <Icon name="arrowUp" />
            </button>
          )}
          {!last && (
            <button type="button" disabled={pending} onClick={() => start(() => movePrintProduct(product.id, 1))} className="text-stone-500 hover:underline" aria-label={tr("Đưa xuống", "Move down")}>
              <Icon name="arrowDown" />
            </button>
          )}
          <button
            type="button"
            disabled={pending}
            onClick={() => confirm(tr("Xóa sản phẩm này khỏi bảng giá? Đơn cũ vẫn giữ nguyên.", "Delete this product? Existing orders keep their lines.")) && start(() => deletePrintProduct(product.id))}
            className="text-red-600 hover:underline"
          >
            {tr("Xóa", "Delete")}
          </button>
        </div>
      </div>
      <span className="shrink-0 font-semibold tabular-nums text-stone-900">{money(Number(product.price))}</span>
    </li>
  );
}

/** Cách khách nhận ảnh in + lưu ý */
export function PrintSettingsForm({ shipVnd, pickup, note }: { shipVnd: number | null; pickup: boolean; note: string }) {
  const tr = useTr();
  const [mode, setMode] = useState(shipVnd === null ? "none" : shipVnd === 0 ? "free" : "fee");
  const [state, action, pending] = useActionState<PrintState, FormData>(savePrintSettings, {});
  const opts: [string, string, string][] = [
    ["none", "Không giao tận nơi", "No delivery"],
    ["free", "Giao miễn phí", "Free delivery"],
    ["fee", "Giao có phí", "Paid delivery"],
  ];
  return (
    <form action={action} className="space-y-3">
      <fieldset>
        <legend className="field-label">{tr("Giao tận nơi", "Delivery")}</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {opts.map(([v, vi, en]) => (
            <label key={v} className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-sm ring-1 ${mode === v ? "bg-rose-50 font-semibold text-rose-700 ring-rose-300" : "bg-white text-stone-600 ring-stone-200"}`}>
              <input type="radio" name="ship" value={v} checked={mode === v} onChange={() => setMode(v)} className="sr-only" />
              {tr(vi, en)}
            </label>
          ))}
        </div>
      </fieldset>
      {mode === "fee" && (
        <label className="block max-w-48">
          <span className="field-label">{tr("Phí giao mỗi đơn", "Fee per order")}</span>
          <input name="shipFee" required inputMode="decimal" maxLength={12} defaultValue={shipVnd ? String(shipVnd) : ""} placeholder="30k" className="field-input" />
        </label>
      )}
      <label className="flex items-center gap-2 text-sm text-stone-700">
        <input type="checkbox" name="pickup" defaultChecked={pickup} className="size-4 accent-rose-600" />
        {tr("Cho khách tới nhận tại studio", "Clients can pick up at the studio")}
      </label>
      <label className="block">
        <span className="field-label">{tr("Lưu ý cho khách (không bắt buộc)", "Note for clients (optional)")}</span>
        <textarea name="note" rows={2} maxLength={PRINT_LIMITS.note} defaultValue={note} placeholder={tr("vd In giấy lụa Fuji, giao sau 3-5 ngày làm việc", "e.g. Fuji silk paper, ready in 3-5 working days")} className="field-input" />
      </label>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.ok && <p className="text-sm text-emerald-700"><Icon name="check" /> {tr("Đã lưu.", "Saved.")}</p>}
      <button disabled={pending} className="btn-primary !px-5 !py-2 text-sm">
        {pending ? "…" : tr("Lưu cách giao", "Save delivery")}
      </button>
    </form>
  );
}
