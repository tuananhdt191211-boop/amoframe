"use client";

import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import { useActionState, type CSSProperties } from "react";
import { display } from "@/app/landing-fonts";
import { requestPasswordReset } from "@/app/actions/password";
import { Field, FormMessage, SubmitButton } from "@/components/ui";
import { AUTH_TEXT } from "@/lib/auth-text";
import { hrefIn, type SiteLang } from "@/lib/site-lang";

/** Bước 1 của quên mật khẩu: nhập email nhận link đặt lại */
export function ForgotPasswordForm({ lang = "vi" }: { lang?: SiteLang }) {
  const t = AUTH_TEXT[lang];
  const [state, action] = useActionState(requestPasswordReset, {});
  return (
    <form action={action} className="ui-stagger space-y-4" style={{ "--d0": "0.25s" } as CSSProperties}>
      <div>
        <h1 className={`${display.className} text-3xl font-normal text-stone-900`}>{t.forgotTitle}</h1>
        <p className="mt-1 text-sm text-stone-500">{t.forgotLead}</p>
      </div>
      <input type="hidden" name="lang" value={lang} />
      <FormMessage message={state.message} ok={state.ok} />
      <Field label="Email" name="email" type="email" defaultValue={state.values?.email} autoComplete="email" required errors={state.errors?.email} />
      <SubmitButton className="w-full">{t.sendLink}</SubmitButton>
      <p className="text-center text-sm">
        <Link href={hrefIn(lang, "/login")} className="font-semibold text-brand">
          <Icon name="arrowLeft" /> {t.backToLogin}
        </Link>
      </p>
    </form>
  );
}
