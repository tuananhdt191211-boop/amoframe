import type { Metadata } from "next";
import { Suspense } from "react";
import { langAlternates } from "@/lib/site-lang";
import { ResetGate } from "../../../(auth)/reset-password/ResetGate";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false }, alternates: langAlternates("/reset-password", "en") };

export default function Page({ searchParams }: PageProps<"/en/reset-password">) {
  return (
    <Suspense>
      <ResetGate searchParams={searchParams} lang="en" />
    </Suspense>
  );
}
