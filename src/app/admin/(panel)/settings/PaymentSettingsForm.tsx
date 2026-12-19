"use client";

import { useActionState, useState, type ReactNode } from "react";
import { updatePaymentSettings } from "@/app/actions/admin";
import type { Settings } from "@/lib/settings";
import { BANKS } from "@/lib/vietqr";
import { CopyButton } from "@/templates/CopyButton";

function randomKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function Field({ error, label, hint, children }: { error?: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

export function PaymentSettingsForm({ initial, webhookUrl }: { initial: Settings; webhookUrl: string }) {
  const [state, action, pending] = useActionState(updatePaymentSettings, {});
  const v = { ...initial, ...state.values };
  const err = (k: keyof Settings) => state.errors?.[k]?.[0];
  // Khóa SePay điều khiển bằng state để nút "Tạo khóa" điền được vào ô
  const [key, setKey] = useState(v.SEPAY_API_KEY);


  return (
    // Dựng lại các ô sau mỗi lần lưu: select chỉ đọc defaultValue lúc dựng lần đầu
    <form key={JSON.stringify(state.values ?? {})} action={action} className="space-y-6">
      <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
        <div>
          <h2 className="font-semibold">Tài khoản nhận tiền</h2>
          <p className="text-sm text-stone-500">
            Khách quét mã QR chuyển vào tài khoản này. Chuyển từ ngân hàng nào, ví MoMo/ZaloPay nào cũng được. Để trống cả ba ô thì tạm dừng nhận thanh toán.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field error={err("PAYMENT_BANK_BIN")} label="Ngân hàng">
            <select name="PAYMENT_BANK_BIN" defaultValue={v.PAYMENT_BANK_BIN} className="field-input">
              <option value="">— Chọn ngân hàng —</option>
              {BANKS.map((b) => (
                <option key={b.bin} value={b.bin}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
          <Field error={err("PAYMENT_ACCOUNT_NO")} label="Số tài khoản">
            <input name="PAYMENT_ACCOUNT_NO" defaultValue={v.PAYMENT_ACCOUNT_NO} inputMode="numeric" maxLength={24} placeholder="VD: 0123456789" className="field-input" />
          </Field>
          <Field error={err("PAYMENT_ACCOUNT_NAME")} label="Tên chủ tài khoản" hint="Gõ có dấu cũng được, hệ thống tự đổi thành chữ in hoa không dấu.">
            <input name="PAYMENT_ACCOUNT_NAME" defaultValue={v.PAYMENT_ACCOUNT_NAME} maxLength={60} placeholder="VD: NGUYEN VAN A" className="field-input" />
          </Field>
          <Field error={err("SUPPORT_ZALO")} label="Số Zalo hỗ trợ khách (không bắt buộc)" hint="Hiện cho khách gói VIP và khi thanh toán gặp sự cố.">
            <input name="SUPPORT_ZALO" defaultValue={v.SUPPORT_ZALO} inputMode="tel" maxLength={15} placeholder="VD: 0912345678" className="field-input" />
          </Field>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
        <div>
          <h2 className="font-semibold">Tự động nâng gói khi tiền về (SePay, không bắt buộc)</h2>
          <p className="text-sm text-stone-500">
            Chưa bật thì bạn đối chiếu sao kê rồi bấm “Đã nhận tiền” ở trang Đơn hàng. Muốn tự động: đăng ký sepay.vn, liên kết tài khoản ngân hàng ở trên, rồi tạo webhook
            với 2 thông tin dưới đây (chứng thực kiểu “API Key”). Chỉ chạy được trên tên miền thật, không chạy với localhost.
          </p>
        </div>
        <div className="space-y-1">
          <span className="field-label">URL webhook (dán vào SePay)</span>
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-lg bg-stone-100 px-3 py-2 text-sm">{webhookUrl}</code>
            <CopyButton text={webhookUrl} label="Chép" className="!mt-0 text-stone-600" />
          </div>
        </div>
        <Field error={err("SEPAY_API_KEY")} label="Khóa API (dán vào SePay)" hint="Để trống là tắt tự động. Đổi khóa thì phải dán lại khóa mới trên SePay.">
          <div className="flex flex-wrap items-center gap-2">
            <input
              name="SEPAY_API_KEY"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              maxLength={128}
              spellCheck={false}
              autoComplete="off"
              placeholder="Bấm “Tạo khóa” để sinh khóa ngẫu nhiên"
              className="field-input min-w-0 flex-1 font-mono text-sm"
            />
            <button type="button" onClick={() => setKey(randomKey())} className="btn-secondary px-4 py-2 text-sm">
              Tạo khóa
            </button>
            {key && <CopyButton text={key} label="Chép" className="!mt-0 text-stone-600" />}
          </div>
        </Field>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <button disabled={pending} className="btn-primary disabled:opacity-50">
          {pending ? "Đang lưu…" : "Lưu cài đặt"}
        </button>
        {state.message && <p className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p>}
      </div>
    </form>
  );
}
