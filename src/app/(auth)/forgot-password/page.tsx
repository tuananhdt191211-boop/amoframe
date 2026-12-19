import type { Metadata } from "next";
import { langAlternates } from "@/lib/site-lang";
import { ForgotPasswordForm } from "./ForgotPasswordForm";

export const metadata: Metadata = { title: "Quên mật khẩu", alternates: langAlternates("/forgot-password", "vi") };

export default function Page() {
  return <ForgotPasswordForm />;
}
