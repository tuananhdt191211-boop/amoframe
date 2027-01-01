"use client";

import { Icon } from "@/components/MenuIcon";
import { useActionState } from "react";
import { updateDomainSettings } from "@/app/actions/admin";

/** Bật tên miền riêng cho Studio: máy chủ để khách trỏ CNAME + IP cho tên miền gốc */
export function DomainSettingsForm({ initial }: { initial: { CUSTOM_DOMAIN_TARGET: string; CUSTOM_DOMAIN_IP: string } }) {
  const [state, action, pending] = useActionState(updateDomainSettings, {});
  const v = { ...initial, ...state.values };
  return (
    <form key={`${v.CUSTOM_DOMAIN_TARGET}|${v.CUSTOM_DOMAIN_IP}`} action={action} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <div className="space-y-2 text-sm text-stone-500">
        <p>
          Tạo một bản ghi DNS riêng trỏ về máy chủ, vd <b>khach.tenweb.vn</b> <Icon name="arrowRight" /> IP máy chủ, để ở chế độ <b>DNS only</b> (đám mây xám trên
          Cloudflare), rồi nhập tên đó vào đây. Studio sẽ trỏ CNAME tên miền của họ về tên này; Caddy tự xin chứng chỉ HTTPS cho từng tên
          miền đã xác minh (xem DEPLOY.md, mục &quot;Tên miền riêng cho Studio&quot;).
        </p>
        <p>Chạy trên Vercel thì không dùng được cách này: phải thêm từng tên miền bằng tay trong Vercel. Để trống = tắt tính năng.</p>
      </div>
      <label className="block">
        <span className="field-label">Máy chủ nhận CNAME</span>
        <input name="CUSTOM_DOMAIN_TARGET" defaultValue={v.CUSTOM_DOMAIN_TARGET} spellCheck={false} autoComplete="off" placeholder="khach.tenweb.vn" className="field-input font-mono text-sm" />
        {state.errors?.CUSTOM_DOMAIN_TARGET && <span className="mt-1 block text-xs text-red-600">{state.errors.CUSTOM_DOMAIN_TARGET[0]}</span>}
      </label>
      <label className="block">
        <span className="field-label">IPv4 cho tên miền gốc (bản ghi A, không bắt buộc)</span>
        <input name="CUSTOM_DOMAIN_IP" defaultValue={v.CUSTOM_DOMAIN_IP} spellCheck={false} autoComplete="off" placeholder="vd 140.238.1.2" className="field-input font-mono text-sm" />
        {state.errors?.CUSTOM_DOMAIN_IP && <span className="mt-1 block text-xs text-red-600">{state.errors.CUSTOM_DOMAIN_IP[0]}</span>}
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button disabled={pending} className="btn-primary disabled:opacity-50">
          {pending ? "Đang lưu…" : "Lưu"}
        </button>
        {state.message && <p className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p>}
      </div>
    </form>
  );
}
