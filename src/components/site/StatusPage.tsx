import Link from "next/link";
import type { ReactNode } from "react";
import { display } from "@/app/landing-fonts";
import { T } from "@/components/T";
import { SITE_NAME } from "@/lib/site";

/*
 * Trang trạng thái (404, lỗi) theo giao diện sáng của site. Dùng được ở cả server (not-found.tsx) lẫn client (error.tsx):
 * không import gì chỉ chạy trên server, nên không dùng Logo của Brand.tsx (kéo theo HeaderAccount).
 */
export function StatusPage({
  code,
  title,
  text,
  children,
}: {
  code: ReactNode;
  title: { vi: ReactNode; en: ReactNode };
  text: { vi: ReactNode; en: ReactNode };
  children: ReactNode;
}) {
  return (
    <main className="br-theme relative flex min-h-[100svh] flex-1 flex-col items-center justify-center overflow-hidden bg-[#faf7f3] px-6 py-16 text-center text-stone-900">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-0 bg-[radial-gradient(55%_40%_at_50%_30%,rgb(251_207_232/0.55),transparent_70%),radial-gradient(40%_35%_at_80%_80%,rgb(254_215_170/0.45),transparent_70%)]" />
      <div className="relative w-full max-w-md">
        <Link href="/" prefetch={false} className={`${display.className} text-sm uppercase tracking-[0.45em] text-rose-900/80 transition hover:text-rose-700`}>
          {SITE_NAME}
        </Link>
        <p className={`${display.className} br-grad-text mt-10 text-[5.5rem] italic leading-none sm:text-[7rem]`}>{code}</p>
        <h1 className={`${display.className} mt-6 text-3xl leading-tight sm:text-4xl`}>
          <T vi={title.vi} en={title.en} />
        </h1>
        <p className="mx-auto mt-4 max-w-sm leading-relaxed text-stone-600">
          <T vi={text.vi} en={text.en} />
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">{children}</div>
      </div>
    </main>
  );
}
