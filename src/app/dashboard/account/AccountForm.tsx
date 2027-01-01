"use client";

import { Icon } from "@/components/MenuIcon";
import { useActionState } from "react";
import { updateAccount } from "@/app/actions/account";
import type { FormState } from "@/lib/validation";
import { useTr } from "@/components/useSiteLang";

export function AccountForm({ name, email }: { name: string; email: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateAccount, {});
  const tr = useTr();
  return (
    <form action={action} className="grid gap-4">
      <label className="grid gap-1.5">
        <span className="text-sm font-semibold text-stone-700">{tr("Họ tên hiển thị", "Display name")}</span>
        <input name="name" defaultValue={state.values?.name ?? name} maxLength={80} required className="field-input" />
        {state.errors?.name && <span className="text-sm text-rose-600">{state.errors.name[0]}</span>}
      </label>
      <label className="grid gap-1.5">
        <span className="text-sm font-semibold text-stone-700">{tr("Email đăng nhập", "Login email")}</span>
        <input value={email.endsWith("@oauth.invalid") ? tr("(đăng nhập bằng Google / Facebook)", "(signed in with Google / Facebook)") : email} readOnly disabled className="field-input bg-stone-50 text-stone-500" />
      </label>
      <div className="flex items-center gap-3">
        <button disabled={pending} className="btn-primary px-5 py-2 text-sm">
          {pending ? tr("Đang lưu…", "Saving…") : tr("Lưu thay đổi", "Save changes")}
        </button>
        {state.ok && !pending && <span className="text-sm font-medium text-emerald-600"><Icon name="check" /> {state.message}</span>}
      </div>
    </form>
  );
}
