import type { Metadata } from "next";
import { Suspense } from "react";
import { RedirectIfSignedIn } from "@/components/RedirectIfSignedIn";
import { SocialLogin } from "@/components/SocialLogin";
import { langAlternates } from "@/lib/site-lang";
import { SignupForm } from "../../../(auth)/signup/SignupForm";

export const metadata: Metadata = { title: "Sign up", alternates: langAlternates("/signup", "en") };

export default function Page({ searchParams }: PageProps<"/en/signup">) {
  return (
    <>
      <Suspense>
        <RedirectIfSignedIn area="user" searchParams={searchParams} />
      </Suspense>
      <SignupForm
        lang="en"
        social={
          <Suspense fallback={null}>
            <SocialLogin mode="signup" lang="en" />
          </Suspense>
        }
      />
    </>
  );
}
