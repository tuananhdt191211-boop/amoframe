"use client";

import { Icon } from "@/components/MenuIcon";
import { useActionState } from "react";
import { updateJamendoSettings } from "@/app/actions/admin";

/** Client ID Jamendo API: bật tìm & thêm nhạc trực tuyến ở /admin/music và bước Nhạc của form thiệp */
export function JamendoSettingsForm({ initial }: { initial: string }) {
  const [state, action, pending] = useActionState(updateJamendoSettings, {});
  const value = state.values?.JAMENDO_CLIENT_ID ?? initial;
  return (
    <form key={value} action={action} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <div className="space-y-2 text-sm text-stone-500">
        <p>
          Đăng ký miễn phí tại{" "}
          <a href="https://devportal.jamendo.com" target="_blank" rel="noopener noreferrer" className="font-medium text-stone-800 underline">
            devportal.jamendo.com
          </a>{" "}
          để bật kho nhạc trực tuyến: tạo tài khoản <Icon name="arrowRight" /> <b>My Applications</b> <Icon name="arrowRight" /> tạo ứng dụng → chép <b>Client ID</b> vào đây.
        </p>
        <p>
          Gói miễn phí của Jamendo dành cho mục đích phi thương mại; web bán gói thiệp nên đọc điều khoản và liên hệ Jamendo nếu cần giấy phép thương mại.
          Để trống thì các tab tìm nhạc Jamendo tự ẩn.
        </p>
      </div>
      <label className="block">
        <span className="field-label">Jamendo Client ID</span>
        <input
          name="JAMENDO_CLIENT_ID"
          defaultValue={value}
          spellCheck={false}
          autoComplete="off"
          placeholder="vd 1a2b3c4d"
          className="field-input font-mono text-sm"
        />
        {state.errors?.JAMENDO_CLIENT_ID && <span className="mt-1 block text-xs text-red-600">{state.errors.JAMENDO_CLIENT_ID[0]}</span>}
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button disabled={pending} className="btn-primary disabled:opacity-50">
          {pending ? "Đang lưu…" : "Lưu Client ID"}
        </button>
        {state.message && <p className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p>}
      </div>
    </form>
  );
}
