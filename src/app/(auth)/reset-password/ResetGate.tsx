import { findValidResetToken } from "@/lib/password-reset";
import type { SiteLang } from "@/lib/site-lang";
import { ResetLinkExpired, ResetPasswordForm } from "./ResetPasswordForm";

/** Kiểm tra token trong link trước khi hiện form (đọc searchParams nên nằm trong Suspense) */
export async function ResetGate({ searchParams, lang = "vi" }: { searchParams: Promise<Record<string, string | string[] | undefined>>; lang?: SiteLang }) {
  const token = (await searchParams).token;
  const row = typeof token === "string" ? await findValidResetToken(token) : null;
  return row && typeof token === "string" ? <ResetPasswordForm token={token} lang={lang} /> : <ResetLinkExpired lang={lang} />;
}
