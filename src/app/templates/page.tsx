import type { Metadata } from "next";
import { shareGraph } from "@/lib/share-image";
import { langAlternates } from "@/lib/site-lang";
import { TEMPLATES } from "@/templates";
import { TemplatesGallery } from "./TemplatesGallery";
import "../luxe.css";

const title = `${TEMPLATES.length} mẫu thiệp cưới online đẹp`;
const description = "Mẫu thiệp cưới online hoa tươi, tối giản, truyền thống, Hàn Quốc, chất liệu Việt… có màn mở thiệp, nhạc nền, album ảnh. Xem thử ngay, không cần đăng ký.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: shareGraph("templates", "vi", { title, description }),
  alternates: langAlternates("/templates", "vi"),
};

/** Bộ sưu tập mẫu thiệp; bản tiếng Anh: src/app/en/templates/page.tsx */
export default function TemplatesPage() {
  return <TemplatesGallery lang="vi" />;
}
