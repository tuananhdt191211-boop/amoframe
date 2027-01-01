"use client";

import { Icon } from "@/components/MenuIcon";
import Link from "next/link";
import { useActionState, type CSSProperties } from "react";
import { display } from "@/app/landing-fonts";
import { resetPassword } from "@/app/actions/password";
import { Field, FormMessage, SubmitButton } from "@/components/ui";
import { AUTH_TEXT } from "@/lib/auth-text";
import { hrefIn, type SiteLang } from "@/lib/site-lang";

/** Bước 2 của quên mật khẩu: link trong email mở trang này, đặt mật khẩu mới */
export function ResetPasswordForm({ token, lang = "vi" }: { token: string; lang?: SiteLang }) {
  const t = AUTH_TEXT[lang];
  const [state, action] = useActionState(resetPassword, {});
  return (
    <form action={action} className="ui-stagger space-y-4" style={{ "--d0": "0.25s" } as CSSProperties}>
      <div>
        <h1 className={`${display.className} text-3xl font-normal text-stone-900`}>{t.resetTitle}</h1>
        <p className="mt-1 text-sm text-stone-500">{t.resetLead}</p>
      </div>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="lang" value={lang} />
      <FormMessage message={state.message} />
      {state.message && (
        <p className="text-sm">
          <Link href={hrefIn(lang, "/forgot-password")} className="font-semibold text-brand">
            {t.requestNew} <Icon name="arrowRight" />
          </Link>
        </p>
      )}
      <Field label={t.newPassword} name="password" type="password" autoComplete="new-password" minLength={8} required hint={t.newPasswordHint} errors={state.errors?.password} />
      <Field label={t.confirmPassword} name="password2" type="password" autoComplete="new-password" minLength={8} required errors={state.errors?.password2} />
      <SubmitButton className="w-full">{t.savePassword}</SubmitButton>
    </form>
  );
}

/** Link sai, đã dùng hoặc hết hạn */
export function ResetLinkExpired({ lang = "vi" }: { lang?: SiteLang }) {
  const t = AUTH_TEXT[lang];
  return (
    <div className="space-y-4">
      <h1 className={`${display.className} text-3xl font-normal text-stone-900`}>{t.invalidTitle}</h1>
      <p className="text-sm text-stone-600">{t.invalidLead}</p>
      <Link href={hrefIn(lang, "/forgot-password")} className="btn-primary w-full text-center">
        {t.requestNew}
      </Link>
      <p className="text-center text-sm">
        <Link href={hrefIn(lang, "/login")} className="font-semibold text-brand">
          <Icon name="arrowLeft" /> {t.backToLogin}
        </Link>
      </p>
    </div>
  );
}
