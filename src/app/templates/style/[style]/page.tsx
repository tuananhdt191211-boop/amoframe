import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { JsonLd } from "@/components/site/JsonLd";
import { SkeletonCards } from "@/components/site/RouteSkeleton";
import { S, T, TL } from "@/components/T";
import { CREATE_HREF } from "@/lib/auth-redirect";
import { breadcrumbLd, pageMeta } from "@/lib/seo";
import { shareGraph } from "@/lib/share-image";
import { STYLE_PAGES, inStyle, styleHref, stylePage, type StylePage } from "@/lib/template-styles";
import { TEMPLATES, categoryOf } from "@/templates";
import { StyleLinks } from "../../StyleLinks";
import { GRID_CLASS, TemplateCard } from "../../TemplateCard";
import { TiltGrid } from "../../TiltGrid";
import "../../../luxe.css";

/* Trang đích theo phong cách ("thiệp cưới Hàn Quốc", "thiệp cưới online miễn phí"…) cho Google và quảng cáo; nội dung ở src/lib/template-styles.ts */

export const generateStaticParams = () => STYLE_PAGES.map((s) => ({ style: s.key }));

const listOf = (s: StylePage) => TEMPLATES.filter((t) => inStyle(s.key, t, categoryOf));

export async function generateMetadata({ params }: PageProps<"/templates/style/[style]">): Promise<Metadata> {
  const s = stylePage((await params).style);
  if (!s) return { robots: { index: false } };
  const fill = (x: string) => x.replace("{n}", String(listOf(s).length));
  const title = fill(s.title);
  const description = fill(s.description);
  return pageMeta(styleHref(s.key), { title, description, graph: shareGraph("templates", "vi", { title, description }) });
}

export default function StylePageRoute({ params }: PageProps<"/templates/style/[style]">) {
  return (
    <div className="lx-page flex min-h-screen flex-col">
      <SiteHeader active="mau-thiep" />
      <Suspense fallback={<div className="mx-auto w-full max-w-7xl flex-1 px-5 pb-20 pt-10"><SkeletonCards kind="grid" /></div>}>
        <Content params={params} />
      </Suspense>
      <SiteFooter />
    </div>
  );
}

async function Content({ params }: Pick<PageProps<"/templates/style/[style]">, "params">) {
  const s = stylePage((await params).style);
  if (!s) notFound();
  const list = listOf(s);

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-5 pb-24 pt-8">
      <JsonLd data={[breadcrumbLd([["Mẫu thiệp cưới", "/templates"], [s.h1.vi, styleHref(s.key)]])]} />
      <nav className="flex flex-wrap items-center gap-1.5 text-sm text-[var(--lx-dim)]">
        <Link href="/templates" prefetch={false} className="hover:underline">
          <S k="templates" />
        </Link>
        <span aria-hidden>›</span>
        <span>
          <TL t={s.label} />
        </span>
      </nav>

      <header className="mt-8 max-w-3xl">
        <h1 className={`${display.className} text-balance text-[2.3rem] font-normal leading-[1.1] sm:text-5xl lg:text-6xl`}>
          <TL t={s.h1} />
        </h1>
        <p className="mt-5 max-w-2xl text-[16px] leading-relaxed text-[var(--lx-dim)] sm:text-[17px]">
          <TL t={s.lead} />
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link href={CREATE_HREF} className="lx-btn lx-btn-gold">
            <S k="createFree" />
          </Link>
          <Link href="/about#bang-gia" prefetch={false} className="lx-btn lx-btn-ghost">
            <S k="pricing" />
          </Link>
        </div>
        <p className="mt-4 text-sm text-[var(--lx-dim)]">
          <T vi={`${list.length} mẫu · dùng thử 7 ngày · không cần thẻ`} en={`${list.length} templates · 7-day trial · no card needed`} />
        </p>
      </header>

      <section className="mt-14">
        <TiltGrid className={GRID_CLASS}>
          {list.map((t) => (
            <TemplateCard key={t.id} t={t} lang="vi" />
          ))}
        </TiltGrid>
      </section>

      <section className="mt-24 grid gap-10 border-t border-[var(--lx-line)] pt-14 md:grid-cols-3">
        {s.notes.map((n) => (
          <div key={n.t.vi}>
            <h2 className={`${display.className} text-2xl leading-snug`}>
              <TL t={n.t} />
            </h2>
            <p className="mt-3 leading-relaxed text-[var(--lx-dim)]">
              <TL t={n.d} />
            </p>
          </div>
        ))}
      </section>

      <section className="mt-20 border-t border-[var(--lx-line)] pt-10">
        <h2 className={`${display.className} text-2xl sm:text-3xl`}>
          <T vi="Phong cách khác" en="Other styles" />
        </h2>
        <StyleLinks current={s.key} className="mt-6" />
      </section>
    </main>
  );
}
