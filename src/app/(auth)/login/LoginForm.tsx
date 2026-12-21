"use client";

import Link from "next/link";
import { useActionState, type CSSProperties, type ReactNode } from "react";
import { display } from "@/app/landing-fonts";
import { login } from "@/app/actions/auth";
import { Field, FormMessage, SubmitButton } from "@/components/ui";
import { useNextParam } from "@/components/useNextParam";
import { AUTH_TEXT } from "@/lib/auth-text";
import { SITE_TEXT, hrefIn, type SiteLang } from "@/lib/site-lang";
import { useOAuthError } from "@/components/useOAuthError";

/** social: nút Google/Facebook (server component trong Suspense, xem SocialLogin) */
export function LoginForm({ social, lang = "vi" }: { social?: ReactNode; lang?: SiteLang }) {
  const t = AUTH_TEXT[lang];
  const ui = SITE_TEXT[lang];
  const [state, action] = useActionState(login, {});
  const next = useNextParam();
  const oauthError = useOAuthError(lang);
  // Giữ ?next= khi chuyển qua lại giữa đăng nhập và đăng ký
  const other = hrefIn(lang, next ? `/signup?next=${encodeURIComponent(next)}` : "/signup");
  return (
    <form action={action} className="ui-stagger space-y-4" style={{ "--d0": "0.25s" } as CSSProperties}>
      <div>
        <h1 className={`${display.className} text-3xl font-semibold text-stone-900`}>{t.loginTitle}</h1>
        <p className="mt-1 text-sm text-stone-500">{t.loginLead}</p>
      </div>
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="lang" value={lang} />
      <FormMessage message={state.message ?? oauthError} />
      {social}
      <Field label="Email" name="email" type="email" defaultValue={state.values?.email} autoComplete="email" required errors={state.errors?.email} />
      <Field
        label={t.password}
        name="password"
        type="password"
        autoComplete="current-password"
        required
        errors={state.errors?.password}
      />
      <p className="-mt-2 text-right text-sm">
        <Link href={hrefIn(lang, "/forgot-password")} className="font-semibold text-stone-500 hover:text-stone-900">
          {t.forgot}
        </Link>
      </p>
      <SubmitButton className="w-full">{ui.login}</SubmitButton>
      <p className="text-center text-sm text-stone-600">
        {t.noAccount}{" "}
        <Link href={other} className="font-semibold text-brand">
          {t.signupFree}
        </Link>
      </p>
      <p className="text-center text-xs text-stone-400">
        {t.agree}{" "}
        <Link href="/terms" className="underline underline-offset-2 hover:text-stone-600">
          {ui.terms}
        </Link>{" "}
        {ui.and}{" "}
        <Link href="/privacy" className="underline underline-offset-2 hover:text-stone-600">
          {ui.privacy}
        </Link>
      </p>
    </form>
  );
}
