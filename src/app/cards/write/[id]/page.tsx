import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { THEMES, cardName, getCardTemplate, templatesOf, themeOf } from "@/cards/catalog";
import { LETTERS, sampleOf } from "@/cards/letters";
import { letterGraph } from "@/cards/meta";
import { LetterEditor } from "@/cards/LetterEditor";
import { SiteHeader } from "@/components/site/Brand";
import { getLetterPrice } from "@/lib/plan-prices";

// Dựng sẵn một mẫu mỗi chủ đề, các mẫu còn lại dựng khi có người mở
export const generateStaticParams = () => THEMES.map((t) => ({ id: templatesOf(t.key)[0].id }));

const find = (id: string) => getCardTemplate(decodeURIComponent(id));

export async function generateMetadata({ params }: PageProps<"/cards/write/[id]">): Promise<Metadata> {
  const t = find((await params).id);
  if (!t) return {};
  const title = `${themeOf(t.theme).vi}: ${cardName(t)}`;
  return { title, robots: { index: false }, openGraph: letterGraph(title, sampleOf(t).title) };
}

async function Writer({ params }: Pick<PageProps<"/cards/write/[id]">, "params">) {
  const t = find((await params).id);
  if (!t) notFound();
  return <LetterEditor key={t.id} templateId={t.id} initial={sampleOf(t)} letters={LETTERS[t.theme]} price={await getLetterPrice()} />;
}

export default function WritePage({ params }: PageProps<"/cards/write/[id]">) {
  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="thu-tay" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-5 lg:py-10">
        <Suspense fallback={<div className="mx-auto aspect-[5/7] max-w-[27rem] animate-pulse rounded-2xl bg-stone-200/70 lg:mx-0" />}>
          <Writer params={params} />
        </Suspense>
      </main>
    </div>
  );
}
