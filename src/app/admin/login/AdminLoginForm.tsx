"use client";

import { useActionState } from "react";
import { adminLogin } from "@/app/actions/auth";
import { Field, FormMessage, SubmitButton } from "@/components/ui";
import { useNextParam } from "@/components/useNextParam";

export function AdminLoginForm() {
  const [state, action] = useActionState(adminLogin, {});
  const next = useNextParam();
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <FormMessage message={state.message} />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        defaultValue={state.values?.email}
        required
        errors={state.errors?.email}
      />
      <Field
        label="Mật khẩu"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        errors={state.errors?.password}
      />
      <SubmitButton className="w-full">Đăng nhập</SubmitButton>
    </form>
  );
}
