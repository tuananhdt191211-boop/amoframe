import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CARD_TEMPLATES, getCardTemplate } from "@/cards/catalog";
import { LETTERS } from "@/cards/letters";
import { LetterEditor } from "@/cards/LetterEditor";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { LETTER_TEXT, letterUrl, libraryTrack } from "@/lib/letter-cards";
import { currentLetterPrice } from "@/lib/plan-prices";

export const metadata: Metadata = { title: "Sửa thư tay" };
// Trang theo người dùng, render mỗi lần mở (như dashboard/new)
export const instant = false;

export default async function EditLetterPage({ params }: PageProps<"/dashboard/cards/[id]">) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const card = await db.letterCard.findFirst({ where: { id, userId: user.id }, select: { slug: true, templateId: true, music: true, paidAt: true, ...LETTER_TEXT } });
  if (!card) notFound();
  const { slug, templateId, music, paidAt, ...text } = card;
  const [price, track] = await Promise.all([currentLetterPrice(), libraryTrack(music)]);
  const t = getCardTemplate(templateId) ?? CARD_TEMPLATES[0];
  return <LetterEditor templateId={t.id} initial={text} letters={LETTERS[t.theme]} cardId={id} url={paidAt ? letterUrl(slug) : null} price={price} music={music} track={track} />;
}
