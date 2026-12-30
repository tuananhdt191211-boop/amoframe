import type { Metadata } from "next";
import { getPlanPrices } from "@/lib/plan-prices";
import { shareGraph } from "@/lib/share-image";
import { langAlternates } from "@/lib/site-lang";
import { getSiteVerification } from "@/lib/site-verification";
import { Landing } from "./Landing";
import { landingCopy } from "./landing-copy";

export async function generateMetadata(): Promise<Metadata> {
  const { metaTitle: title, metaDescription: description } = landingCopy("vi", await getPlanPrices());
  const { google, facebook } = await getSiteVerification();
  return {
    title: { absolute: title },
    description,
    openGraph: { ...shareGraph("home", "vi", { title, description }), url: "/" },
    alternates: langAlternates("/", "vi"),
    // Google Search Console và Meta chỉ đọc thẻ xác minh ở trang chủ
    verification: { ...(google && { google }), ...(facebook && { other: { "facebook-domain-verification": facebook } }) },
  };
}

/** Trang chủ giới thiệu (khách chưa đăng nhập); bản tiếng Anh: src/app/en/page.tsx */
export default function Home() {
  return <Landing lang="vi" />;
}
