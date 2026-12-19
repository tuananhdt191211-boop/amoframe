import type { Metadata } from "next";
import { Suspense } from "react";
import { TEMPLATES, getTemplate } from "@/templates";
import { TemplateFrame } from "../../../../templates/TemplateFrame";

// Tĩnh như trang xem thử: build sẵn cho mọi mẫu
export function generateStaticParams() {
  return TEMPLATES.map((t) => ({ id: t.id }));
}

export async function generateMetadata({ params }: PageProps<"/en/templates/[id]/frame">): Promise<Metadata> {
  const { id } = await params;
  // Chỉ để nhúng trong trang xem thử; trang có nội dung để tìm kiếm là /templates/[id]
  return { title: `${getTemplate(id).name} wedding invitation template`, robots: { index: false }, alternates: { canonical: `/en/templates/${id}` } };
}

/** Thiệp mẫu tiếng Anh, nhúng trong /en/templates/[id]. Bản tiếng Việt: /templates/[id]/frame */
export default function TemplateFramePage({ params }: PageProps<"/en/templates/[id]/frame">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <TemplateFrame params={params} lang="en" />
    </Suspense>
  );
}
