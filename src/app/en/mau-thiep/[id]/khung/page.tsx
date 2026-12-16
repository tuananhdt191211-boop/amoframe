import type { Metadata } from "next";
import { Suspense } from "react";
import { TEMPLATES, getTemplate } from "@/templates";
import { TemplateFrame } from "../../../../mau-thiep/TemplateFrame";

// Tĩnh như trang xem thử: build sẵn cho mọi mẫu
export function generateStaticParams() {
  return TEMPLATES.map((t) => ({ id: t.id }));
}

export async function generateMetadata({ params }: PageProps<"/en/mau-thiep/[id]/khung">): Promise<Metadata> {
  const { id } = await params;
  // Chỉ để nhúng trong trang xem thử; trang có nội dung để tìm kiếm là /mau-thiep/[id]
  return { title: `${getTemplate(id).name} wedding invitation template`, robots: { index: false }, alternates: { canonical: `/en/mau-thiep/${id}` } };
}

/** Thiệp mẫu tiếng Anh, nhúng trong /en/mau-thiep/[id]. Bản tiếng Việt: /mau-thiep/[id]/khung */
export default function TemplateFramePage({ params }: PageProps<"/en/mau-thiep/[id]/khung">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <TemplateFrame params={params} lang="en" />
    </Suspense>
  );
}
