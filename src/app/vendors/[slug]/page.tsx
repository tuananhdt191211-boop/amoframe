/* eslint-disable @next/next/no-img-element -- ảnh nhà cung cấp đã nén sẵn khi tải lên, phát qua /media */
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { placeRating } from "@/lib/google-places";
import { formatPrice, mapsSearchUrl, provinceName, vendorCategory, vendorImageUrl } from "@/lib/vendors";
import { getVendor } from "@/lib/vendors-public";
import { GoogleScore } from "../Cards";
import { Icon } from "@/components/MenuIcon";
import { T } from "@/components/T";
import { JsonLd } from "@/components/site/JsonLd";
import { breadcrumbLd, businessLd, clip, pageMeta } from "@/lib/seo";

// Mỗi trang một slug, không prerender; nội dung đã cache trong getVendor
export const instant = false;

const SLUG_RE = /^[a-z0-9-]{3,60}$/;

/** Mô tả cho Google và link chia sẻ: loại dịch vụ + nơi, rồi lời giới thiệu của chính họ */
function describe(v: NonNullable<Awaited<ReturnType<typeof getVendor>>>) {
  const cat = vendorCategory(v.category);
  return clip([`${cat?.label ?? "Dịch vụ cưới"} tại ${[v.address, provinceName(v.province)].filter(Boolean).join(", ")}`, v.tagline || v.description].filter(Boolean).join(". "), 180);
}

export async function generateMetadata({ params }: PageProps<"/vendors/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const v = SLUG_RE.test(slug) ? await getVendor(slug) : null;
  if (!v) return { robots: { index: false } };
  const cat = vendorCategory(v.category);
  return pageMeta(`/vendors/${v.slug}`, {
    title: `${v.name} · ${cat?.label} ${provinceName(v.province)}`,
    description: describe(v),
    ...(v.images[0] && { image: vendorImageUrl(v.images[0].key) }),
  });
}

/** Sao Google: gọi Places (cache vài ngày) nên tách Suspense cho trang hiện ngay */
async function Rating({ placeId, mapsHref }: { placeId: string; mapsHref: string }) {
  const r = await placeRating(placeId);
  if (!r || r.rating == null) return null;
  return (
    <a
      href={r.mapsUri ?? mapsHref}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="block rounded-2xl border border-amber-200 bg-amber-50/70 p-4 transition hover:border-amber-300"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-700">
        <T vi="Đánh giá trên Google Maps" en="Google Maps reviews" />
      </p>
      <div className="mt-2">
        <GoogleScore rating={r.rating} count={r.count} size="lg" />
      </div>
      <p className="mt-2 text-xs font-semibold text-rose-600">
        <T vi="Đọc các đánh giá" en="Read the reviews" /> ↗
      </p>
    </a>
  );
}

