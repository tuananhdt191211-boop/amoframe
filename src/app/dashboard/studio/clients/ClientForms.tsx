"use client";

import { useActionState, useState, useTransition } from "react";
import { collectBooking, saveClient, saveLedger } from "@/app/actions/studio-clients";
import { useTr } from "@/components/useSiteLang";
import { dayKey } from "@/lib/booking";
import { CLIENT_SOURCES, LEDGER_CATEGORIES, type LedgerKind } from "@/lib/studio-finance-rules";
import type { FormState } from "@/lib/validation";

export type ClientValues = { id?: string; name: string; phone: string; email: string; address: string; source: string; note: string };

/** Thêm / sửa thông tin khách */
export function ClientForm({ initial, submitLabel }: { initial: ClientValues; submitLabel?: string }) {
  const tr = useTr();
  const [state, action, pending] = useActionState<FormState, FormData>(saveClient, {});
  const v = { ...initial, ...(state.values ?? {}) } as ClientValues;
  const err = (k: string) => state.errors?.[k]?.[0];
  const field = (name: keyof ClientValues, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      <span className="field-label">{label}</span>
      <input name={name} defaultValue={v[name]} className="field-input" {...props} />
      {err(name) && <span className="mt-1 block text-xs text-red-600">{err(name)}</span>}
    </label>
  );
  return (
    <form action={action} className="space-y-3">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        {field("name", tr("Tên khách", "Client name"), { required: true, maxLength: 120, placeholder: tr("vd Anh Tuấn & Chị Mai", "e.g. Tuan & Mai") })}
        {field("phone", tr("Số điện thoại", "Phone"), { type: "tel", inputMode: "tel", maxLength: 30 })}
        {field("email", "Email", { type: "email", maxLength: 160 })}
        <label className="block">
          <span className="field-label">{tr("Biết Studio qua", "Found you via")}</span>
          <select name="source" defaultValue={v.source} className="field-input">
            <option value="">{tr("Chưa rõ", "Unknown")}</option>
            {CLIENT_SOURCES.map((s) => (
              <option key={s.key} value={s.key}>
                {tr(s.label, s.en)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {field("address", tr("Địa chỉ", "Address"), { maxLength: 300 })}
      <label className="block">
        <span className="field-label">{tr("Ghi chú riêng", "Private notes")}</span>
        <textarea
          name="note"
          rows={3}
          defaultValue={v.note}
          maxLength={3000}
          placeholder={tr("Sở thích, ngày cưới, phong cách ảnh khách thích…", "Preferences, wedding date, favorite photo style…")}
          className="field-input"
        />
      </label>
      {state.message && <p className={`text-sm font-semibold ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p>}
      <button type="submit" disabled={pending} className="btn-primary !px-5 !py-2 text-sm">
        {pending ? tr("Đang lưu…", "Saving…") : (submitLabel ?? tr("Lưu", "Save"))}
      </button>
    </form>
  );
}

/** Ghi một khoản thu / chi (tùy chọn gắn khách) */
export function LedgerForm({ clients, clientId, defaultKind = "out" }: { clients: { id: string; name: string }[]; clientId?: string; defaultKind?: LedgerKind }) {
  const tr = useTr();
  const [state, action, pending] = useActionState<FormState, FormData>(saveLedger, {});
  const v = state.values ?? {};
  const [kind, setKind] = useState<LedgerKind>((v.kind as LedgerKind) || defaultKind);
  const err = (k: string) => state.errors?.[k]?.[0];
  return (
    <form action={action} className="space-y-3">
      <div className="flex gap-1 rounded-full bg-stone-100 p-1 text-sm font-semibold" role="radiogroup" aria-label={tr("Loại", "Type")}>
        {(["out", "in"] as const).map((k) => (
          <label key={k} className={`flex-1 cursor-pointer rounded-full px-4 py-1.5 text-center transition ${kind === k ? (k === "in" ? "bg-emerald-600 text-white" : "bg-rose-600 text-white") : "text-stone-600"}`}>
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
            {k === "in" ? tr("Khoản thu", "Income") : tr("Khoản chi", "Expense")}
          </label>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="field-label">{tr("Số tiền", "Amount")}</span>
          <input name="amountVnd" inputMode="numeric" defaultValue={v.amountVnd} placeholder={tr("vd 500k, 2tr", "e.g. 500k, 2tr")} className="field-input" required />
          {err("amountVnd") && <span className="mt-1 block text-xs text-red-600">{err("amountVnd")}</span>}
        </label>
        <label className="block">
          <span className="field-label">{tr("Ngày", "Date")}</span>
          <input type="date" name="day" defaultValue={v.day || dayKey(new Date())} className="field-input" required />
          {err("day") && <span className="mt-1 block text-xs text-red-600">{err("day")}</span>}
        </label>
        <label className="block">
          <span className="field-label">{tr("Hạng mục", "Category")}</span>
          <select key={kind} name="category" defaultValue={v.category && v.kind === kind ? v.category : LEDGER_CATEGORIES[kind][0].key} className="field-input">
            {LEDGER_CATEGORIES[kind].map((c) => (
              <option key={c.key} value={c.key}>
                {tr(c.label, c.en)}
              </option>
            ))}
          </select>
        </label>
        {clientId ? (
          <input type="hidden" name="clientId" value={clientId} />
        ) : (
          <label className="block">
            <span className="field-label">{tr("Khách (không bắt buộc)", "Client (optional)")}</span>
            <select name="clientId" defaultValue={v.clientId ?? ""} className="field-input">
              <option value="">{tr("Không gắn khách", "No client")}</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <label className="block">
        <span className="field-label">{tr("Ghi chú", "Note")}</span>
        <input name="note" maxLength={300} defaultValue={v.note} placeholder={tr("vd Trả trợ lý buổi chụp ngoại cảnh", "e.g. Paid the assistant for the outdoor shoot")} className="field-input" />
      </label>
      {state.message && <p className={`text-sm font-semibold ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p>}
      <button type="submit" disabled={pending} className="btn-primary !px-5 !py-2 text-sm">
        {pending ? tr("Đang lưu…", "Saving…") : tr("Ghi lại", "Save")}
      </button>
    </form>
  );
}

/** Lịch chưa có hợp đồng còn nợ: bấm để ghi đã thu đủ */
export function CollectButton({ bookingId }: { bookingId: string }) {
  const tr = useTr();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setMsg((await collectBooking(bookingId)).message ?? null))}
        className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
      >
        {pending ? "…" : tr("Đã thu đủ", "Mark paid")}
      </button>
      {msg && <span className="text-xs text-stone-500">{msg}</span>}
    </span>
  );
}
