import type { Metadata } from "next";
import { Suspense } from "react";
import { RedirectIfSignedIn } from "@/components/RedirectIfSignedIn";
import { SocialLogin } from "@/components/SocialLogin";
import { langAlternates } from "@/lib/site-lang";
import { LoginForm } from "../../../(auth)/login/LoginForm";

export const metadata: Metadata = { title: "Log in", description: "Log in to Amoframe to edit your wedding invitation, see RSVPs and read wishes.", alternates: langAlternates("/login", "en") };

export default function Page({ searchParams }: PageProps<"/en/login">) {
  return (
    <>
      <Suspense>
        <RedirectIfSignedIn area="user" searchParams={searchParams} />
      </Suspense>
      <LoginForm
        lang="en"
        social={
          <Suspense fallback={null}>
            <SocialLogin mode="login" lang="en" />
          </Suspense>
        }
      />
    </>
  );
}
