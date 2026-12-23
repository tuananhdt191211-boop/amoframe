import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CARD_TEMPLATES, getCardTemplate } from "@/cards/catalog";
import { LetterReveal } from "@/cards/LetterReveal";
import { letterGraph } from "@/cards/meta";
import { getPublicLetter } from "@/lib/letter-cards";

// Mỗi lá thư có slug riêng nên không dựng sẵn được; dữ liệu đã cache trong getPublicLetter
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/letter/[slug]">): Promise<Metadata> {
  const card = await getPublicLetter((await params).slug);
  if (!card) return { robots: { index: false } };
  // Link gửi qua Zalo, Messenger chỉ hiện tên người nhận, không lộ nội dung thư
  const title = `Có một lá thư gửi ${card.toName}`;
  const description = "Chạm để mở thư.";
  return { title: { absolute: title }, description, robots: { index: false }, openGraph: letterGraph(title, description) };
}

export default async function LetterPage({ params }: PageProps<"/letter/[slug]">) {
  const card = await getPublicLetter((await params).slug);
  if (!card) notFound();
  const { templateId, ...text } = card;
  return <LetterReveal template={getCardTemplate(templateId) ?? CARD_TEMPLATES[0]} text={text} />;
}
