import type { Metadata } from "next";
import Link from "next/link";
import { CARD_TEMPLATES, THEMES, THEME_GROUPS, artsOf, getCardTemplate, templatesOf, themeOf } from "@/cards/catalog";
import { LetterCard } from "@/cards/LetterCard";
import { sampleOf } from "@/cards/letters";
import { letterGraph } from "@/cards/meta";
import { PageIntro, SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { T } from "@/components/T";
import { getLetterPrice } from "@/lib/plan-prices";
import { moneyIn } from "@/lib/site-lang";

const description = `${CARD_TEMPLATES.length.toLocaleString("vi-VN")} mẫu thiệp thư tay cho mọi dịp trong năm: Tết, 8/3, Valentine, Giáng Sinh, Trung thu, 20/10, 20/11, sinh nhật, tỏ tình, kỷ yếu. Chọn mẫu, viết lời của bạn, có nhạc và intro 3D, gửi bằng một link.`;
export const metadata: Metadata = {
  title: "Thiệp thư tay online: 8/3, 20/10, Valentine, Noel, Tết, sinh nhật",
  description,
  alternates: { canonical: "/cards" },
  openGraph: letterGraph("Thiệp thư tay online", description),
};

/** Ba lá thư ở đầu trang */
const HERO = ["chuc-tet.canh-dao.cuon", "mung-8-3.non-la.vom", "giang-sinh.canh-thong.khung"].map((id) => getCardTemplate(id)!);

/** "Thiệp mừng 8/3" → "Mừng 8/3": cả trang đã nói về thiệp */
const shortName = (vi: string) => vi.replace(/^(Thiệp|Thư) (.)/, (_, _w, c: string) => c.toUpperCase());

export default async function CardsPage() {
  const price = await getLetterPrice();
  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="thu-tay" />
      <main className="flex-1">
        <section className="app-hero mx-auto grid w-full max-w-6xl items-center gap-10 px-5 pb-14 pt-12 lg:grid-cols-[1.05fr_1fr]">
          <PageIntro title={<T vi="Thiệp thư tay" en="Handwritten letters" />}>
            <p>
              <T
                vi={`${CARD_TEMPLATES.length.toLocaleString("vi-VN")} mẫu cho ${THEMES.length} dịp, mỗi dịp có nhiều chủ đề riêng. Chọn giấy, sửa lời thư có sẵn hoặc tự viết, rồi gửi link qua Zalo, Messenger. Mỗi mẫu có intro 3D và nhạc riêng cho người nhận mở.`}
                en={`${CARD_TEMPLATES.length.toLocaleString("en-US")} designs for ${THEMES.length} occasions, each with its own set of themes. Pick the paper, edit a ready-made letter or write your own, then share the link. Each design opens with its own 3D intro and music.`}
              />
            </p>
            {price > 0 && (
              <p className="mt-3 text-base font-semibold text-stone-800">
                <T vi={`Viết và xem thử miễn phí, ${moneyIn("vi", price)} một lá khi lấy link gửi.`} en={`Free to write and preview, ${moneyIn("en", price)} per letter when you get the link.`} />
              </p>
            )}
            {THEME_GROUPS.map((g) => (
              <nav key={g.vi} className="mt-6 text-base">
                <p className="mb-2 text-sm font-semibold text-stone-500"><T vi={g.vi} en={g.en} /></p>
                <div className="flex flex-wrap gap-2">
                  {g.keys.map(themeOf).map((t) => (
                    <Link key={t.key} href={`/cards/${t.key}`} className="br-chip whitespace-nowrap rounded-lg bg-white px-3.5 py-2 text-sm font-semibold text-stone-700 ring-1 ring-stone-200 transition hover:text-rose-700 hover:ring-rose-300">
                      <T vi={shortName(t.vi)} en={t.en} />
                    </Link>
                  ))}
                </div>
              </nav>
            ))}
          </PageIntro>
          <div className="grid w-full grid-cols-3 gap-3 sm:gap-4" aria-hidden>
            {HERO.map((t) => (
              <div key={t.id} className="overflow-hidden ring-1 ring-stone-900/10" >
                <LetterCard template={t} text={sampleOf(t)} thumb />
              </div>
            ))}
          </div>
        </section>

        <p className="mx-auto w-full max-w-6xl px-5 pb-10 text-stone-600">
          <T vi="Muốn gửi cả ảnh của hai bạn?" en="Want to send your photos too?" />{" "}
          <Link href="/photobook" className="whitespace-nowrap font-semibold text-rose-700"><T vi="Làm photobook lật trang" en="Make a flip-through photobook" /> →</Link>
        </p>

        {THEME_GROUPS.flatMap((g) => g.keys).map(themeOf).map((theme) => {
          const all = templatesOf(theme.key);
          return (
            <section key={theme.key} className="mx-auto w-full max-w-6xl px-5 pb-14">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-t border-stone-200/80 pt-8">
                <div>
                  <h2 className={`${display.className} text-3xl text-stone-900 sm:text-4xl`}>
                    <T vi={theme.vi} en={theme.en} />
                  </h2>
                  <p className="mt-1 text-stone-600">
                    <T vi={theme.noteVi} en={theme.noteEn} />
                  </p>
                </div>
                <Link href={`/cards/${theme.key}`} className="group whitespace-nowrap font-semibold text-rose-700">
                  <T vi={`${artsOf(theme).length} chủ đề, ${all.length} mẫu`} en={`${artsOf(theme).length} themes, ${all.length} designs`} /> <span className="br-arrow inline-block" aria-hidden>→</span>
                </Link>
              </div>
              <ul className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-3 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-5 sm:gap-4 sm:overflow-visible sm:px-0">
                {all.slice(0, 5).map((t) => (
                  <li key={t.id} className="w-[42%] shrink-0 sm:w-auto">
                    <Link href={`/cards/write/${t.id}`} prefetch={false} className="br-lift block overflow-hidden rounded-xl shadow-md" aria-label={sampleOf(t).title}>
                      <LetterCard template={t} text={sampleOf(t)} thumb />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </main>
      <SiteFooter />
    </div>
  );
}
