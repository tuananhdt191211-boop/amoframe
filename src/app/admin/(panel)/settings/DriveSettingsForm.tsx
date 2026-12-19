"use client";

import { useActionState } from "react";
import { updateDriveSettings } from "@/app/actions/admin";

/** Nhập ảnh Studio từ Google Drive: API key (dán link thư mục) + số dự án (nút Chọn từ Google Drive, dùng chung OAuth đăng nhập Google) */
export function DriveSettingsForm({
  initial,
  site,
  hasLogin,
}: {
  initial: { GOOGLE_DRIVE_API_KEY: string; GOOGLE_PROJECT_NUMBER: string };
  site: string;
  hasLogin: boolean;
}) {
  const [state, action, pending] = useActionState(updateDriveSettings, {});
  const v = { ...initial, ...state.values };
  return (
    <form key={`${v.GOOGLE_DRIVE_API_KEY}|${v.GOOGLE_PROJECT_NUMBER}`} action={action} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-stone-500">
        <li>
          Vào{" "}
          <a href="https://console.cloud.google.com/apis/library" target="_blank" rel="noopener noreferrer" className="font-medium text-stone-800 underline">
            Google Cloud Console
          </a>
          , chọn <b>cùng dự án</b> với Đăng nhập bằng Google, bật <b>Google Drive API</b> và <b>Google Picker API</b>.
        </li>
        <li>
          <b>Credentials → Create credentials → API key</b>. Giới hạn khóa: <i>Websites</i> = <code>{`${site}/*`}</code>, <i>API restrictions</i> = hai API ở trên.
          Dán vào ô dưới. Chỉ cần khóa này là thợ đã <b>dán link thư mục Drive</b> được.
        </li>
        <li>
          Muốn có nút <b>Chọn từ Google Drive</b> (không cần để thư mục công khai): chép <b>Project number</b> (trang chủ dự án) vào ô thứ hai; ở{" "}
          <b>Google Auth Platform → Data access</b> thêm quyền <code>…/auth/drive.file</code>; ở OAuth client đang dùng để đăng nhập, thêm{" "}
          <code>{site}</code> vào <b>Authorized JavaScript origins</b>.
          {!hasLogin && <span className="font-semibold text-amber-700"> Cần nhập Google Client ID ở mục Đăng nhập bằng Google trước.</span>}
        </li>
      </ol>
      <p className="text-xs text-stone-500">
        Quyền <code>drive.file</code> chỉ cho web đọc đúng các ảnh thợ tick, không xem được phần còn lại của Drive. Để trống cả hai ô = tắt nhập từ Google Drive.
      </p>
      <label className="block">
        <span className="field-label">Google API key (Drive + Picker)</span>
        <input name="GOOGLE_DRIVE_API_KEY" defaultValue={v.GOOGLE_DRIVE_API_KEY} spellCheck={false} autoComplete="off" placeholder="AIza…" className="field-input font-mono text-sm" />
        {state.errors?.GOOGLE_DRIVE_API_KEY && <span className="mt-1 block text-xs text-red-600">{state.errors.GOOGLE_DRIVE_API_KEY[0]}</span>}
      </label>
      <label className="block">
        <span className="field-label">Project number (cho nút Chọn từ Google Drive, không bắt buộc)</span>
        <input name="GOOGLE_PROJECT_NUMBER" defaultValue={v.GOOGLE_PROJECT_NUMBER} spellCheck={false} autoComplete="off" inputMode="numeric" placeholder="vd 123456789012" className="field-input font-mono text-sm" />
        {state.errors?.GOOGLE_PROJECT_NUMBER && <span className="mt-1 block text-xs text-red-600">{state.errors.GOOGLE_PROJECT_NUMBER[0]}</span>}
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
