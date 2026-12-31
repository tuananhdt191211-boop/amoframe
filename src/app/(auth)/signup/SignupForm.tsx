"use client";

import Link from "next/link";
import { useActionState, type CSSProperties, type ReactNode } from "react";
import { display } from "@/app/landing-fonts";
import { signup } from "@/app/actions/auth";
import { Field, FormMessage, SubmitButton } from "@/components/ui";
import { useNextParam } from "@/components/useNextParam";
import { AUTH_TEXT } from "@/lib/auth-text";
import { SITE_TEXT, hrefIn, type SiteLang } from "@/lib/site-lang";

/** social: nút Google/Facebook (server component trong Suspense, xem SocialLogin) */
export function SignupForm({ social, lang = "vi" }: { social?: ReactNode; lang?: SiteLang }) {
  const t = AUTH_TEXT[lang];
  const ui = SITE_TEXT[lang];
  const [state, action] = useActionState(signup, {});
  const next = useNextParam();
  // Giữ ?next= khi chuyển qua lại giữa đăng nhập và đăng ký
  const other = hrefIn(lang, next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  return (
    <form action={action} className="ui-stagger space-y-4" style={{ "--d0": "0.25s" } as CSSProperties}>
      <div>
        <h1 className={`${display.className} text-3xl font-normal text-stone-900`}>{t.signupTitle}</h1>
        <p className="mt-1 text-sm text-stone-500">{t.signupLead}</p>
      </div>
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="lang" value={lang} />
      <FormMessage message={state.message} />
      {social}
      <Field label={t.name} name="name" defaultValue={state.values?.name} autoComplete="name" required errors={state.errors?.name} />
      <Field label="Email" name="email" type="email" defaultValue={state.values?.email} autoComplete="email" required errors={state.errors?.email} />
      <Field
        label={t.password}
        name="password"
        type="password"
        autoComplete="new-password"
        hint={t.newPasswordHint}
        minLength={8}
        required
        errors={state.errors?.password}
      />
      <SubmitButton className="w-full">{ui.signup}</SubmitButton>
      <p className="text-center text-sm text-stone-600">
        {t.haveAccount}{" "}
        <Link href={other} className="font-semibold text-brand">
          {ui.login}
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
