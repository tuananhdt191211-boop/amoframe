import { Icon } from "@/components/MenuIcon";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { THEME_GROUPS, THEME_KEYS, artsOf, isThemeKey, templatesOf, themeOf } from "@/cards/catalog";
import { LETTERS, letterText } from "@/cards/letters";
import { letterGraph } from "@/cards/meta";
import { SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { SkeletonCards } from "@/components/site/RouteSkeleton";
import { T } from "@/components/T";
import { Stage } from "../Stage";
import { coversOf } from "../covers";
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
      <Stage back={<Link href="/cards"><Icon name="arrowLeft" /> <T vi="Mọi dịp" en="All occasions" /></Link>} title={<T vi={t.vi} en={t.en} />} cards={[1, 0, 2].map((i) => coversOf(theme)[i])}>
        <p><T vi={t.noteVi} en={t.noteEn} /></p>
      </Stage>
      <main className="mx-auto w-full max-w-7xl flex-1 px-3 pb-20 pt-8 sm:px-5">
        <ThemeGallery theme={theme} letters={LETTERS[theme].map(letterText)} />
        <nav className="mt-20 border-t border-stone-200 px-1 pt-10" aria-labelledby="dip-khac">
          <h2 id="dip-khac" className={`${display.className} text-3xl text-stone-900 sm:text-4xl`}><T vi="Dịp khác" en="Other occasions" /></h2>
          <ul className="mt-5 flex flex-wrap gap-2">
            {THEME_GROUPS.flatMap((g) => g.keys).filter((k) => k !== theme).map(themeOf).map((x) => (
              <li key={x.key}>
                <Link href={`/cards/${x.key}`} className="br-chip block whitespace-nowrap rounded-lg bg-white px-4 py-2 text-sm font-semibold text-stone-700 ring-1 ring-stone-200 transition hover:text-rose-700 hover:ring-rose-300"><T vi={x.vi} en={x.en} /></Link>
              </li>
            ))}
          </ul>
        </nav>
      </main>
    </>
  );
}
