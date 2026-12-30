import { ldJson } from "@/lib/seo";

/** Dữ liệu cấu trúc schema.org cho máy tìm kiếm (các hàm *Ld trong src/lib/seo.ts); không hiện gì trên trang */
export function JsonLd({ data }: { data: Parameters<typeof ldJson>[0] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(data) }} />;
}
