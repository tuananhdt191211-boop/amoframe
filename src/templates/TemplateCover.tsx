/* eslint-disable @next/next/no-img-element -- ảnh tĩnh đã nén sẵn trong public/thiep-mau */
import { HyThu } from "./HyThu";
import type { Template } from "./index";
import { TEMPLATE_COVERS } from "./covers";
import { TemplateThumb } from "./TemplateThumb";

/** Địa chỉ ảnh chụp của mẫu */
export const coverSrc = (t: Template) => `/thiep-mau/${t.id}.webp?v=${TEMPLATE_COVERS[t.id] ?? ""}`;

/**
 * Ảnh đại diện của mẫu trong bộ sưu tập, trang chủ, bảng chọn mẫu: ảnh chụp màn đầu thiệp thật
 * dọc 9:16 (public/thiep-mau/{id}.webp, scripts/gen-template-thumbs.mjs). Mẫu chưa có ảnh, hoặc khi hiện ảnh cưới
 * của chính khách (`photo`), thì dùng ảnh vẽ CSS (TemplateThumb).
 */
export function TemplateCover({ template: t, className = "", photo }: { template: Template; className?: string; photo?: string }) {
  if (!photo && t.opening === "hy-thu") return (
    <div className={`relative aspect-[9/16] w-full overflow-hidden ${className}`} aria-hidden>
      <HyThu font={t.nameFont} groom="Minh" bride="An" initials="MA" date="12 . 12 . 2027" />
    </div>
  );
  const v = photo ? undefined : TEMPLATE_COVERS[t.id];
  if (!v) return <TemplateThumb template={t} className={className} photo={photo} />;
  return (
    <div className={`relative aspect-[9/16] w-full overflow-hidden ${className}`} style={{ background: t.colors.bg }} aria-hidden>
      <img src={coverSrc(t)} alt="" width={450} height={800} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover object-top" />
    </div>
  );
}
