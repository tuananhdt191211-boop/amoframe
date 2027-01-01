import type { Metadata } from "next";
import Link from "next/link";
import { CARD_TEMPLATES, LETTERS_PER_THEME, THEMES, THEME_GROUPS, artsOf, getCardTemplate, templatesOf, themeOf } from "@/cards/catalog";
import { LetterCard } from "@/cards/LetterCard";
import { sampleOf } from "@/cards/letters";
import { letterGraph } from "@/cards/meta";
import { SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { T } from "@/components/T";
import { getLetterPrice } from "@/lib/plan-prices";
import { moneyIn } from "@/lib/site-lang";
import { Stage } from "./Stage";
import { coversOf, dayOf } from "./covers";

const description = `${CARD_TEMPLATES.length.toLocaleString("vi-VN")} mẫu thiệp thư tay cho mọi dịp trong năm: Tết, 8/3, Valentine, Giáng Sinh, Trung thu, 20/10, 20/11, sinh nhật, tỏ tình, kỷ yếu. Chọn mẫu, viết lời của bạn, có nhạc và intro 3D, gửi bằng một link.`;
export const metadata: Metadata = {
  title: "Thiệp thư tay online: 8/3, 20/10, Valentine, Noel, Tết, sinh nhật",
  description,
  alternates: { canonical: "/cards" },
  openGraph: letterGraph("Thiệp thư tay online", description),
};

/** Ba màn mở chụp từ chính thư thật (public/thiep-tay/intro) */
const OPENS = [
  { img: "hoa", vi: "Bó hoa bung nở", en: "A bouquet in bloom" },
  { img: "den", vi: "Đèn trời bay lên", en: "Sky lanterns rising" },
  { img: "cau", vi: "Quả cầu thủy tinh", en: "A glass globe" },
];

/** Lá thư in to để đọc thử */
const READ = getCardTemplate("phu-nu-20-10.bo-pastel.khung")!;

/** "Thiệp mừng 8/3" → "Mừng 8/3": cả trang đã nói về thiệp */
const shortName = (vi: string) => vi.replace(/^(Thiệp|Thư) (.)/, (_, _w, c: string) => c.toUpperCase());

export default async function CardsPage() {
  const price = await getLetterPrice();
  const [year, anyDay] = THEME_GROUPS;
  const grid = (g: (typeof THEME_GROUPS)[number]) => (
    <ul className="lc-days">
      {g.keys.map((k) => {
        const t = themeOf(k);
        const [cover] = coversOf(k);
        const day = dayOf(k);
        const n = artsOf(t).length;
        return (
          <li key={k}>
            <Link href={`/cards/${k}`} className="lc-day">
              <span className="lc-day-card">
                <LetterCard template={cover} text={sampleOf(cover)} thumb />
              </span>
              <h3 className={display.className}><T vi={shortName(t.vi)} en={t.en} /></h3>
              <p>
                {day.vi && <span className="block"><T vi={day.vi} en={day.en} /></span>}
                <T vi={`${n} chủ đề, ${templatesOf(k).length} mẫu`} en={`${n} themes, ${templatesOf(k).length} designs`} />
              </p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
  const h2 = `${display.className} text-4xl text-stone-900 sm:text-5xl`;
  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="thu-tay" />
      <main className="flex-1">
        <Stage title={<T vi="Thiệp thư tay" en="Handwritten letters" />} cards={["chuc-tet.canh-dao.cuon", "trung-thu.tho-ngoc.buu-thiep", "mung-8-3.non-la.khung"].map((id) => getCardTemplate(id)!)}>
          <p>
            <T vi={`${CARD_TEMPLATES.length.toLocaleString("vi-VN")} mẫu cho ${THEMES.length} dịp. Chọn một lá, sửa lời có sẵn hoặc tự viết, rồi gửi bằng link.`} en={`${CARD_TEMPLATES.length.toLocaleString("en-US")} designs for ${THEMES.length} occasions. Pick one, edit the words or write your own, then send a link.`} />
          </p>
          <a href="#cac-dip" className="lc-go"><T vi="Chọn dịp" en="Pick an occasion" /></a>
        </Stage>

        <section id="cac-dip" className="mx-auto w-full max-w-7xl scroll-mt-20 px-5 pb-20 pt-14">
          <h2 className={`${h2} mb-8`}><T vi={year.vi} en={year.en} /></h2>
          {grid(year)}
        </section>

        <section className="lc-opens">
          <div className="lc-opens-in mx-auto w-full max-w-7xl px-5 py-16">
            <div className="mb-8 max-w-md lg:mb-0">
              <h2 className={h2}><T vi="Chạm một cái, thư mở ra" en="One tap and it opens" /></h2>
              <p className="mt-4 text-lg leading-relaxed text-stone-600">
                <T vi="Mỗi mẫu có màn mở 3D và bản nhạc hợp với nó. Mở xong, chữ hiện dần như đang được viết trước mắt người nhận." en="Each design has a 3D opening and music to match. Then the words appear as if they were being written." />
              </p>
            </div>
            <ul data-mo="off">
              {OPENS.map((o) => (
                <li key={o.img}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- ảnh tĩnh đã nén sẵn */}
                  <img src={`/thiep-tay/intro/${o.img}.webp`} alt="" width={540} height={960} loading="lazy" decoding="async" />
                  <p><T vi={o.vi} en={o.en} /></p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto w-full max-w-7xl px-5 py-20">
          <h2 className={`${h2} mb-8`}><T vi={anyDay.vi} en={anyDay.en} /></h2>
          {grid(anyDay)}
        </section>

        <section className="mx-auto w-full max-w-7xl px-5 pb-24">
          <div className="lc-read">
            <div className="overflow-hidden rounded-lg shadow-lg">
              <LetterCard template={READ} text={sampleOf(READ)} />
            </div>
            <div className="max-w-lg">
              <h2 className={h2}><T vi="Chưa biết viết gì?" en="Not sure what to say?" /></h2>
              <p className="mt-4 text-lg leading-relaxed text-stone-600">
                <T vi={`Mỗi dịp có ${LETTERS_PER_THEME} lá viết sẵn cho từng người nhận: mẹ, vợ, bạn thân, cô giáo, sếp. Chọn lá gần ý bạn nhất rồi sửa vài câu cho ra chuyện của mình.`} en={`Each occasion comes with ${LETTERS_PER_THEME} ready-made letters in Vietnamese, for mothers, partners, friends, teachers and bosses. Start from the closest one and make it yours.`} />
              </p>
              {price > 0 && (
                <p className="mt-4 text-lg text-stone-800">
                  <T vi={`Viết và xem thử miễn phí, ${moneyIn("vi", price)} một lá khi lấy link gửi.`} en={`Free to write and preview, ${moneyIn("en", price)} per letter when you get the link.`} />
                </p>
              )}
              <Link href={`/cards/write/${READ.id}`} className="btn-primary mt-7"><T vi="Viết từ lá này" en="Start from this letter" /></Link>
              <p className="mt-10 text-stone-600">
                <T vi="Muốn gửi cả ảnh của hai bạn?" en="Want to send your photos too?" />{" "}
                <Link href="/photobook" className="whitespace-nowrap font-semibold text-rose-700"><T vi="Làm photobook lật trang" en="Make a flip-through photobook" /></Link>
              </p>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
