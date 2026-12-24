import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site/Brand";
import { getBookTracks } from "@/lib/photobooks";
import { BookEditor } from "@/photobook/BookEditor";
import { DESIGNS, designId, findDesign } from "@/photobook/designs";
import { bookGraph } from "@/photobook/meta";
import { sampleBook } from "@/photobook/sample";

export const generateStaticParams = () => DESIGNS.map((d) => ({ design: designId(d) }));

export async function generateMetadata({ params }: PageProps<"/photobook/make/[design]">): Promise<Metadata> {
  const found = findDesign(decodeURIComponent((await params).design));
  if (!found) return {};
  const title = `Làm photobook: ${found.design.vi}`;
  return { title, robots: { index: false }, openGraph: bookGraph(title, found.design.noteVi) };
}

async function Maker({ params }: Pick<PageProps<"/photobook/make/[design]">, "params">) {
  const id = decodeURIComponent((await params).design);
  if (!findDesign(id)) notFound();
  return <BookEditor key={id} initial={sampleBook(id)} tracks={await getBookTracks()} />;
}

export default function MakePage({ params }: PageProps<"/photobook/make/[design]">) {
  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="photobook" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-5 lg:py-10">
        <Suspense fallback={<div className="mx-auto aspect-[5/7] max-w-[21rem] animate-pulse rounded-2xl bg-stone-200/70 lg:mx-0" />}>
          <Maker params={params} />
        </Suspense>
      </main>
    </div>
  );
}
