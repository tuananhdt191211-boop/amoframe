"use client";

import { useActionState, type ReactNode } from "react";
import { updateLoginSettings } from "@/app/actions/admin";
import type { Settings } from "@/lib/settings";
import { CopyButton } from "@/templates/CopyButton";

type Keys = "GOOGLE_CLIENT_ID" | "GOOGLE_CLIENT_SECRET" | "FACEBOOK_APP_ID" | "FACEBOOK_APP_SECRET" | "SUPPORT_EMAIL" | "BUSINESS_NAME" | "BUSINESS_ADDRESS" | "BUSINESS_TAX_ID";

function Field({ error, label, hint, children }: { error?: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

function Copyable({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <span className="field-label">{label}</span>
      <div className="flex flex-wrap items-center gap-2">
        <code className="break-all rounded-lg bg-stone-100 px-3 py-2 text-sm">{value}</code>
        <CopyButton text={value} label="Chép" className="!mt-0 text-stone-600" />
      </div>
    </div>
  );
}

/** Khóa đăng nhập bằng Google / Facebook (để trống = tắt, nút tương ứng không hiện ở trang đăng nhập) */
export function LoginSettingsForm({ initial, site }: { initial: Pick<Settings, Keys>; site: string }) {
  const [state, action, pending] = useActionState(updateLoginSettings, {});
  const v = { ...initial, ...state.values } as Record<Keys, string>;
  const err = (k: Keys) => state.errors?.[k]?.[0];
  const input = (name: Keys, placeholder: string, secret = false) => (
    <input
      name={name}
      defaultValue={v[name]}
      type={secret ? "password" : "text"}
      spellCheck={false}
      autoComplete="off"
      placeholder={placeholder}
      className="field-input font-mono text-sm"
    />
  );

  return (
    <form key={JSON.stringify(state.values ?? {})} action={action} className="space-y-6">
      <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
        <div>
          <h2 className="font-semibold">Đăng nhập bằng Google</h2>
          <p className="text-sm text-stone-500">
            Vào console.cloud.google.com → APIs &amp; Services → Credentials → Create credentials → OAuth client ID (loại “Web application”). Dán
            địa chỉ dưới đây vào “Authorized redirect URIs”, rồi chép Client ID và Client secret về đây. Ở “OAuth consent screen” nhớ bấm Publish
            để ai cũng đăng nhập được.
          </p>
        </div>
        <Copyable label="Authorized redirect URI" value={`${site}/api/auth/google/callback`} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field error={err("GOOGLE_CLIENT_ID")} label="Client ID">
            {input("GOOGLE_CLIENT_ID", "…apps.googleusercontent.com")}
          </Field>
          <Field error={err("GOOGLE_CLIENT_SECRET")} label="Client secret">
            {input("GOOGLE_CLIENT_SECRET", "GOCSPX-…", true)}
          </Field>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
        <div>
          <h2 className="font-semibold">Đăng nhập bằng Facebook</h2>
          <p className="text-sm text-stone-500">
            Vào developers.facebook.com → My Apps → Create app (chọn “Authenticate and request data from users with Facebook Login”). Trong
            Facebook Login → Settings, dán địa chỉ dưới đây vào “Valid OAuth Redirect URIs”. Lấy App ID và App secret ở App settings → Basic;
            cũng ở đó dán hai link chính sách bên dưới, rồi chuyển app sang chế độ Live.
          </p>
        </div>
        <Copyable label="Valid OAuth Redirect URI" value={`${site}/api/auth/facebook/callback`} />
        <Copyable label="Privacy Policy URL" value={`${site}/privacy`} />
        <Copyable label="User data deletion (Data deletion instructions URL)" value={`${site}/privacy#xoa-du-lieu`} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field error={err("FACEBOOK_APP_ID")} label="App ID">
            {input("FACEBOOK_APP_ID", "VD: 1234567890123456")}
          </Field>
          <Field error={err("FACEBOOK_APP_SECRET")} label="App secret">
            {input("FACEBOOK_APP_SECRET", "32 ký tự", true)}
          </Field>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
        <div>
          <h2 className="font-semibold">Liên hệ về dữ liệu cá nhân</h2>
          <p className="text-sm text-stone-500">
            Hiện trên trang Chính sách quyền riêng tư để khách gửi yêu cầu xem, sửa hoặc xóa dữ liệu (kèm số Zalo hỗ trợ ở phần Thanh toán nếu có).
          </p>
        </div>
        <Field error={err("SUPPORT_EMAIL")} label="Email liên hệ">
          <input name="SUPPORT_EMAIL" type="email" defaultValue={v.SUPPORT_EMAIL} placeholder="VD: hotro@tenmien.vn" className="field-input" />
        </Field>
      </section>

      <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
        <div>
          <h2 className="font-semibold">Thông tin người bán</h2>
          <p className="text-sm text-stone-500">
            Hiện ở trang Điều khoản sử dụng và Chính sách hoàn tiền (người mua cần biết ai bán, ở đâu). Ô nào để trống thì không hiện dòng đó.
          </p>
        </div>
        <Field error={err("BUSINESS_NAME")} label="Tên người bán / hộ kinh doanh / công ty">
          <input name="BUSINESS_NAME" defaultValue={v.BUSINESS_NAME} maxLength={120} placeholder="VD: Hộ kinh doanh Amoframe" className="field-input" />
        </Field>
        <Field error={err("BUSINESS_ADDRESS")} label="Địa chỉ">
          <input name="BUSINESS_ADDRESS" defaultValue={v.BUSINESS_ADDRESS} maxLength={200} placeholder="Số nhà, đường, phường/xã, tỉnh/thành phố" className="field-input" />
        </Field>
        <Field error={err("BUSINESS_TAX_ID")} label="Mã số thuế (hoặc số CCCD nếu là cá nhân)">
          <input name="BUSINESS_TAX_ID" defaultValue={v.BUSINESS_TAX_ID} inputMode="numeric" placeholder="VD: 0312345678" className="field-input" />
        </Field>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <button disabled={pending} className="btn-primary disabled:opacity-50">
          {pending ? "Đang lưu…" : "Lưu cài đặt đăng nhập"}
        </button>
        {state.message && <p className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p>}
      </div>
    </form>
  );
}
