import type { Metadata } from "next";
import { getPlanPrices } from "@/lib/plan-prices";
import { shareGraph } from "@/lib/share-image";
import { langAlternates } from "@/lib/site-lang";
import { TemplatesGallery, galleryCopy } from "./TemplatesGallery";
import "../luxe.css";

export async function generateMetadata(): Promise<Metadata> {
  const { metaTitle: title, metaDescription: description } = galleryCopy("vi", await getPlanPrices());
  return { title, description, openGraph: { ...shareGraph("templates", "vi", { title, description }), url: "/templates" }, alternates: langAlternates("/templates", "vi") };
}

/** Bộ sưu tập mẫu thiệp; bản tiếng Anh: src/app/en/templates/page.tsx */
export default function TemplatesPage() {
  return <TemplatesGallery lang="vi" />;
}
