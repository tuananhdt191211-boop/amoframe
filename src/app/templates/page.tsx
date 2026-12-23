import type { Metadata } from "next";
import { shareGraph } from "@/lib/share-image";
import { langAlternates } from "@/lib/site-lang";
import { TEMPLATES } from "@/templates";
import { TemplatesGallery } from "./TemplatesGallery";
import "../luxe.css";

export const metadata: Metadata = {
  title: "Mẫu thiệp cưới",
  description: `${TEMPLATES.length} mẫu thiệp cưới online: hoa tươi, tối giản, truyền thống, Hàn Quốc… với màn mở đầu 3D, nhạc nền, album ảnh và hiệu ứng chuyển động.`,
  openGraph: shareGraph("templates", "vi"),
  alternates: langAlternates("/templates", "vi"),
};

/** Bộ sưu tập mẫu thiệp; bản tiếng Anh: src/app/en/templates/page.tsx */
export default function TemplatesPage() {
  return <TemplatesGallery lang="vi" />;
}
