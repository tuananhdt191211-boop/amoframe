import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { THEME_GROUPS, THEME_KEYS, artsOf, isThemeKey, templatesOf, themeOf } from "@/cards/catalog";
import { LETTERS, letterText } from "@/cards/letters";
import { letterGraph } from "@/cards/meta";
import { PageIntro, SiteFooter, SiteHeader } from "@/components/site/Brand";
import { SkeletonCards } from "@/components/site/RouteSkeleton";
import { T } from "@/components/T";
import { ThemeGallery } from "./ThemeGallery";

export const generateStaticParams = () => THEME_KEYS.map((theme) => ({ theme }));

export async function generateMetadata({ params }: PageProps<"/cards/[theme]">): Promise<Metadata> {
  const { theme } = await params;
  if (!isThemeKey(theme)) return {};
  const t = themeOf(theme);
  const description = `${templatesOf(theme).length} mẫu ${t.vi[0].toLowerCase()}${t.vi.slice(1)} kiểu thư viết tay, ${artsOf(t).length} chủ đề riêng, có sẵn lời hay để sửa. ${t.noteVi}. Có nhạc và intro 3D, gửi bằng một link.`;
  return { title: `${t.vi} online`, description, alternates: { canonical: `/cards/${theme}` }, openGraph: letterGraph(t.vi, description) };
}

export default function ThemePage({ params }: PageProps<"/cards/[theme]">) {
  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="thu-tay" />
      <Suspense fallback={<div className="mx-auto w-full max-w-6xl flex-1 px-3 pb-20 pt-10 sm:px-5"><SkeletonCards kind="grid" /></div>}>
        <Gallery params={params} />
      </Suspense>
      <SiteFooter />
    </div>
  );
}

async function Gallery({ params }: Pick<PageProps<"/cards/[theme]">, "params">) {
  const { theme } = await params;
  if (!isThemeKey(theme)) notFound();
  const t = themeOf(theme);
  return (
    <>
      <section className="app-hero mx-auto w-full max-w-6xl px-5 pb-6 pt-10">
        <PageIntro eyebrow={<Link href="/cards"><T vi="Thiệp thư tay" en="Handwritten letters" /></Link>} title={<T vi={t.vi} en={t.en} />}>
          <T vi={t.noteVi} en={t.noteEn} />
        </PageIntro>
        <nav className="-mx-5 mt-7 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:flex-wrap lg:overflow-visible">
          {THEME_GROUPS.flatMap((g) => g.keys).map(themeOf).map((x) => (
            <Link
              key={x.key}
              href={`/cards/${x.key}`}
              aria-current={x.key === theme ? "page" : undefined}
              className={`shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold ring-1 transition ${x.key === theme ? "order-first bg-stone-900 text-white ring-stone-900 lg:order-none" : "bg-white text-stone-700 ring-stone-200 hover:ring-rose-300"}`}
            >
              <T vi={x.vi} en={x.en} />
            </Link>
          ))}
        </nav>
      </section>
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 pb-20 sm:px-5">
        <ThemeGallery theme={theme} letters={LETTERS[theme].map(letterText)} />
      </main>
    </>
  );
}
