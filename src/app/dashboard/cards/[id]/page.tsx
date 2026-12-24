import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CARD_TEMPLATES, getCardTemplate } from "@/cards/catalog";
import { LETTERS } from "@/cards/letters";
import { LetterEditor } from "@/cards/LetterEditor";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { LETTER_TEXT, letterUrl } from "@/lib/letter-cards";

export const metadata: Metadata = { title: "Sửa thư tay" };
// Trang theo người dùng, render mỗi lần mở (như dashboard/new)
export const instant = false;

export default async function EditLetterPage({ params }: PageProps<"/dashboard/cards/[id]">) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const card = await db.letterCard.findFirst({ where: { id, userId: user.id }, select: { slug: true, templateId: true, ...LETTER_TEXT } });
  if (!card) notFound();
  const { slug, templateId, ...text } = card;
  const t = getCardTemplate(templateId) ?? CARD_TEMPLATES[0];
  return <LetterEditor templateId={t.id} initial={text} letters={LETTERS[t.theme]} cardId={id} url={letterUrl(slug)} />;
}