export default async function VendorPage({ params }: PageProps<"/vendors/[slug]">) {
  const { slug } = await params;
  const v = SLUG_RE.test(slug) ? await getVendor(slug) : null;
  if (!v) notFound();
  const cat = vendorCategory(v.category);
  const place = [v.address, provinceName(v.province)].filter(Boolean).join(", ");
  const mapsHref = mapsSearchUrl(v.lat != null && v.lng != null && !(v.googlePlaceId ?? v.externalPlaceId) ? `${v.lat},${v.lng}` : `${v.name}, ${place}`, v.googlePlaceId ?? v.externalPlaceId);
  const placeId = v.googlePlaceId ?? v.externalPlaceId;
  const coords = v.lat != null && v.lng != null ? `${v.lat},${v.lng}` : null;
  // Bản đồ nhúng và chỉ đường của Google Maps miễn phí, không cần API key
  const embedSrc = `https://maps.google.com/maps?q=${encodeURIComponent(coords ?? `${v.name}, ${place}`)}&z=16&output=embed`;
  const dirHref = `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", destination: coords ?? `${v.name}, ${place}`, ...(placeId && { destination_place_id: placeId }) })}`;
  const [cover, ...rest] = v.images;
  const zalo = v.zalo?.replace(/\D/g, "");
  const phone = v.phone?.replace(/[^\d+]/g, "");

  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <JsonLd
        data={[
          businessLd({
            name: v.name,
            path: `/vendors/${v.slug}`,
            description: describe(v),
            image: cover && vendorImageUrl(cover.key),
            phone,
            address: v.address,
            region: provinceName(v.province),
            lat: v.lat,
            lng: v.lng,
            sameAs: [v.websiteUrl, v.facebookUrl],
          }),
          breadcrumbLd([["Studio cưới", "/vendors"], [v.name, `/vendors/${v.slug}`]]),
        ]}
      />
      <SiteHeader active="dich-vu-cuoi" />

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-6">
        <nav className="flex flex-wrap items-center gap-1.5 text-sm text-stone-500">
          <Link href="/vendors" className="hover:text-rose-600">
            <T vi="Studio cưới" en="Wedding studios" />
          </Link>
          <span aria-hidden>›</span>
          <Link href={`/vendors?muc=${v.category}&tinh=${v.province}`} className="hover:text-rose-600">
            {cat && <T vi={cat.label} en={cat.en} />} {provinceName(v.province)}
          </Link>
        </nav>

        <header className="mt-5">
          <p className="text-sm font-semibold text-rose-600">
            {cat && <Icon name={cat.icon} />} {cat && <T vi={cat.label} en={cat.en} />} · {provinceName(v.province)}
          </p>
          <h1 className={`${display.className} mt-2 text-4xl leading-tight text-stone-900 sm:text-5xl`}>{v.name}</h1>
          {v.isClaimed ? (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
              ✓ <T vi="Đã xác thực chính chủ" en="Verified by the owner" />
            </p>
          ) : (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-600">
              <T vi="Thông tin tổng hợp, chưa có chủ quản lý" en="Compiled information, not yet managed by the owner" />
            </p>
          )}
          {v.tagline && <p className="mt-3 max-w-2xl text-lg text-stone-600">{v.tagline}</p>}
        </header>

        {cover && (
          <div className="mt-8 grid gap-2 overflow-hidden rounded-[1.75rem] sm:grid-cols-4 sm:grid-rows-2">
            <a href={vendorImageUrl(cover.key)} target="_blank" className={`relative block bg-stone-100 ${rest.length ? "sm:col-span-2 sm:row-span-2" : "sm:col-span-4 sm:row-span-2"}`}>
              <img src={vendorImageUrl(cover.key)} alt={v.name} className="aspect-[4/3] h-full w-full object-cover sm:aspect-auto sm:max-h-[32rem]" />
            </a>
            {rest.slice(0, 4).map((img, i) => (
              <a key={img.id} href={vendorImageUrl(img.key)} target="_blank" className="relative hidden bg-stone-100 sm:block">
                <img src={vendorImageUrl(img.key, "sm")} alt="" loading="lazy" className="h-full w-full object-cover" />
                {i === 3 && rest.length > 4 && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-2xl font-semibold text-white">+{rest.length - 4}</span>
                )}
              </a>
            ))}
          </div>
        )}

        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_22rem]">
          <div className="min-w-0 space-y-10">
            {v.description && (
              <section>
                <h2 className={`${display.className} text-2xl text-stone-900`}>
                  <T vi="Giới thiệu" en="About" />
                </h2>
                <p className="mt-4 whitespace-pre-line leading-relaxed text-stone-700">{v.description}</p>
              </section>
            )}

            {rest.length > 0 && (
              <section className="sm:hidden">
                <h2 className={`${display.className} text-2xl text-stone-900`}>
                  <T vi="Hình ảnh" en="Photos" />
                </h2>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {rest.map((img) => (
                    <a key={img.id} href={vendorImageUrl(img.key)} target="_blank" className="overflow-hidden rounded-xl bg-stone-100">
                      <img src={vendorImageUrl(img.key, "sm")} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                    </a>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h2 className={`${display.className} text-2xl text-stone-900`}>
                <T vi="Bản đồ" en="Map" />
              </h2>
              <p className="mt-2 text-sm text-stone-500">{place}</p>
              <div className="mt-4 overflow-hidden rounded-3xl border border-stone-200 bg-stone-100">
                <iframe
                  title={`Google Maps: ${v.name}`}
                  src={embedSrc}
                  className="h-80 w-full"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
              <a href={dirHref} target="_blank" rel="noopener noreferrer" className="btn-secondary mt-3 inline-flex justify-center">
                <Icon name="compass" /> <T vi="Chỉ đường tới đây" en="Get directions" />
              </a>
            </section>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <div className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
              {v.priceFrom != null && (
                <p className="text-sm text-stone-500">
                  <T vi="Giá từ" en="From" />{" "}
                  <b className="text-xl text-stone-900">
                    <T vi={formatPrice(v.priceFrom)} en={formatPrice(v.priceFrom, "en")} />
                  </b>
                </p>
              )}
              <div className="grid gap-2">
                {phone && (
                  <a href={`tel:${phone}`} className="btn-primary justify-center">
                    <Icon name="call" /> <T vi="Gọi" en="Call" /> {v.phone}
                  </a>
                )}
                {zalo && (
                  <a href={`https://zalo.me/${zalo}`} target="_blank" rel="noopener noreferrer" className="btn-secondary justify-center">
                    <Icon name="comment" /> <T vi="Nhắn Zalo" en="Message on Zalo" />
                  </a>
                )}
                <a href={dirHref} target="_blank" rel="noopener noreferrer" className="btn-secondary justify-center">
                  <Icon name="compass" /> <T vi="Chỉ đường" en="Directions" />
                </a>
              </div>
              {(v.websiteUrl || v.facebookUrl || (v.profile?.isPublic && v.profile.username)) && (
                <ul className="space-y-2 border-t border-stone-100 pt-4 text-sm">
                  {v.profile?.isPublic && (
                    <li>
                      <Link href={`/studio/${v.profile.username}`} className="font-semibold text-rose-600 hover:underline">
                        <Icon name="camera" /> <T vi="Xem portfolio trên Studio" en="View the Studio portfolio" /> →
                      </Link>
                    </li>
                  )}
                  {v.websiteUrl && (
                    <li>
                      <a href={v.websiteUrl} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-stone-700 hover:text-rose-600">
                        <Icon name="domain" /> {v.websiteUrl.replace(/^https:\/\/(www\.)?/, "")}
                      </a>
                    </li>
                  )}
                  {v.facebookUrl && (
                    <li>
                      <a href={v.facebookUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-stone-700 hover:text-rose-600">
                        <Icon name="link" /> Facebook
                      </a>
                    </li>
                  )}
                </ul>
              )}
            </div>

            {placeId && (
              <Suspense fallback={<div className="h-28 animate-pulse rounded-2xl bg-white/70" />}>
                <Rating placeId={placeId} mapsHref={mapsHref} />
              </Suspense>
            )}

            {!v.isClaimed && (
              <div className="rounded-3xl bg-gradient-to-br from-rose-50 to-orange-50 p-5 ring-1 ring-rose-100">
                <p className="font-semibold text-stone-900">
                  <T vi="Bạn là chủ đơn vị này?" en="Is this your business?" />
                </p>
                <p className="mt-1 text-sm leading-relaxed text-stone-600">
                  <T
                    vi="Nhận quản lý trang miễn phí để cập nhật bảng giá, nhận lịch hẹn và gắn chữ ký lên thiệp cưới của khách."
                    en="Claim this page for free to update your prices, take bookings and sign your clients' wedding invitations."
                  />
                </p>
                <Link href={`/dashboard/vendors/claim/${v.slug}`} className="btn-primary mt-4 w-full justify-center">
                  <T vi="Nhận quản lý trang" en="Claim this page" />
                </Link>
              </div>
            )}

            <p className="px-1 text-xs leading-relaxed text-stone-400">
              {v.isClaimed ? (
                <T vi="Thông tin do nhà cung cấp tự đăng và đã được duyệt." en="Posted by the vendor and approved." />
              ) : (
                <T vi="Thông tin được tổng hợp từ nguồn công khai, có thể chưa cập nhật." en="Compiled from public sources, may be out of date." />
              )}{" "}
              <T vi="Hãy trao đổi kỹ về giá, hợp đồng và lịch trước khi đặt cọc." en="Agree on the price, contract and schedule before paying a deposit." />
            </p>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
