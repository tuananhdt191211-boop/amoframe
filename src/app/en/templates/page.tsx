import type { Metadata } from "next";
import { getPlanPrices } from "@/lib/plan-prices";
import { langAlternates } from "@/lib/site-lang";
import { TemplatesGallery, galleryCopy } from "../../templates/TemplatesGallery";
import "../../luxe.css";

export async function generateMetadata(): Promise<Metadata> {
  const c = galleryCopy("en", await getPlanPrices());
  return {
    title: c.metaTitle,
    description: c.metaDescription,
    openGraph: { title: c.metaTitle, description: c.metaDescription, locale: "en_US" },
    alternates: langAlternates("/templates", "en"),
  };
}

/** Bộ sưu tập mẫu thiệp bằng tiếng Anh */
export default function EnglishTemplatesPage() {
  return <TemplatesGallery lang="en" />;
}
