import type { Metadata } from "next";
import { Suspense } from "react";
import { clip } from "@/lib/seo";
import { shareGraph } from "@/lib/share-image";
import { langAlternates } from "@/lib/site-lang";
import { TEMPLATES, categoryLabel, categoryOf, getTemplate, openingLabel } from "@/templates";
import { PreviewFallback, TemplatePreview } from "../TemplatePreview";

// Trang xem trước mẫu là tĩnh hoàn toàn: build sẵn cho mọi mẫu
export function generateStaticParams() {
  return TEMPLATES.map((t) => ({ id: t.id }));
}

export async function generateMetadata({ params }: PageProps<"/templates/[id]">): Promise<Metadata> {
  const { id } = await params;
  const t = getTemplate(id);
  const title = `Mẫu thiệp cưới ${t.name}: ${openingLabel(t.opening).toLowerCase()}`;
  const description = clip(`${t.description}. Mẫu thiệp cưới online phong cách ${categoryLabel(categoryOf(t)).toLowerCase()}, có nhạc, album ảnh, xác nhận tham dự. Xem thử miễn phí.`, 200);
  return { title, description, openGraph: { ...shareGraph("templates", "vi", { title, description }), url: `/templates/${t.id}` }, alternates: langAlternates(`/templates/${t.id}`, "vi") };
}

/**
 * `params` chỉ được đọc trong <Suspense> (component con) để mọi link tới /templates/[id]
 * dùng chung một App Shell khi prefetch; khung chờ giữ đúng thanh điều hướng để không nhảy bố cục.
 * Bản tiếng Anh: src/app/en/templates/[id]/page.tsx
 */
export default function TemplatePreviewPage({ params }: PageProps<"/templates/[id]">) {
  return (
    <Suspense fallback={<PreviewFallback lang="vi" />}>
      <TemplatePreview params={params} lang="vi" />
    </Suspense>
  );
}
