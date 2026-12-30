import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { CARD_TEMPLATES, THEMES, getCardTemplate, templatesOf } from "@/cards/catalog";
import { LetterCard } from "@/cards/LetterCard";
import { sampleOf } from "@/cards/letters";
import { letterGraph } from "@/cards/meta";
import { PageIntro, SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { T } from "@/components/T";
import { getLetterPrice } from "@/lib/plan-prices";
import { moneyIn } from "@/lib/site-lang";

const description = `${CARD_TEMPLATES.length.toLocaleString("vi-VN")} mẫu thiệp thư tay: tỏ tình, gửi người yêu, sinh nhật, Giáng Sinh, chúc Tết, 8/3, Valentine, kỷ yếu. Chọn mẫu, viết lời của bạn, có nhạc và intro 3D, gửi bằng một link.`;
export const metadata: Metadata = pageMeta("/cards", {
  title: "Thiệp thư tay online: tỏ tình, sinh nhật, Valentine",
  description: description,
  graph: letterGraph("Thiệp thư tay online", description),
});

/** Ba lá thư xòe ở đầu trang */
const HERO = ["giang-sinh.canh-thong.khung", "to-tinh.thu-tim.o-ly", "chuc-tet.canh-dao.cuon"].map((id) => getCardTemplate(id)!);

export default async function CardsPage() {
  const price = await getLetterPrice();
  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="thu-tay" />
      <main className="flex-1">
        <section className="app-hero mx-auto grid w-full max-w-6xl items-center gap-10 px-5 pb-14 pt-12 lg:grid-cols-[1.05fr_1fr]">
          <PageIntro align="left" eyebrow={<T vi="Viết tay, gửi bằng link" en="Written by hand, sent as a link" />} title={<T vi="Thiệp thư tay" en="Handwritten letters" />}>
            <p>
              <T
                vi={`${CARD_TEMPLATES.length.toLocaleString("vi-VN")} mẫu cho ${THEMES.length} dịp trong năm. Chọn giấy, sửa lời thư có sẵn hoặc tự viết, rồi gửi link qua Zalo, Messenger. Mỗi mẫu có intro 3D và nhạc riêng cho người nhận mở.`}
                en={`${CARD_TEMPLATES.length.toLocaleString("en-US")} designs for ${THEMES.length} occasions. Pick the paper, edit a ready-made letter or write your own, then share the link. Each design opens with its own 3D intro and music.`}
              />
            </p>
            {price > 0 && (
              <p className="mt-3 text-base font-semibold text-stone-800">
                <T vi={`Viết và xem thử miễn phí, ${moneyIn("vi", price)} một lá khi lấy link gửi.`} en={`Free to write and preview, ${moneyIn("en", price)} per letter when you get the link.`} />
              </p>
            )}
            <nav className="mt-7 flex flex-wrap gap-2 text-base">
              {THEMES.map((t) => (
                <Link key={t.key} href={`/cards/${t.key}`} className="br-chip whitespace-nowrap rounded-full bg-white px-4 py-2 text-sm font-semibold text-stone-700 ring-1 ring-stone-200 transition hover:text-rose-700 hover:ring-rose-300">
                  <T vi={t.vi} en={t.en} />
                </Link>
              ))}
            </nav>
          </PageIntro>
          <div className="relative mx-auto aspect-[5/4] w-full max-w-[30rem]" aria-hidden>
            {HERO.map((t, i) => (
              <div key={t.id} className="absolute w-[47%] overflow-hidden rounded-xl shadow-xl" style={{ left: `${[2, 26.5, 51][i]}%`, top: `${[11, 2, 11][i]}%`, rotate: `${[-8, 0, 8][i]}deg`, zIndex: i === 1 ? 2 : 1 }}>
                <LetterCard template={t} text={sampleOf(t)} thumb />
              </div>
            ))}
          </div>
        </section>

        <p className="mx-auto w-full max-w-6xl px-5 pb-10 text-stone-600">
          <T vi="Muốn gửi cả ảnh của hai bạn?" en="Want to send your photos too?" />{" "}
          <Link href="/photobook" className="whitespace-nowrap font-semibold text-rose-700"><T vi="Làm photobook lật trang" en="Make a flip-through photobook" /> →</Link>
        </p>

        {THEMES.map((theme) => {
          const all = templatesOf(theme.key);
          return (
            <section key={theme.key} className="mx-auto w-full max-w-6xl px-5 pb-14">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-t border-stone-200/80 pt-8">
                <div>
                  <h2 className={`${display.className} text-2xl text-stone-900 sm:text-3xl`}>
                    <T vi={theme.vi} en={theme.en} />
                  </h2>
                  <p className="mt-1 text-stone-600">
                    <T vi={theme.noteVi} en={theme.noteEn} />
                  </p>
                </div>
                <Link href={`/cards/${theme.key}`} className="group whitespace-nowrap font-semibold text-rose-700">
                  <T vi={`Xem ${all.length} mẫu`} en={`See all ${all.length}`} /> <span className="br-arrow inline-block" aria-hidden>→</span>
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
