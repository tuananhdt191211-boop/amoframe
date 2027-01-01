"use client";

import { useActionState, useState, useTransition } from "react";
import { deletePackage, saveContractSettings, savePackage } from "@/app/actions/contracts";
import { formatVnd } from "@/lib/booking";
import { CONTRACT_LIMITS } from "@/lib/contracts";
import { BANKS } from "@/lib/vietqr";
import type { PackageOption } from "@/lib/contracts";
import { Icon } from "@/components/MenuIcon";
import { useTr } from "@/components/useSiteLang";

const err = (e?: string[]) => (e?.length ? <span className="mt-1 block text-xs text-red-600">{e[0]}</span> : null);

/** Tài khoản nhận tiền + thông tin in trên hợp đồng + điều khoản mặc định */
export function ContractSettingsForm({
  initial,
}: {
  initial: { bankBin: string; bankAccountNo: string; bankAccountName: string; contractPhone: string; contractAddress: string; contractTerms: string; defaultTerms: string };
}) {
  const [state, action, pending] = useActionState(saveContractSettings, {});
  const tr = useTr();
  const v = (state.values as Record<string, string> | undefined) ?? {};
  const val = (k: keyof typeof initial) => v[k] ?? initial[k];
  const e = state.errors ?? {};
  return (
    <form action={action} className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="font-bold">
          <Icon name="bank" /> {tr("Tài khoản nhận tiền", "Receiving account")}
        </legend>
        <p className="text-xs text-stone-500">
          {tr("Mã VietQR trên hợp đồng chuyển thẳng vào tài khoản này, đúng số tiền và nội dung từng đợt. Web không giữ tiền của bạn.", "VietQR codes on the contract pay straight into this account, with the exact amount and note of each installment. The site never holds your money.")}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="field-label">{tr("Ngân hàng", "Bank")}</span>
            <select name="bankBin" defaultValue={val("bankBin")} className="field-input">
              <option value="">{tr("— Chọn ngân hàng —", "— Choose a bank —")}</option>
              {BANKS.map((b) => (
                <option key={b.bin} value={b.bin}>
                  {b.name}
                </option>
              ))}
            </select>
            {err(e.bankBin)}
          </label>
          <label className="block">
            <span className="field-label">{tr("Số tài khoản", "Account number")}</span>
            <input name="bankAccountNo" defaultValue={val("bankAccountNo")} inputMode="numeric" className="field-input" placeholder="VD: 0123456789" />
            {err(e.bankAccountNo)}
          </label>
        </div>
        <label className="block">
          <span className="field-label">{tr("Tên chủ tài khoản", "Account holder")}</span>
          <input name="bankAccountName" defaultValue={val("bankAccountName")} className="field-input uppercase" placeholder="VD: NGUYEN VAN A" />
          {err(e.bankAccountName)}
        </label>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="font-bold">
          <Icon name="id" /> {tr("Thông tin Bên A trên hợp đồng", "Your details as Party A")}
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="field-label">{tr("Số điện thoại", "Phone")}</span>
            <input name="contractPhone" defaultValue={val("contractPhone")} inputMode="tel" className="field-input" />
            {err(e.contractPhone)}
          </label>
          <label className="block">
            <span className="field-label">{tr("Địa chỉ", "Address")}</span>
            <input name="contractAddress" defaultValue={val("contractAddress")} maxLength={200} className="field-input" />
            {err(e.contractAddress)}
          </label>
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="font-bold">
          <Icon name="contract" /> {tr("Điều khoản mặc định", "Default terms")}
        </legend>
        <p className="text-xs text-stone-500">
          {tr("Mỗi hợp đồng mới lấy điều khoản này (sửa riêng từng khách được). Để trống = dùng mẫu của web.", "Every new contract starts with these terms (adjustable per client). Empty = the site template.")}
        </p>
        <textarea name="contractTerms" aria-label={tr("Điều khoản mặc định", "Default terms")} defaultValue={val("contractTerms") || initial.defaultTerms} rows={10} maxLength={CONTRACT_LIMITS.terms} className="field-input resize-y text-sm leading-relaxed" />
        {err(e.contractTerms)}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="btn-primary !px-6 !py-2.5">
          {pending ? tr("Đang lưu…", "Saving…") : tr("Lưu cài đặt", "Save settings")}
        </button>
        {state.message && <span className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</span>}
      </div>
    </form>
  );
}

