import type { Metadata } from "next";
import { Suspense } from "react";
import { shareGraph } from "@/lib/share-image";
import { langAlternates } from "@/lib/site-lang";
import { TEMPLATES, categoryLabel, categoryOf, getTemplate } from "@/templates";
import { PreviewFallback, TemplatePreview } from "../TemplatePreview";

// Trang xem trước mẫu là tĩnh hoàn toàn: build sẵn cho mọi mẫu
export function generateStaticParams() {
  return TEMPLATES.map((t) => ({ id: t.id }));
}

export async function generateMetadata({ params }: PageProps<"/templates/[id]">): Promise<Metadata> {
  const { id } = await params;
  const t = getTemplate(id);
  const title = `${t.name}: mẫu thiệp cưới ${categoryLabel(categoryOf(t)).toLowerCase()}`;
  const description = `${t.description}. Mẫu thiệp cưới online có nhạc, album ảnh, bản đồ, xác nhận tham dự. Xem thử trên điện thoại, không cần đăng ký.`;
  return { title, description, openGraph: shareGraph("templates", "vi", { title, description }), alternates: langAlternates(`/templates/${t.id}`, "vi") };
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
