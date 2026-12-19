"use client";

import { useActionState, useState } from "react";
import { addStaffByEmail } from "@/app/actions/admin";
import { ADMIN_PERMISSIONS, PERMISSION_GROUPS, PERMISSION_PRESETS, type AdminPermission } from "@/lib/permissions";
import type { FormState } from "@/lib/validation";

/** Thêm nhân viên: email tài khoản có sẵn + quyền ban đầu (chọn gói có sẵn hoặc từng ô). Chỉ hiện quyền người thêm được trao. */
export function AddStaffForm({ grantable }: { grantable: AdminPermission[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addStaffByEmail, {});
  const can = new Set<string>(grantable);
  const [perms, setPerms] = useState<string[]>([]);

  return (
    <form action={action} className="space-y-4">
      <label className="block max-w-md text-sm">
        <span className="font-medium text-stone-700">Email tài khoản</span>
        <input name="email" type="email" required defaultValue={state.values?.email ?? ""} placeholder="nhanvien@gmail.com" className="field-input mt-1 bg-white" />
        <span className="mt-1 block text-xs text-stone-500">Người đó cần tự đăng ký tài khoản trên trang trước.</span>
        {state.errors?.email && <span className="mt-1 block text-xs text-rose-600">{state.errors.email[0]}</span>}
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase text-stone-500">Chọn nhanh</span>
        {PERMISSION_PRESETS.filter((p) => p.perms.every((x) => can.has(x))).map((p) => (
          <button
            key={p.id}
            type="button"
            title={p.hint}
            onClick={() => setPerms([...p.perms])}
            className="whitespace-nowrap rounded-full border border-stone-300 px-3 py-1 text-xs font-semibold text-stone-700 hover:border-stone-500"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {PERMISSION_GROUPS.map((g) => (
          <fieldset key={g.label}>
            <legend className="mb-1 text-xs font-semibold uppercase text-stone-500">{g.label}</legend>
            <div className="space-y-1">
              {g.perms.map((key) => (
                <label key={key} className={`flex items-start gap-2 text-sm ${can.has(key) ? "" : "opacity-50"}`}>
                  <input
                    type="checkbox"
                    name="permissions"
                    value={key}
                    disabled={!can.has(key)}
                    checked={perms.includes(key)}
                    onChange={() => setPerms((prev) => (prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]))}
                    className="mt-0.5 h-4 w-4 rounded border-stone-300"
                  />
                  {ADMIN_PERMISSIONS[key]}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      {state.message && <p className={`rounded-lg px-3 py-2 text-sm ${state.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>{state.message}</p>}
      <button disabled={pending} className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50">
        {pending ? "Đang thêm…" : "Thêm nhân viên"}
      </button>
    </form>
  );
}
