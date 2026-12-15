"use client";

import { useState, useTransition } from "react";
import { updateStaffPermissions } from "@/app/actions/admin";
import type { Role } from "@/generated/prisma/enums";
import { ADMIN_PERMISSIONS, type AdminPermission } from "@/lib/permissions";

export function StaffPermissionsForm({
  userId,
  initialRole,
  initialPermissions,
  initialBypass,
  initialQuota,
}: {
  userId: string;
  initialRole: Role;
  initialPermissions: string[];
  initialBypass: boolean;
  initialQuota: number;
}) {
  const [role, setRole] = useState<Role>(initialRole);
  const [perms, setPerms] = useState<string[]>(initialPermissions);
  const [canBypassPayment, setCanBypassPayment] = useState(initialBypass);
  const [quota, setQuota] = useState(String(initialQuota));
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();

  function togglePerm(key: AdminPermission) {
    setSaved(false);
    setPerms((prev) => (prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]));
  }

  function onSave(e: React.FormEvent) {
    e.preventDefault();
    setSaved(false);
    start(async () => {
      await updateStaffPermissions({
        userId,
        role,
        permissions: perms,
        canBypassPayment,
        freeWeddingQuota: Number(quota) || 0,
      });
      setSaved(true);
    });
  }

  return (
    <form onSubmit={onSave} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Phân quyền quản trị &amp; Hạn mức thiệp miễn phí</h2>
        {saved && <span className="text-xs font-semibold text-emerald-700">Đã lưu thay đổi</span>}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block text-sm">
          <span className="font-medium text-stone-700">Vai trò tài khoản</span>
          <select
            value={role}
            onChange={(e) => {
              setSaved(false);
              setRole(e.target.value as Role);
            }}
            className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          >
            <option value="USER">Người dùng thường (USER)</option>
            <option value="STAFF">Nhân viên quản lý (STAFF)</option>
            <option value="ADMIN">Quản trị toàn quyền (ADMIN)</option>
          </select>
        </label>

        <label className="block text-sm">
          <span className="font-medium text-stone-700">Lượt mở thiệp miễn phí</span>
          <input
            type="number"
            value={quota}
            onChange={(e) => {
              setSaved(false);
              setQuota(e.target.value);
            }}
            className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
          <span className="mt-1 block text-xs text-stone-500">0 = bình thường, -1 = không giới hạn</span>
        </label>

        <label className="flex items-center gap-2 pt-6 text-sm font-medium text-stone-700">
          <input
            type="checkbox"
            checked={canBypassPayment}
            onChange={(e) => {
              setSaved(false);
              setCanBypassPayment(e.target.checked);
            }}
            className="h-4 w-4 rounded border-stone-300"
          />
          Tự mở Public không cần thanh toán
        </label>
      </div>

      {role === "STAFF" && (
        <div className="space-y-2 border-t border-stone-100 pt-4">
          <p className="text-xs font-semibold uppercase text-stone-500">Quyền được phép thao tác của nhân viên</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {(Object.entries(ADMIN_PERMISSIONS) as [AdminPermission, string][]).map(([key, label]) => (
              <label key={key} className="flex items-start gap-2 rounded-lg border border-stone-200 p-2.5 text-sm hover:bg-stone-50">
                <input
                  type="checkbox"
                  checked={perms.includes(key)}
                  onChange={() => togglePerm(key)}
                  className="mt-0.5 h-4 w-4 rounded border-stone-300"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
      >
        {pending ? "Đang lưu…" : "Lưu phân quyền"}
      </button>
    </form>
  );
}
