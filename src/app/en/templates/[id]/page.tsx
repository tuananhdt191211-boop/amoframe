import type { Metadata } from "next";
import { Suspense } from "react";
import { shareGraph } from "@/lib/share-image";
import { langAlternates } from "@/lib/site-lang";
import { TEMPLATES, categoryLabel, categoryOf, getTemplate, openingLabel } from "@/templates";
import { PreviewFallback, TemplatePreview } from "../../../templates/TemplatePreview";

// Như bản tiếng Việt: build sẵn cho mọi mẫu
export function generateStaticParams() {
  return TEMPLATES.map((t) => ({ id: t.id }));
}

export async function generateMetadata({ params }: PageProps<"/en/templates/[id]">): Promise<Metadata> {
  const { id } = await params;
  const t = getTemplate(id);
  const title = `${t.name} wedding invitation template`;
  const description = `${categoryLabel(categoryOf(t), "en")} online wedding invitation with a "${openingLabel(t.opening, "en")}" opening, RSVP, music, photo album and gift box. Write it in English or bilingual.`;
  return { title, description, openGraph: shareGraph("templates", "en", { title, description }), alternates: langAlternates(`/templates/${t.id}`, "en") };
}

/** Xem thử mẫu thiệp bằng tiếng Anh: thiệp và dữ liệu minh họa đều tiếng Anh */
export default function EnglishTemplatePreviewPage({ params }: PageProps<"/en/templates/[id]">) {
  return (
    <Suspense fallback={<PreviewFallback lang="en" />}>
      <TemplatePreview params={params} lang="en" />
    </Suspense>
  );
}
