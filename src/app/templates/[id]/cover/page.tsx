import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TemplateFrame } from "../../TemplateFrame";

export const metadata: Metadata = { title: "Ảnh đại diện mẫu thiệp", robots: { index: false } };

/**
 * Chỉ dùng ở máy dev: thiệp mẫu đã mở sẵn (không màn mở đầu) để scripts/gen-template-thumbs.mjs chụp ảnh đại diện
 * (public/thiep-mau/{id}.webp). Bản production trả 404.
 */
export default function TemplateCoverPage({ params }: PageProps<"/templates/[id]/cover">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <TemplateFrame params={params} lang="vi" preview />
    </Suspense>
  );
}
