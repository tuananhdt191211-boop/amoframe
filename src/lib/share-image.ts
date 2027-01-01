import type { Metadata } from "next";
import { SITE_NAME } from "./site";
import type { SiteLang } from "./site-lang";
import { TEMPLATE_COVERS } from "@/templates/covers";

/**
 * Khối openGraph có ảnh xem trước khi gửi link qua Facebook, Zalo, Messenger (public/og/*.jpg, tạo bằng scripts/gen-og-images.mjs).
 * openGraph của trang con thay hẳn của layout gốc (Next không gộp từng trường), nên trang nào tự khai báo thì gọi hàm này.
 */
export function shareGraph(kind: "home" | "templates", lang: SiteLang, text: { title?: string; description?: string } = {}): NonNullable<Metadata["openGraph"]> {
  const alt = { home: { vi: "Thiệp cưới online Amoframe", en: "Amoframe online wedding invitations" }, templates: { vi: "Bộ sưu tập mẫu thiệp cưới Amoframe", en: "Amoframe wedding invitation templates" } };
  return {
    type: "website",
    siteName: SITE_NAME,
    locale: lang === "en" ? "en_US" : "vi_VN",
    ...text,
    images: [{ url: `/og/${kind === "home" ? "trang-chu" : "mau-thiep"}-do-${lang}.jpg`, width: 1200, height: 630, type: "image/jpeg", alt: alt[kind][lang] }],
  };
}

/** Như trên cho trang xem thử một mẫu: ảnh của đúng mẫu đó (src/app/templates/[id]/share-image), đổi địa chỉ khi chụp lại mẫu */
export function templateGraph(t: { id: string; name: string }, lang: SiteLang, text: { title: string; description: string }): NonNullable<Metadata["openGraph"]> {
  const cover = TEMPLATE_COVERS[t.id];
  if (!cover) return shareGraph("templates", lang, text);
  const q = new URLSearchParams({ ...(lang === "en" && { lang }), v: `1${cover}` });
  return {
    ...shareGraph("templates", lang, text),
    images: [{ url: `/templates/${t.id}/share-image?${q}`, width: 1200, height: 630, type: "image/jpeg", alt: text.title }],
  };
}
