import type { Metadata } from "next";
import { SITE_NAME, siteUrl } from "./site";
import { shareGraph } from "./share-image";

/**
 * Dữ liệu có cấu trúc (schema.org, JSON-LD) cho Google: in bằng <JsonLd> (src/components/site/JsonLd.tsx).
 * Chỉ khai báo điều khách thấy được trên trang. Không khai báo điểm Google Maps (aggregateRating): đó là đánh giá của bên khác,
 * Google cấm dùng lại dưới tên trang mình.
 */
export type Json = Record<string, unknown>;

export const abs = (path: string) => (/^https?:/.test(path) ? path : `${siteUrl()}${path === "/" ? "" : path}`);

const ORG_ID = () => `${siteUrl()}/#org`;

export const organizationLd = (): Json => ({
  "@type": "Organization",
  "@id": ORG_ID(),
  name: SITE_NAME,
  url: siteUrl(),
  logo: abs("/app/thiep-512.png"),
});

export const websiteLd = (): Json => ({
  "@type": "WebSite",
  "@id": `${siteUrl()}/#website`,
  name: SITE_NAME,
  url: siteUrl(),
  inLanguage: ["vi", "en"],
  publisher: { "@id": ORG_ID() },
});

/** Dịch vụ tạo thiệp và giá từng gói (VND, trả một lần cho mỗi đám cưới) */
export const serviceLd = (name: string, description: string, offers: { name: string; price: number }[]): Json => ({
  "@type": "WebApplication",
  name,
  description,
  url: siteUrl(),
  applicationCategory: "LifestyleApplication",
  operatingSystem: "Web",
  provider: { "@id": ORG_ID() },
  offers: offers.map((o) => ({ "@type": "Offer", name: o.name, price: o.price, priceCurrency: "VND" })),
});

export const faqLd = (items: [question: string, answer: string][]): Json => ({
  "@type": "FAQPage",
  mainEntity: items.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
});

/** Đường dẫn trang: [tên, đường dẫn], từ trang chủ tới trang đang xem */
export const breadcrumbLd = (items: [name: string, path: string][]): Json => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(path) })),
});

export const itemListLd = (items: [name: string, path: string][]): Json => ({
  "@type": "ItemList",
  numberOfItems: items.length,
  itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, url: abs(path) })),
});

export const articleLd = (a: { title: string; description: string; path: string; image?: string; author: string; authorPath?: string; published?: Date | null; updated?: Date }): Json => ({
  "@type": "BlogPosting",
  headline: a.title.slice(0, 110),
  description: a.description,
  mainEntityOfPage: abs(a.path),
  ...(a.image && { image: [abs(a.image)] }),
  ...(a.published && { datePublished: a.published.toISOString() }),
  ...(a.updated && { dateModified: a.updated.toISOString() }),
  author: { "@type": "Person", name: a.author, ...(a.authorPath && { url: abs(a.authorPath) }) },
  publisher: { "@type": "Organization", name: SITE_NAME, logo: { "@type": "ImageObject", url: abs("/app/thiep-512.png") } },
});

export const localBusinessLd = (v: {
  name: string;
  path: string;
  description?: string | null;
  images: string[];
  phone?: string | null;
  address?: string | null;
  region: string;
  lat?: number | null;
  lng?: number | null;
  sameAs: (string | null | undefined)[];
}): Json => {
  const sameAs = v.sameAs.filter(Boolean);
  return {
    "@type": "LocalBusiness",
    name: v.name,
    url: abs(v.path),
    ...(v.description && { description: v.description.slice(0, 500) }),
    ...(v.images.length && { image: v.images.slice(0, 5).map(abs) }),
    ...(v.phone && { telephone: v.phone }),
    address: { "@type": "PostalAddress", ...(v.address && { streetAddress: v.address }), addressRegion: v.region, addressCountry: "VN" },
    ...(v.lat != null && v.lng != null && { geo: { "@type": "GeoCoordinates", latitude: v.lat, longitude: v.lng } }),
    ...(sameAs.length && { sameAs }),
  };
};

/**
 * Nội dung <script type="application/ld+json">. Tên studio, tiêu đề bài viết do người dùng nhập:
 * đổi "<" thành mã unicode để không ai đóng được thẻ script từ trong dữ liệu.
 */
export const ldJson = (graph: Json[]) => JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");

/**
 * Metadata của một trang công khai: tiêu đề, mô tả, canonical và thẻ chia sẻ cùng một nội dung.
 * `path` là đường dẫn chuẩn, không kèm bộ lọc, để các link ?loc=… không thành trang trùng.
 */
export function pageMeta({ title, description, path, images }: { title: string; description: string; path: string; images?: string[] }): Metadata {
  const graph = shareGraph("home", "vi", { title, description });
  return { title, description, alternates: { canonical: path }, openGraph: { ...graph, url: path, ...(images?.length && { images }) } };
}