function PackageEditor({ pkg, onDone }: { pkg?: PackageOption; onDone: () => void }) {
  const [state, action, pending] = useActionState(async (prev: Parameters<typeof savePackage>[0], fd: FormData) => {
    const r = await savePackage(prev, fd);
    if (r.ok) onDone();
    return r;
  }, {});
  const v = (state.values as Record<string, string> | undefined) ?? {};
  const e = state.errors ?? {};
  const tr = useTr();
  return (
    <form action={action} className="space-y-3 rounded-2xl bg-stone-50 p-3 ring-1 ring-stone-200">
      {pkg && <input type="hidden" name="id" value={pkg.id} />}
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <label className="block">
          <span className="field-label">{tr("Tên gói", "Package name")}</span>
          <input name="name" defaultValue={v.name ?? pkg?.name ?? ""} required maxLength={120} className="field-input" placeholder={tr("VD: Pre-wedding Đà Lạt", "E.g. Da Lat pre-wedding")} />
          {err(e.name)}
        </label>
        <label className="block">
          <span className="field-label">{tr("Giá", "Price")}</span>
          <input name="priceVnd" defaultValue={v.priceVnd ?? (pkg ? String(pkg.priceVnd) : "")} className="field-input" placeholder="15tr" />
          {err(e.priceVnd)}
        </label>
      </div>
      <label className="block">
        <span className="field-label">{tr("Quyền lợi (mỗi dòng một ý)", "Inclusions (one per line)")}</span>
        <textarea name="details" defaultValue={v.details ?? pkg?.details ?? ""} rows={3} maxLength={1500} className="field-input resize-y text-sm" placeholder={tr("2 concept, 1 ngày chụp\n50 ảnh chỉnh màu\n1 album 30x30", "2 concepts, 1 shooting day\n50 color-graded photos\n1 album 30x30")} />
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="showPublic" defaultChecked={v.showPublic != null ? v.showPublic === "on" : (pkg?.showPublic ?? true)} className="mt-0.5 accent-rose-500" />
        <span>
          <b>{tr("Hiện trên trang Studio", "Show on my Studio page")}</b>
          <span className="block text-xs text-stone-500">{tr("Khách thấy gói trong bảng giá và bấm “Đặt gói này”. Bỏ chọn để chỉ dùng khi lập hợp đồng.", "Clients see it in your price list and can tap “Book this package”. Untick to use it only for contracts.")}</span>
        </span>
      </label>
      {state.message && !state.ok && <p className="text-xs text-red-600">{state.message}</p>}
      <div className="flex gap-2">
        <button disabled={pending} className="btn-primary !px-5 !py-2 text-sm">
          {pending ? tr("Đang lưu…", "Saving…") : tr("Lưu gói", "Save package")}
        </button>
        <button type="button" onClick={onDone} className="btn-secondary !px-5 !py-2 text-sm">
          {tr("Hủy", "Cancel")}
        </button>
      </div>
    </form>
  );
}

/** Gói dịch vụ soạn sẵn: thêm, sửa, xóa */
export function PackageList({ packages }: { packages: PackageOption[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const tr = useTr();
  return (
    <div className="space-y-3">
      {packages.length === 0 && editing !== "new" && <p className="text-sm text-stone-500">{tr("Chưa có gói nào. Tạo gói để lập hợp đồng chỉ bằng một chạm.", "No packages yet. Create one to draft contracts in one tap.")}</p>}
      <ul className="space-y-2">
        {packages.map((p) =>
          editing === p.id ? (
            <li key={p.id}>
              <PackageEditor pkg={p} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={p.id} className="flex items-start justify-between gap-3 rounded-2xl bg-white p-3 ring-1 ring-stone-200">
              <div className="min-w-0">
                <p className="font-semibold text-stone-900">{p.name}</p>
                <p className="text-sm font-semibold text-rose-600">
                  {formatVnd(p.priceVnd)}
                  {p.showPublic === false && <span className="ml-2 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-500">{tr("Không hiện công khai", "Hidden from public")}</span>}
                </p>
                {p.details && <p className="mt-1 whitespace-pre-line text-xs text-stone-500">{p.details}</p>}
              </div>
              <div className="flex shrink-0 gap-3 text-xs font-semibold">
                <button type="button" onClick={() => setEditing(p.id)} className="text-stone-600 hover:text-stone-900">
                  {tr("Sửa", "Edit")}
                </button>
                <button type="button" disabled={busy} onClick={() => confirm(tr(`Xóa gói “${p.name}”?`, `Delete package “${p.name}”?`)) && start(() => deletePackage(p.id))} className="text-stone-500 hover:text-red-600">
                  {tr("Xóa", "Delete")}
                </button>
              </div>
            </li>
          ),
        )}
      </ul>
      {editing === "new" ? (
        <PackageEditor onDone={() => setEditing(null)} />
      ) : (
        packages.length < CONTRACT_LIMITS.packages && (
          <button type="button" onClick={() => setEditing("new")} className="w-full rounded-2xl border border-dashed border-stone-300 py-3 text-sm font-semibold text-stone-600 hover:border-rose-300 hover:text-rose-600">
            <Icon name="plus" /> {tr("Thêm gói", "Add package")}
          </button>
        )
      )}
    </div>
  );
}
