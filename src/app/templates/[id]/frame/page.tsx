import type { Metadata } from "next";
import { Suspense } from "react";
import { TEMPLATES, getTemplate } from "@/templates";
import { TemplateFrame } from "../../TemplateFrame";

// Tĩnh như trang xem thử: build sẵn cho mọi mẫu
export function generateStaticParams() {
  return TEMPLATES.map((t) => ({ id: t.id }));
}

export async function generateMetadata({ params }: PageProps<"/templates/[id]/frame">): Promise<Metadata> {
  const { id } = await params;
  // Chỉ để nhúng trong trang xem thử; trang có nội dung để tìm kiếm là /templates/[id]
  return { title: `Mẫu thiệp ${getTemplate(id).name}`, robots: { index: false }, alternates: { canonical: `/templates/${id}` } };
}

/** Thiệp mẫu trần, nhúng trong khung điện thoại của /templates/[id]. Bản tiếng Anh: /en/templates/[id]/frame */
export default function TemplateFramePage({ params }: PageProps<"/templates/[id]/frame">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <TemplateFrame params={params} lang="vi" />
    </Suspense>
  );
}
