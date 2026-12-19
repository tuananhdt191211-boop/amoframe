import type { Metadata } from "next";
import { langAlternates } from "@/lib/site-lang";
import { TemplatesGallery, galleryCopy } from "../../templates/TemplatesGallery";
import "../../luxe.css";

const c = galleryCopy("en");

export const metadata: Metadata = {
  title: c.metaTitle,
  description: c.metaDescription,
  openGraph: { title: c.metaTitle, description: c.metaDescription, locale: "en_US" },
  alternates: langAlternates("/templates", "en"),
};

/** Bộ sưu tập mẫu thiệp bằng tiếng Anh */
export default function EnglishTemplatesPage() {
  return <TemplatesGallery lang="en" />;
}
