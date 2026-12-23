import type { Metadata } from "next";
import { getPlanPrices } from "@/lib/plan-prices";
import { shareGraph } from "@/lib/share-image";
import { langAlternates } from "@/lib/site-lang";
import { Landing } from "../Landing";
import { landingCopy } from "../landing-copy";

export async function generateMetadata(): Promise<Metadata> {
  const c = landingCopy("en", await getPlanPrices());
  return {
    title: { absolute: c.metaTitle },
    description: c.metaDescription,
    openGraph: shareGraph("home", "en", { title: c.metaTitle, description: c.metaDescription }),
    alternates: langAlternates("/", "en"),
  };
}

/** Trang chủ giới thiệu bằng tiếng Anh */
export default function EnglishHome() {
  return <Landing lang="en" />;
}
