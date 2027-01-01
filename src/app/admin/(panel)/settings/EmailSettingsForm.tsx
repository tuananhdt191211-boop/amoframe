"use client";

import { Icon } from "@/components/MenuIcon";
import { useActionState } from "react";
import { updateEmailSettings } from "@/app/actions/admin";

type Values = { RESEND_API_KEY: string; EMAIL_FROM: string };

/** Gửi email qua Resend: link đặt lại mật khẩu (trống = ẩn tính năng, trang quên mật khẩu báo liên hệ hỗ trợ) */
export function EmailSettingsForm({ initial }: { initial: Values }) {
  const [state, action, pending] = useActionState(updateEmailSettings, {});
  const v = { ...initial, ...(state.values as Partial<Values> | undefined) };
  return (
    <form key={`${v.RESEND_API_KEY}|${v.EMAIL_FROM}`} action={action} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-stone-500">
        <li>
          Tạo tài khoản miễn phí tại{" "}
          <a href="https://resend.com" target="_blank" rel="noopener noreferrer" className="font-medium text-stone-800 underline">
            resend.com
          </a>{" "}
          (3.000 email/tháng).
        </li>
        <li>
          <b>Domains</b> <Icon name="arrowRight" /> thêm tên miền của web, thêm các bản ghi DNS Resend đưa ra (ở Cloudflare / nhà cung cấp tên miền) rồi chờ trạng thái <b>Verified</b>.
        </li>
        <li>
          <b>API Keys</b> <Icon name="arrowRight" /> tạo khóa quyền <b>Sending access</b>, dán vào đây. Địa chỉ gửi phải thuộc tên miền đã xác minh.
        </li>
      </ol>
      <label className="block">
        <span className="field-label">Resend API key</span>
        <input name="RESEND_API_KEY" type="password" defaultValue={v.RESEND_API_KEY} spellCheck={false} autoComplete="off" placeholder="re_…" className="field-input font-mono text-sm" />
        {state.errors?.RESEND_API_KEY && <span className="mt-1 block text-xs text-red-600">{state.errors.RESEND_API_KEY[0]}</span>}
      </label>
      <label className="block">
        <span className="field-label">Địa chỉ gửi</span>
        <input name="EMAIL_FROM" defaultValue={v.EMAIL_FROM} spellCheck={false} autoComplete="off" placeholder="Amoframe <no-reply@amoframe.vn>" className="field-input text-sm" />
        {state.errors?.EMAIL_FROM && <span className="mt-1 block text-xs text-red-600">{state.errors.EMAIL_FROM[0]}</span>}
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button disabled={pending} className="btn-primary disabled:opacity-50">
          {pending ? "Đang lưu…" : "Lưu và gửi thử"}
        </button>
        {state.message && <p className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p>}
      </div>
    </form>
  );
}
