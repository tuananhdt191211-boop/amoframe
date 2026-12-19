import type { Metadata } from "next";
import { langAlternates } from "@/lib/site-lang";
import { ForgotPasswordForm } from "../../../(auth)/forgot-password/ForgotPasswordForm";

export const metadata: Metadata = { title: "Forgot password", alternates: langAlternates("/forgot-password", "en") };

export default function Page() {
  return <ForgotPasswordForm lang="en" />;
}
