import { Icon } from "@/components/MenuIcon";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { JsonLd } from "@/components/site/JsonLd";
import { S, T, TL } from "@/components/T";
import { CREATE_HREF } from "@/lib/auth-redirect";
import { breadcrumbLd, itemListLd, pageMeta } from "@/lib/seo";
import { CATEGORY_LABEL, TEMPLATES, categoryLabel, categoryOf, type Category } from "@/templates";
import { CardPlayer } from "../../CardPlayer";
import { showOrder } from "../../order";
import { TemplateCard } from "../../TemplateCard";
import { STYLE_PAGES, styleHref } from "../../styles";
import "../../../luxe.css";

const STYLES = Object.keys(CATEGORY_LABEL) as Category[];
const isStyle = (v: string): v is Category => v in STYLE_PAGES;
const inStyle = (c: Category) => TEMPLATES.filter((t) => categoryOf(t) === c);

export function generateStaticParams() {
  return STYLES.map((style) => ({ style }));
}

export async function generateMetadata({ params }: PageProps<"/templates/style/[style]">): Promise<Metadata> {
  const { style } = await params;
  if (!isStyle(style)) return { robots: { index: false } };
  const { title, intro } = STYLE_PAGES[style];
  return pageMeta({ title: `${inStyle(style).length} ${title.vi.toLowerCase()} online`, description: `${intro.vi} Xem thử miễn phí, sửa bao nhiêu lần cũng được.`, path: styleHref(style) });
}

/** Mẫu thiệp theo một phong cách: trang tĩnh, song ngữ theo nút VI / EN (chữ trong ../../styles.ts) */
export default function TemplateStylePage({ params }: PageProps<"/templates/style/[style]">) {
  return (
    <div className="lx-page lx-gallery br-theme flex flex-col">
      <SiteHeader active="mau-thiep" />
      <Suspense fallback={<div className="min-h-screen" />}>
        <Style params={params} />
      </Suspense>
      <SiteFooter />
    </div>
  );
}

async function Style({ params }: Pick<PageProps<"/templates/style/[style]">, "params">) {
  const { style } = await params;
  if (!isStyle(style)) notFound();
  const { title, intro } = STYLE_PAGES[style];
  const list = showOrder(inStyle(style));
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-5 pb-24 pt-8 sm:pt-12">
      <JsonLd
        graph={[
          breadcrumbLd([["Trang chủ", "/"], ["Mẫu thiệp cưới", "/templates"], [title.vi, styleHref(style)]]),
          itemListLd(list.slice(0, 30).map((t) => [`Mẫu thiệp ${t.name}`, `/templates/${t.id}`])),
        ]}
      />
      <nav className="text-sm text-[var(--lx-dim)]">
        <Link href="/templates" className="inline-block py-1.5 hover:text-[var(--lx-ink)]">
          <Icon name="back" /> <T vi={`Tất cả ${TEMPLATES.length} mẫu`} en={`All ${TEMPLATES.length} templates`} />
        </Link>
      </nav>
      <h1 className={`${display.className} mt-3 text-[2.1rem] font-normal leading-[1.15] sm:text-5xl`}>
        <TL t={title} />
      </h1>
      <p className="mt-4 max-w-2xl leading-relaxed text-[var(--lx-dim)] sm:text-lg">
        <TL t={intro} />
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Link href={CREATE_HREF} className="btn-primary">
          <S k="createFree" />
        </Link>
        <p className="text-sm text-[var(--lx-dim)]">
          <T
            vi={`${list.length} mẫu, ${list.filter((t) => !t.premium).length} mẫu miễn phí`}
            en={`${list.length} designs, ${list.filter((t) => !t.premium).length} of them free`}
          />
        </p>
      </div>

      <CardPlayer />
      <ul data-mo="off" className="lx-grid mt-10">
        {list.map((t) => (
          <li key={t.id} className="[contain-intrinsic-size:auto_38rem] [content-visibility:auto]">
            <TemplateCard t={t} />
          </li>
        ))}
      </ul>

      <section className="mt-20 border-t border-[var(--lx-line)] pt-10">
        <h2 className={`${display.className} text-2xl sm:text-3xl`}>
          <T vi="Xem phong cách khác" en="Browse other styles" />
        </h2>
        <StyleLinks except={style} />
      </section>
    </main>
  );
}

function StyleLinks({ except }: { except: Category }) {
  return (
    <ul className="mt-5 flex flex-wrap gap-2">
      {STYLES.filter((c) => c !== except).map((c) => (
        <li key={c}>
          <Link href={styleHref(c)} prefetch={false} className="br-chip">
            <T vi={categoryLabel(c)} en={categoryLabel(c, "en")} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
