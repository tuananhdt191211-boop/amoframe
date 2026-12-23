import type { Metadata } from "next";
import { getPlanPrices } from "@/lib/plan-prices";
import { shareGraph } from "@/lib/share-image";
import { langAlternates } from "@/lib/site-lang";
import { TemplatesGallery, galleryCopy } from "../../templates/TemplatesGallery";
import "../../luxe.css";

export async function generateMetadata(): Promise<Metadata> {
  const c = galleryCopy("en", await getPlanPrices());
  return {
    title: c.metaTitle,
    description: c.metaDescription,
    openGraph: shareGraph("templates", "en", { title: c.metaTitle, description: c.metaDescription }),
    alternates: langAlternates("/templates", "en"),
  };
}

/** Bộ sưu tập mẫu thiệp bằng tiếng Anh */
export default function EnglishTemplatesPage() {
  return <TemplatesGallery lang="en" />;
}
