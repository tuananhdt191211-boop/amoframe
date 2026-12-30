"use client";

import { useActionState } from "react";
import { updateVerificationSettings } from "@/app/actions/admin";

type Keys = "GOOGLE_SITE_VERIFICATION" | "FACEBOOK_DOMAIN_VERIFICATION";

const FIELDS: [key: Keys, label: string, placeholder: string][] = [
  ["GOOGLE_SITE_VERIFICATION", "Mã Google Search Console", '<meta name="google-site-verification" content="…" />'],
  ["FACEBOOK_DOMAIN_VERIFICATION", "Mã xác minh miền của Meta (không bắt buộc)", '<meta name="facebook-domain-verification" content="…" />'],
];

/** Mã xác minh chủ web, in ở <head> trang chủ (src/lib/site-verification.ts) */
export function VerificationSettingsForm({ initial, site }: { initial: Record<Keys, string>; site: string }) {
  const [state, action, pending] = useActionState(updateVerificationSettings, {});
  const v = { ...initial, ...state.values };
  return (
    <form key={FIELDS.map(([k]) => v[k]).join("|")} action={action} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-stone-500">
        <li>
          Mở{" "}
          <a href="https://search.google.com/search-console" target="_blank" rel="noopener noreferrer" className="font-medium text-stone-800 underline">
            Google Search Console
          </a>
          , thêm trang web kiểu <b>Tiền tố URL</b> với địa chỉ <b className="break-all">{site}</b>.
        </li>
        <li>
          Chọn cách xác minh <b>Thẻ HTML</b>, chép thẻ dán vào ô dưới, bấm Lưu, rồi quay lại Google bấm <b>Xác minh</b>.
        </li>
        <li>
          Vào mục <b>Sơ đồ trang web</b>, nhập <b>sitemap.xml</b> và gửi.
        </li>
      </ol>
      {FIELDS.map(([key, label, placeholder]) => (
        <label key={key} className="block">
          <span className="field-label">{label}</span>
          <input name={key} defaultValue={v[key]} spellCheck={false} autoComplete="off" placeholder={placeholder} className="field-input font-mono text-sm" />
          {state.errors?.[key] && <span className="mt-1 block text-xs text-red-600">{state.errors[key][0]}</span>}
        </label>
      ))}
      <div className="flex flex-wrap items-center gap-4">
        <button disabled={pending} className="btn-primary disabled:opacity-50">
          {pending ? "Đang lưu…" : "Lưu mã xác minh"}
        </button>
        {state.message && <p className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p>}
      </div>
    </form>
  );
}
