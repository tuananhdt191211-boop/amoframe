import type { Metadata } from "next";
import { Suspense } from "react";
import { langAlternates } from "@/lib/site-lang";
import { ResetGate } from "./ResetGate";

export const metadata: Metadata = { title: "Đặt mật khẩu mới", robots: { index: false }, alternates: langAlternates("/reset-password", "vi") };

export default function Page({ searchParams }: PageProps<"/reset-password">) {
  return (
    <Suspense>
      <ResetGate searchParams={searchParams} />
    </Suspense>
  );
}
