/* eslint-disable @next/next/no-img-element -- ảnh nhà cung cấp đã nén sẵn khi tải lên, phát qua /media */
import Link from "next/link";
import type { GooglePlace, GoogleRating } from "@/lib/google-places";
import { studioProfileImageUrl } from "@/lib/studio-tags";
import { formatKm, formatPrice, mapsSearchUrl, provinceName, vendorCategory, vendorImageUrl } from "@/lib/vendors";
import { PlacePhoto } from "./PlacePhoto";
import type { VendorCard } from "@/lib/vendors-public";
import { Icon, type IconName } from "@/components/MenuIcon";
import { T } from "@/components/T";

/** Sao đánh giá: 5 sao tô theo phần trăm */
export function Stars({ value, className = "" }: { value: number; className?: string }) {
  return (
    <span className={`relative inline-block leading-none tracking-[0.08em] ${className}`} aria-label={`${value.toFixed(1)} / 5 ★`}>
      <span className="text-stone-300">★★★★★</span>
      <span className="absolute inset-0 overflow-hidden whitespace-nowrap text-amber-400" style={{ width: `${(value / 5) * 100}%` }}>
        ★★★★★
      </span>
    </span>
  );
}

/** "4,8 ★★★★★ (1.234) · Google" — luôn ghi nguồn Google Maps */
export function GoogleScore({ rating, count, size = "sm" }: { rating: number; count: number; size?: "sm" | "lg" }) {
  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${size === "lg" ? "text-base" : "text-xs"}`}>
      <b className="text-stone-900">{rating.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b>
      <Stars value={rating} />
      <span className="text-stone-500">({count.toLocaleString("vi-VN")})</span>
      <span className="text-[11px] font-medium text-stone-400">· Google Maps</span>
    </span>
  );
}

export function VendorCardView({ v, rating, km }: { v: VendorCard; rating: GoogleRating | null; km: number | null }) {
  const cat = vendorCategory(v.category);
  const cover = v.images[0]?.key;
  return (
    <Link
      href={`/vendors/${v.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-gradient-to-br from-rose-100 via-pink-50 to-amber-100">
        {cover ? (
          <img src={vendorImageUrl(cover, "sm")} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        ) : (
          <span className="flex h-full items-center justify-center text-5xl" aria-hidden>
            {cat && <Icon name={cat.icon} />}
          </span>
        )}
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-rose-600 shadow-sm backdrop-blur">
          {cat && <Icon name={cat.icon} />} {cat && <T vi={cat.label} en={cat.en} />}
        </span>
        {km !== null && (
          <span className="absolute right-3 top-3 rounded-full bg-stone-900/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
            <Icon name="pin" /> {formatKm(km)}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-semibold leading-snug text-stone-900 transition group-hover:text-rose-600">{v.name}</h3>
        {v.isClaimed && <p className="mt-1 text-[11px] font-semibold text-emerald-700">
            ✓ <T vi="Đã xác thực" en="Verified" />
          </p>}
        {v.tagline && <p className="mt-1 line-clamp-2 text-sm text-stone-500">{v.tagline}</p>}
        <div className="mt-auto space-y-1.5 pt-3">
          {rating?.rating != null && <GoogleScore rating={rating.rating} count={rating.count} />}
          <p className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
            <span className="truncate">{v.address ? v.address : provinceName(v.province)}</span>
            {v.priceFrom != null && <span className="shrink-0 font-semibold text-stone-700">
                <T vi={`Từ ${formatPrice(v.priceFrom)}`} en={`From ${formatPrice(v.priceFrom, "en")}`} />
              </span>}
          </p>
        </div>
      </div>
    </Link>
  );
}

/** Địa điểm Google Maps: ảnh, sao, khoảng cách, giờ mở cửa và các nút liên hệ nhanh */
export function PlaceCard({ p, km, open, icon }: { p: GooglePlace; km: number | null; open: boolean | null; icon: IconName }) {
  const maps = p.mapsUri ?? mapsSearchUrl(p.name, p.id);
  const dir = `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", destination: p.name, destination_place_id: p.id })}`;
  const tel = p.phone?.replace(/[^\d+]/g, "");
  const btn = "inline-flex flex-1 items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-semibold transition";
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm transition hover:shadow-lg">
      <a href={maps} target="_blank" rel="noopener noreferrer nofollow" className="relative block aspect-[4/3] overflow-hidden bg-stone-100">
        <PlacePhoto name={p.photo?.name ?? null} icon={icon} />
        {km !== null && (
          <span className="absolute right-3 top-3 rounded-full bg-stone-900/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur"><Icon name="pin" /> {formatKm(km)}</span>
        )}
        {open !== null && (
          <span
            className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur ${open ? "bg-emerald-500/90 text-white" : "bg-white/90 text-stone-600"}`}
          >
            {open ? <T vi="Đang mở cửa" en="Open now" /> : <T vi="Đã đóng cửa" en="Closed" />}
          </span>
        )}
      </a>
      {p.photo?.author && (
        <p className="truncate px-4 pt-1.5 text-[10px] text-stone-400">
          <T vi="Ảnh:" en="Photo:" />{" "}
          {p.photo.authorUri ? (
            <a href={p.photo.authorUri} target="_blank" rel="noopener noreferrer nofollow" className="hover:underline">
              {p.photo.author}
            </a>
          ) : (
            p.photo.author
          )}{" "}
          · Google Maps
        </p>
      )}
      <div className="flex flex-1 flex-col p-4 pt-2">
        <a href={maps} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold leading-snug text-stone-900 hover:text-rose-600">
          {p.name}
        </a>
        <div className="mt-1.5">
          {p.rating != null ? <GoogleScore rating={p.rating} count={p.count} /> : <span className="text-xs text-stone-400">
              <T vi="Chưa có đánh giá trên Google Maps" en="No Google Maps reviews yet" />
            </span>}
        </div>
        <p className="mt-1.5 line-clamp-2 text-xs text-stone-500">{p.address}</p>
        <div className="mt-auto flex gap-1.5 pt-4">
          {tel && (
            <a href={`tel:${tel}`} className={`${btn} bg-rose-500 text-white hover:bg-rose-600`}>
              <Icon name="call" /> <T vi="Gọi" en="Call" />
            </a>
          )}
          <a href={dir} target="_blank" rel="noopener noreferrer nofollow" className={`${btn} bg-stone-100 text-stone-800 hover:bg-stone-200`}>
            <Icon name="compass" /> <T vi="Chỉ đường" en="Directions" />
          </a>
          {p.website && (
            <a href={p.website} target="_blank" rel="noopener noreferrer nofollow" className={`${btn} bg-stone-100 text-stone-800 hover:bg-stone-200`}>
              <Icon name="domain" /> Web
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

type StudioLite = { id: string; username: string; displayName: string; avatarKey: string | null; location: string | null; _count: { followers: number } };

/** Studio nhiếp ảnh trên web: avatar tròn + tên + khu vực, dẫn tới trang portfolio */
export function StudioMini({ s }: { s: StudioLite }) {
  const avatar = studioProfileImageUrl(s.id, "avatar", s.avatarKey);
  return (
    <Link
      href={`/studio/${s.username}`}
      className="flex w-56 shrink-0 items-center gap-3 rounded-2xl border border-stone-200 bg-white p-3 transition hover:border-rose-200 hover:shadow-md"
    >
      {avatar ? (
        <img src={avatar} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-400 to-orange-300 text-lg font-bold text-white">
          {s.displayName.trim()[0]?.toUpperCase()}
        </span>
      )}
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-stone-900">{s.displayName}</span>
        <span className="block truncate text-xs text-stone-500">{s.location || <T vi="Nhiếp ảnh gia" en="Photographer" />}</span>
        <span className="block text-[11px] text-stone-400">{s._count.followers} <T vi="người theo dõi" en="followers" /></span>
      </span>
    </Link>
  );
}
