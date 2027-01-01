import type { Metadata } from "next";
import Link from "next/link";
import { CARD_TEMPLATES, THEME_GROUPS, getCardTemplate, themeOf } from "@/cards/catalog";
import { LetterCard } from "@/cards/LetterCard";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { LETTER_TEXT, letterUrl } from "@/lib/letter-cards";
import { getTr } from "@/lib/site-lang-server";
import { LetterActions } from "./LetterActions";

export const metadata: Metadata = { title: "Thư tay của tôi" };
// Trang theo người dùng, render mỗi lần mở (như dashboard/new)
export const instant = false;

export default async function MyLettersPage() {
  const user = await requireUser();
  const [t, cards] = await Promise.all([
    getTr(),
    db.letterCard.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, select: { id: true, slug: true, templateId: true, paidAt: true, ...LETTER_TEXT } }),
  ]);
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl text-stone-900">{t("Thư tay của tôi", "My letters")}</h1>
          <p className="mt-1 text-stone-600">{t("Sửa thư lúc nào cũng được, link đã gửi vẫn giữ nguyên.", "Edit any time, the link you sent stays the same.")}</p>
        </div>
        <Link href="/cards" className="btn-primary whitespace-nowrap">{t("Viết thư mới", "New letter")}</Link>
      </div>
      {cards.length === 0 ? (
        <div className="mt-10 rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-stone-200/70">
          <p className="text-stone-700">{t("Bạn chưa viết lá thư nào. Hôm nay muốn viết cho ai?", "No letters yet. Who would you like to write to today?")}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {THEME_GROUPS.flatMap((g) => g.keys).map(themeOf).map((x) => (
              <Link key={x.key} href={`/cards/${x.key}`} className="whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold text-stone-700 ring-1 ring-stone-200 hover:ring-rose-300">{t(x.vi, x.en)}</Link>
            ))}
          </div>
        </div>
      ) : (
        <ul className="mt-8 grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">
          {cards.map(({ id, slug, templateId, paidAt, ...text }) => (
            <li key={id} className="min-w-0">
              <Link href={`/dashboard/cards/${id}`} className="br-lift block overflow-hidden rounded-xl shadow-md" aria-label={t(`Sửa thư: ${text.title}`, `Edit letter: ${text.title}`)}>
                <LetterCard template={getCardTemplate(templateId) ?? CARD_TEMPLATES[0]} text={text} thumb />
              </Link>
              <p className="mt-2 truncate px-1 text-sm text-stone-700">{t("Gửi", "To")} {text.toName}</p>
              <LetterActions id={id} url={paidAt ? letterUrl(slug) : null} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
