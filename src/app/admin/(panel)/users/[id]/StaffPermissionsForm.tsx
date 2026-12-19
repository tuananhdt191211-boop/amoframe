"use client";

import { useState, useTransition } from "react";
import { updateStaffPermissions } from "@/app/actions/admin";
import type { Role } from "@/generated/prisma/enums";
import { ADMIN_PERMISSIONS, PERMISSION_GROUPS, PERMISSION_PRESETS, type AdminPermission } from "@/lib/permissions";

/**
 * Vai trò, quyền nhân viên và hạn mức thiệp miễn phí của một tài khoản.
 * `grantable` = các quyền người đang sửa được trao (Admin: tất cả). Server kiểm tra lại đúng các luật này.
 */
export function StaffPermissionsForm({
  userId,
  initialRole,
  initialPermissions,
  initialBypass,
  initialQuota,
  actorIsAdmin,
  grantable,
}: {
  userId: string;
  initialRole: Role;
  initialPermissions: string[];
  initialBypass: boolean;
  initialQuota: number;
  actorIsAdmin: boolean;
  grantable: AdminPermission[];
}) {
  const [role, setRole] = useState<Role>(initialRole);
  const [perms, setPerms] = useState<string[]>(initialPermissions);
  const [canBypassPayment, setCanBypassPayment] = useState(initialBypass);
  const [quota, setQuota] = useState(String(initialQuota));
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const can = new Set<string>(grantable);

  function touch() {
    setSaved(false);
    setError("");
  }

  function togglePerm(key: AdminPermission) {
    touch();
    setPerms((prev) => (prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]));
  }

  function onSave(e: React.FormEvent) {
    e.preventDefault();
    touch();
    start(async () => {
      const r = await updateStaffPermissions({ userId, role, permissions: perms, canBypassPayment, freeWeddingQuota: Number(quota) || 0 });
      if (r.ok) setSaved(true);
      else setError(r.message ?? "Không lưu được");
    });
  }

  return (
    <form onSubmit={onSave} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Vai trò, quyền &amp; hạn mức thiệp miễn phí</h2>
        {saved && <span className="text-xs font-semibold text-emerald-700">Đã lưu thay đổi</span>}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block text-sm">
          <span className="font-medium text-stone-700">Vai trò tài khoản</span>
          <select
            value={role}
            onChange={(e) => {
              touch();
              setRole(e.target.value as Role);
            }}
            className="field-input mt-1 bg-white"
          >
            <option value="USER">Người dùng thường</option>
            <option value="STAFF">Nhân viên (theo quyền bên dưới)</option>
            {(actorIsAdmin || initialRole === "ADMIN") && <option value="ADMIN">Admin (toàn quyền)</option>}
          </select>
        </label>

        <label className="block text-sm">
          <span className="font-medium text-stone-700">Lượt mở thiệp miễn phí</span>
          <input
            type="number"
            min={-1}
            value={quota}
            onChange={(e) => {
              touch();
              setQuota(e.target.value);
            }}
            className="field-input mt-1 bg-white"
          />
          <span className="mt-1 block text-xs text-stone-500">0 = bình thường, -1 = không giới hạn</span>
        </label>

        <label className="flex items-center gap-2 text-sm font-medium text-stone-700 sm:pt-6">
          <input
            type="checkbox"
            checked={canBypassPayment}
            onChange={(e) => {
              touch();
              setCanBypassPayment(e.target.checked);
            }}
            className="h-4 w-4 rounded border-stone-300"
          />
          Tự mở công khai không cần thanh toán
        </label>
      </div>

      {role === "STAFF" && (
        <div className="space-y-4 border-t border-stone-100 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase text-stone-500">Chọn nhanh</span>
            {PERMISSION_PRESETS.filter((p) => p.perms.every((x) => can.has(x))).map((p) => (
              <button
                key={p.id}
                type="button"
                title={p.hint}
                onClick={() => {
                  touch();
                  setPerms([...p.perms]);
                }}
                className="whitespace-nowrap rounded-full border border-stone-300 px-3 py-1 text-xs font-semibold text-stone-700 hover:border-stone-500"
              >
                {p.label}
              </button>
            ))}
          </div>
          {PERMISSION_GROUPS.map((g) => (
            <fieldset key={g.label}>
              <legend className="mb-2 text-xs font-semibold uppercase text-stone-500">{g.label}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {g.perms.map((key) => (
                  <label
                    key={key}
                    className={`flex items-start gap-2 rounded-lg border border-stone-200 p-2.5 text-sm ${can.has(key) ? "hover:bg-stone-50" : "opacity-50"}`}
                  >
                    <input
                      type="checkbox"
                      checked={perms.includes(key)}
                      disabled={!can.has(key)}
                      onChange={() => togglePerm(key)}
                      className="mt-0.5 h-4 w-4 rounded border-stone-300"
                    />
                    <span>{ADMIN_PERMISSIONS[key]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      )}

      {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      <button type="submit" disabled={pending} className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50">
        {pending ? "Đang lưu…" : "Lưu phân quyền"}
      </button>
    </form>
  );
}
