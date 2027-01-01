import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { THEME_KEYS } from "@/cards/catalog";
import { db } from "@/lib/db";
import { PUBLIC_POST } from "@/lib/community-public";
import { siteUrl } from "@/lib/site";
import { FOCUS } from "@/lib/vendors";
import { PUBLIC_VENDOR } from "@/lib/vendors-public";
import { CATEGORY_LABEL, TEMPLATES, type Category } from "@/templates";
import { styleHref } from "./templates/styles";

/**
 * /sitemap.xml cho Google: các trang công khai, mẫu thiệp (kèm bản /en), dịch vụ cưới, Studio, album công khai, blog, bài Cộng đồng.
 * Không có thiệp cưới (/invite, noindex: thông tin riêng của cô dâu chú rể), trang cần đăng nhập hay trang xem thử.
 * Dựng sẵn lúc build và làm lại mỗi giờ (`cacheLife("hours")`), không truy vấn DB mỗi lần Google đọc.
 */

type Entry = MetadataRoute.Sitemap[number];

/** Lấy dữ liệu, lỗi DB (build không có DB) thì bỏ qua phần đó thay vì làm hỏng cả sitemap */
async function safe<T>(q: Promise<T[]>): Promise<T[]> {
  return q.catch((e) => {
    console.error("sitemap:", e instanceof Error ? e.message : e);
    return [];
  });
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("hours");

  const base = siteUrl();
  const url = (p: string) => (p === "/" ? base : `${base}${p}`);
  /** Trang có bản tiếng Anh: hai dòng (vi, en) cùng khai báo hreflang của nhau */
  const twin = (p: string, rest: Omit<Entry, "url"> = {}): Entry[] => {
    const vi = url(p);
    const en = url(p === "/" ? "/en" : `/en${p}`);
    const alternates = { languages: { vi, en } };
    return [
      { url: vi, alternates, ...rest },
      { url: en, alternates, ...rest },
    ];
  };

  const [vendors, profiles, albums, posts, feed] = await Promise.all([
    safe(db.vendor.findMany({ where: PUBLIC_VENDOR, select: { slug: true, updatedAt: true, province: true, category: true }, orderBy: { updatedAt: "desc" }, take: 5000 })),
    safe(
      db.creatorProfile.findMany({
        where: { isPublic: true, role: { not: "CLIENT" }, user: { blockedAt: null } },
        select: { username: true },
        take: 5000,
      }),
    ),
    safe(
      db.studioAlbum.findMany({
        where: { visibility: "PUBLIC", profile: { isPublic: true, role: { not: "CLIENT" }, user: { blockedAt: null } } },
        select: { slug: true, updatedAt: true, profile: { select: { username: true } } },
        orderBy: { updatedAt: "desc" },
        take: 10000,
      }),
    ),
    safe(
      db.blogPost.findMany({
        where: { status: "PUBLISHED", author: { blockedAt: null } },
        select: { slug: true, updatedAt: true },
        orderBy: { publishedAt: "desc" },
        take: 5000,
      }),
    ),
    safe(db.feedPost.findMany({ where: PUBLIC_POST, select: { id: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 2000 })),
  ]);

  // Từng mảng ở từng tỉnh đã có đơn vị (cùng đường dẫn canonical với trang /vendors). "&" phải viết &amp; trong XML.
  const areas = new Set(
    vendors.flatMap((v) => {
      const focus = FOCUS.find((x) => (x.categories as readonly string[]).includes(v.category));
      if (!focus || !v.province) return [];
      return [`/vendors?${focus === FOCUS[0] ? "" : `muc=${focus.value}&amp;`}tinh=${v.province}`];
    }),
  );

  return [
    ...twin("/", { changeFrequency: "weekly", priority: 1 }),
    ...twin("/templates", { changeFrequency: "weekly", priority: 0.9 }),
    ...TEMPLATES.flatMap((t) => twin(`/templates/${t.id}`, { changeFrequency: "monthly", priority: 0.7 })),
    ...(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => ({ url: url(styleHref(c)), changeFrequency: "weekly" as const, priority: 0.8 })),
    { url: url("/cards"), changeFrequency: "weekly", priority: 0.8 },
    ...THEME_KEYS.map((k) => ({ url: url(`/cards/${k}`), changeFrequency: "weekly" as const, priority: 0.8 })),
    { url: url("/photobook"), changeFrequency: "weekly", priority: 0.8 },
    { url: url("/vendors"), changeFrequency: "daily", priority: 0.8 },
    ...[...areas].map((href) => ({ url: url(href), changeFrequency: "weekly" as const, priority: 0.7 })),
    ...vendors.map((v) => ({ url: url(`/vendors/${v.slug}`), lastModified: v.updatedAt, changeFrequency: "weekly" as const, priority: 0.6 })),
    { url: url("/explore"), changeFrequency: "daily", priority: 0.7 },
    ...profiles.map((p) => ({ url: url(`/studio/${p.username}`), changeFrequency: "weekly" as const, priority: 0.6 })),
    ...albums.map((a) => ({ url: url(`/studio/${a.profile.username}/${a.slug}`), lastModified: a.updatedAt, changeFrequency: "monthly" as const, priority: 0.5 })),
    { url: url("/blog"), changeFrequency: "daily", priority: 0.7 },
    ...posts.map((p) => ({ url: url(`/blog/${p.slug}`), lastModified: p.updatedAt, changeFrequency: "monthly" as const, priority: 0.6 })),
    { url: url("/moments"), changeFrequency: "daily", priority: 0.5 },
    { url: url("/community"), changeFrequency: "daily", priority: 0.5 },
    ...feed.map((p) => ({ url: url(`/community/${p.id}`), lastModified: p.createdAt, changeFrequency: "monthly" as const, priority: 0.3 })),
    { url: url("/features"), changeFrequency: "monthly", priority: 0.7 },
    { url: url("/apps"), changeFrequency: "monthly", priority: 0.6 },
    { url: url("/signup"), changeFrequency: "yearly", priority: 0.4 },
    { url: url("/privacy"), changeFrequency: "yearly", priority: 0.2 },
    { url: url("/terms"), changeFrequency: "yearly", priority: 0.2 },
    { url: url("/refund-policy"), changeFrequency: "yearly", priority: 0.2 },
  ];
}
