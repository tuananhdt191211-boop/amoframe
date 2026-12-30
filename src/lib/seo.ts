import type { Metadata } from "next";
import { SITE_NAME, siteUrl } from "./site";
import { shareGraph } from "./share-image";

/*
 * SEO dùng chung cho các trang công khai: thẻ tiêu đề / mô tả / canonical / openGraph đi cùng nhau,
 * và dữ liệu cấu trúc schema.org (in bằng <JsonLd>). Chỉ khai những gì có thật trên trang: không bịa sao đánh giá,
 * không khai lại sao của Google Maps, không dùng FAQPage (Google đã bỏ kết quả FAQ).
 */

const abs = (path: string) => (/^https?:/.test(path) ? path : path === "/" ? siteUrl() : `${siteUrl()}${path}`);

/** Cắt mô tả ở ranh giới từ, vừa một đoạn trích trên Google */
export function clip(text: string, max = 160) {
  const s = text.replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max / 2)).replace(/[\s,.;:·–-]+$/, "")}…`;
}

/**
 * Metadata của một trang chỉ có một địa chỉ. `path` là canonical: bộ lọc trên URL (?tinh=, ?sap=, ?utm_source=)
 * đều gom về đây. Trang có bản /en dùng `langAlternates` + `shareGraph` thay cho hàm này.
 */
export function pageMeta(path: string, m: { title: string; description: string; image?: string; graph?: Metadata["openGraph"] }): Metadata {
  const { title, description } = m;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { ...(m.graph ?? shareGraph("home", "vi", { title, description })), url: path, ...(m.image && { images: [m.image] }) },
  };
}

type Node = { "@type": string } & Record<string, unknown>;

const ORG_ID = () => `${siteUrl()}/#organization`;

/** Thương hiệu + website: giúp Google hiện đúng tên "Amoframe" và logo thay cho tên miền */
export function siteLd(): Node[] {
  return [
    { "@type": "Organization", "@id": ORG_ID(), name: SITE_NAME, url: siteUrl(), logo: abs("/app/thiep-512.png") },
    { "@type": "WebSite", "@id": `${siteUrl()}/#website`, name: SITE_NAME, url: siteUrl(), inLanguage: ["vi", "en"], publisher: { "@id": ORG_ID() } },
  ];
}

/** Sản phẩm chính (tạo thiệp cưới online) với giá thật của từng gói */
export function appLd(description: string, offers: { name: string; price: number }[]): Node {
  return {
    "@type": "WebApplication",
    name: `${SITE_NAME} – Thiệp cưới online`,
    url: siteUrl(),
    description,
    applicationCategory: "LifestyleApplication",
    operatingSystem: "Web",
    offers: offers.map((o) => ({ "@type": "Offer", name: o.name, price: o.price, priceCurrency: "VND" })),
    publisher: { "@id": ORG_ID() },
  };
}

/** Đường dẫn phân cấp hiện dưới tiêu đề trên Google. Mỗi bước: [tên, đường dẫn] */
export function breadcrumbLd(steps: [name: string, path: string][]): Node {
  return {
    "@type": "BreadcrumbList",
    itemListElement: steps.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(path) })),
  };
}

export function articleLd(p: { title: string; description: string; path: string; image?: string | null; published?: Date | null; updated: Date; author: string; authorPath?: string | null }): Node {
  return {
    "@type": "BlogPosting",
    headline: p.title,
    description: p.description,
    mainEntityOfPage: abs(p.path),
    ...(p.image && { image: [abs(p.image)] }),
    ...(p.published && { datePublished: p.published.toISOString() }),
    dateModified: p.updated.toISOString(),
    author: { "@type": "Person", name: p.author, ...(p.authorPath && { url: abs(p.authorPath) }) },
    publisher: { "@type": "Organization", name: SITE_NAME, url: siteUrl(), logo: abs("/app/thiep-512.png") },
  };
}

export function businessLd(v: { name: string; path: string; description: string; image?: string | null; phone?: string | null; address?: string | null; region: string; lat?: number | null; lng?: number | null; sameAs: (string | null | undefined)[] }): Node {
  const sameAs = v.sameAs.filter((x): x is string => !!x);
  return {
    "@type": "LocalBusiness",
    name: v.name,
    url: abs(v.path),
    description: v.description,
    ...(v.image && { image: abs(v.image) }),
    ...(v.phone && { telephone: v.phone }),
    address: { "@type": "PostalAddress", ...(v.address && { streetAddress: v.address }), addressRegion: v.region, addressCountry: "VN" },
    ...(v.lat != null && v.lng != null && { geo: { "@type": "GeoCoordinates", latitude: v.lat, longitude: v.lng } }),
    ...(sameAs.length && { sameAs }),
  };
}

/** Chuỗi JSON-LD an toàn để đặt trong <script>: tên, bài viết do người dùng nhập không đóng được thẻ */
export function ldJson(nodes: Node[]) {
  return JSON.stringify({ "@context": "https://schema.org", "@graph": nodes }).replace(/</g, "\\u003c");
}

/** Mã xác minh dán từ Google Search Console / Meta: nhận cả thẻ <meta …> lẫn riêng phần mã. Sai dạng thì null, trống thì "" */
export function parseVerification(raw: string): string | null {
  const s = raw.trim();
  if (!s) return "";
  const token = (/content\s*=\s*["']([^"']*)["']/i.exec(s)?.[1] ?? s).trim();
  return /^[A-Za-z0-9_-]{10,100}$/.test(token) ? token : null;
}
