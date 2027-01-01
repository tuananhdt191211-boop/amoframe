import { ldJson, type Json } from "@/lib/seo";

/** Dữ liệu có cấu trúc của trang (src/lib/seo.ts): Google đọc, khách không thấy */
export function JsonLd({ graph }: { graph: Json[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(graph) }} />;
}
