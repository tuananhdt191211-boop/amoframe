import { Film } from "@/components/motion/Film";
import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { SiteFooter, SiteHeader, display } from "@/components/site/Brand";
import { mapsKey, openNow, placeRating, searchPlaces } from "@/lib/google-places";
import { pageMeta } from "@/lib/seo";
import { SITE_NAME } from "@/lib/site";
import {
  distanceKm,
  FOCUS,
  focusOf,
  inVietnam,
  isProvince,
  locationMatches,
  mapsSearchUrl,
  nearestProvince,
  province as findProvince,
  PROVINCES,
  RADII,
  type Focus,
} from "@/lib/vendors";
import { getPhotographerStudios, getVendors } from "@/lib/vendors-public";
import { AreaBar, AskInput } from "./AreaBar";
import { PlaceCard, StudioMini, VendorCardView } from "./Cards";
import { Icon } from "@/components/MenuIcon";
import { T } from "@/components/T";

// Đọc bộ lọc trên URL theo từng request; dữ liệu đã cache trong vendors-public.ts / google-places.ts
export const instant = false;

/**
 * Google: mỗi mục ở một tỉnh ("Studio chụp ảnh Đà Nẵng") là một trang riêng khi trên web đã có đơn vị ở đó;
 * mọi bộ lọc khác (vị trí, sao, bán kính, câu hỏi) chỉ về trang gốc để không thành trang trùng.
 */
export async function generateMetadata({ searchParams }: PageProps<"/vendors">): Promise<Metadata> {
  const f = parseFilters(await searchParams);
  const { focus, area } = f;
  const cats = focus.categories as readonly string[];
  if (area?.kind === "province" && (await getVendors(null)).some((v) => v.province === area.province.value && cats.includes(v.category)))
    return pageMeta({
      title: `${focus.label} cưới ở ${area.province.name}`.replace("cô dâu cưới", "cô dâu").replace("chú rể cưới", "chú rể"),
      description: `Danh sách ${focus.short} ở ${area.province.name}: ảnh mẫu, giá từ, địa chỉ, số điện thoại và chỉ đường. Gọi hoặc nhắn Zalo trực tiếp, không qua trung gian.`,
      path: `/vendors?${new URLSearchParams({ ...(focus.value !== FOCUS[0].value && { muc: focus.value }), tinh: area.province.value })}`,
    });
  return pageMeta({
    title: "Tìm studio chụp ảnh cưới, váy cưới, vest gần bạn",
    description: "Studio chụp ảnh cưới, tiệm váy cô dâu và vest chú rể theo tỉnh thành: ảnh mẫu, giá, giờ mở cửa, đánh giá Google Maps. Gọi và chỉ đường một chạm.",
    path: "/vendors",
  });
}

type At = { lat: number; lng: number };
type Province = (typeof PROVINCES)[number];
type Area = { kind: "near"; at: At; province: Province } | { kind: "province"; province: Province } | null;
type Sort = "gan" | "sao" | "nhieu";
type Filters = { focus: Focus; kind: Focus["kinds"][number]; area: Area; radius: number; sort: Sort; minStars: number; openOnly: boolean };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function parseArea(sp: Record<string, string | string[] | undefined>): Area {
  const lat = Number(one(sp.lat));
  const lng = Number(one(sp.lng));
  if (one(sp.lat) && one(sp.lng) && Number.isFinite(lat) && Number.isFinite(lng) && inVietnam(lat, lng)) {
    const at = { lat: Math.round(lat * 100) / 100, lng: Math.round(lng * 100) / 100 };
    return { kind: "near", at, province: nearestProvince(at) };
  }
  const tinh = one(sp.tinh);
  return isProvince(tinh) ? { kind: "province", province: findProvince(tinh)! } : null;
}

function parseFilters(sp: Record<string, string | string[] | undefined>): Filters {
  const focus = focusOf(one(sp.muc));
  const kind = focus.kinds.find((k) => k.value === one(sp.kieu)) ?? focus.kinds[0];
  const area = parseArea(sp);
  const r = Number(one(sp.r));
  const radius = (RADII as readonly number[]).includes(r) ? r : 10;
  const rawSort = one(sp.sx);
  const sort: Sort = rawSort === "sao" || rawSort === "nhieu" ? rawSort : area?.kind === "near" ? "gan" : "sao";
  const stars = Number(one(sp.sao));
  return { focus, kind, area, radius, sort, minStars: stars === 4 || stars === 4.5 ? stars : 0, openOnly: one(sp.mo) === "1" };
}

/** Tham số URL của bộ lọc (bỏ giá trị mặc định cho gọn link) */
function toParams(f: Filters, change: Partial<Filters> = {}): Record<string, string> {
  const n = { ...f, ...change };
  const q: Record<string, string> = {};
  if (n.focus.value !== FOCUS[0].value) q.muc = n.focus.value;
  if (n.kind.value) q.kieu = n.kind.value;
  if (n.area?.kind === "near") Object.assign(q, { lat: String(n.area.at.lat), lng: String(n.area.at.lng) });
  else if (n.area) q.tinh = n.area.province.value;
  if (n.area?.kind === "near" && n.radius !== 10) q.r = String(n.radius);
  if (n.sort !== (n.area?.kind === "near" ? "gan" : "sao")) q.sx = n.sort;
  if (n.minStars) q.sao = String(n.minStars);
  if (n.openOnly) q.mo = "1";
  return q;
}

const toHref = (q: Record<string, string>) => {
  const s = new URLSearchParams(q).toString();
  return s ? `/vendors?${s}` : "/vendors";
};

/** Điểm xếp hạng "đánh giá cao": kéo về 4,0 khi ít lượt đánh giá (5★ từ 3 người không vượt 4,8★ từ 500 người) */
const score = (rating: number | null, count: number) => ((rating ?? 0) * count + 4 * 20) / (count + 20);

export default async function VendorsPage({ searchParams }: PageProps<"/vendors">) {
  const sp = await searchParams;
  const f = parseFilters(sp);
  // Tìm bằng câu hỏi (/api/dich-vu-cuoi/tim): câu khách hỏi, cách đọc (AI hay từ khóa), có cần định vị không
  const hoi = one(sp.hoi)?.slice(0, 200) ?? "";
  const viaAi = one(sp.qua) === "ai";
  const aiFail = viaAi ? undefined : one(sp.ai);
  const { focus, kind, area } = f;
  const href = (change: Partial<Filters>) => toHref(toParams(f, change));
  const where = area?.kind === "near" ? `gần bạn` : area ? `ở ${area.province.name}` : "";
  const whereEn = area?.kind === "near" ? `near you` : area ? `in ${area.province.name}` : "";
  const key = JSON.stringify(toParams(f));
  const base = { ...toParams(f, { area: null }), ...(hoi && { hoi, qua: viaAi ? "ai" : "tu-khoa" }) };

  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="dich-vu-cuoi" />

      <section className="app-hero relative mx-auto w-full max-w-6xl px-5 pb-6 pt-12 sm:pt-16">
        <div className="mo-hero">
        <div>
        <h1 className={`${display.className} text-[2.3rem] leading-[1.08] sm:text-[3.4rem]`}>
          <T
            vi={
              <>
                Studio, váy cưới & vest, ngay gần bạn
              </>
            }
            en={
              <>
                Studios, dresses & suits, right near you
              </>
            }
          />
        </h1>
        <p className="mt-4 max-w-xl leading-relaxed text-stone-600">
          <T
            vi="Xem khoảng cách, giờ mở cửa và đánh giá thật trên Google Maps. Gọi, chỉ đường hoặc xem portfolio chỉ với một chạm."
            en="See distance, opening hours and real Google Maps reviews. Call, get directions or view a portfolio in one tap."
          />
        </p>

        <AskBox hoi={hoi} viaAi={viaAi} aiFail={aiFail} at={area?.kind === "near" ? area.at : null} />
        </div>
        <Film id="nhan-do" className="mo-hero-film max-lg:hidden" eager />
        </div>

        {/* Ba mảng chính */}
        <div className="mt-7 grid max-w-2xl grid-cols-3 gap-2 sm:gap-3">
          {FOCUS.map((x) => (
            <Link
              key={x.value}
              href={href({ focus: x, kind: x.kinds[0] })}
              scroll={false}
              aria-current={x.value === focus.value ? "page" : undefined}
              className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-4 text-center text-sm font-semibold transition sm:text-base ${
                x.value === focus.value
                  ? "border-stone-900 bg-stone-900 text-white"
                  : "border-stone-200 bg-white text-stone-700 hover:border-rose-300"
              }`}
            >
              <span className="text-3xl" aria-hidden>
                <Icon name={x.icon} />
              </span>
              <T vi={x.label} en={x.en} />
            </Link>
          ))}
        </div>

        <div className="mt-6">
          <AreaBar
            base={base}
            provinceValue={area?.kind === "province" ? area.province.value : ""}
            near={area?.kind === "near"}
            nearProvince={area?.kind === "near" ? area.province.name : null}
            autoLocate={!area && one(sp.gan) === "1"}
          />
        </div>
      </section>

      <FilterBar f={f} href={href} />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-12 px-5 pb-20 pt-8">
        {area ? (
          <>
            <Suspense key={`v${key}`} fallback={null}>
              <Listed f={f} />
            </Suspense>
            {focus.value === "studio" && (
              <Suspense key={`s${key}`} fallback={null}>
                <Photographers area={area} />
              </Suspense>
            )}
            <Suspense key={`g${key}`} fallback={<GridSkeleton />}>
              <Nearby f={f} title={<T vi={`${kind.value ? kind.label : focus.label} ${where}`} en={`${kind.value ? kind.en : focus.en} ${whereEn}`} />} />
            </Suspense>
          </>
        ) : (
          // Chưa chọn khu vực: xem ngay các đơn vị đã có trên web; chưa có ai thì mời chọn khu vực
          <Suspense key={`v${key}`} fallback={<GridSkeleton />}>
            <Listed f={f} empty={<PickArea focus={focus} />} />
          </Suspense>
        )}
        <JoinCta />
      </main>
      <SiteFooter />
    </div>
  );
}

/**
 * Ô tìm bằng câu hỏi: form GET tới /api/dich-vu-cuoi/tim, nơi câu hỏi được đọc thành bộ lọc (AI nếu admin bật,
 * không thì từ khóa) rồi chuyển về trang này. Đang xem "Gần tôi" thì gửi kèm tọa độ để giữ vị trí.
 */
const AI_FAIL: Record<string, [string, string]> = {
  "gioi-han": ["Bạn tìm hơi nhanh nên lần này AI nghỉ, ", "You searched a bit fast so the AI skipped this one; "],
  "het-luot": ["AI đang hết lượt miễn phí, ", "The AI is out of free requests; "],
  loi: ["AI tạm thời không trả lời, ", "The AI is not answering right now; "],
};

function AskBox({ hoi, viaAi, aiFail, at }: { hoi: string; viaAi: boolean; aiFail?: string; at: At | null }) {
  return (
    <div className="mt-7 max-w-2xl">
      <form action="/api/dich-vu-cuoi/tim" method="get" role="search" className="flex items-center gap-2 rounded-lg border border-stone-300 bg-white p-1.5 pl-4 focus-within:border-rose-300">
        <span aria-hidden><Icon name="search" /></span>
        <AskInput defaultValue={hoi} />
        {at && (
          <>
            <input type="hidden" name="lat" value={at.lat} />
            <input type="hidden" name="lng" value={at.lng} />
          </>
        )}
        <button className="btn-primary shrink-0 px-5 py-2 text-sm">
          <T vi="Tìm" en="Search" />
        </button>
      </form>
      {hoi && (
        <p className="mt-2 px-4 text-xs text-stone-500">
          {viaAi ? (
            <T vi="AI đã đọc câu hỏi và chọn sẵn bộ lọc bên dưới" en="The AI read your question and set the filters below" />
          ) : aiFail && AI_FAIL[aiFail] ? (
            <T vi={`${AI_FAIL[aiFail][0]}đã chọn bộ lọc theo từ khóa trong câu hỏi`} en={`${AI_FAIL[aiFail][1]}filters were set from the keywords in your question`} />
          ) : (
            <T vi="Đã chọn bộ lọc theo từ khóa trong câu hỏi" en="Filters were set from the keywords in your question" />
          )}
          <T vi=", bạn chỉnh lại nếu chưa đúng" en=", adjust them if needed" /> ·{" "}
          <Link href="/vendors" className="font-semibold text-rose-600 hover:underline">
            <T vi="Xóa tìm kiếm" en="Clear search" />
          </Link>
        </p>
      )}
    </div>
  );
}

const chip = "br-chip shrink-0 !py-1.5 !text-xs sm:!text-sm";

function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="shrink-0 text-xs font-semibold text-stone-400">{label}</span>
      <div className="-mr-5 flex gap-1.5 overflow-x-auto pb-1 pr-5 [scrollbar-width:none]">{children}</div>
    </div>
  );
}

/** Kiểu con + bán kính + sắp xếp + sao + đang mở cửa: chip link, giữ nguyên các lựa chọn khác */
function FilterBar({ f, href }: { f: Filters; href: (c: Partial<Filters>) => string }) {
  const near = f.area?.kind === "near";
  return (
    <nav aria-label="Bộ lọc · Filters" className="mx-auto w-full max-w-6xl space-y-2.5 px-5">
      <Row label={<T vi="Kiểu" en="Type" />}>
        {f.focus.kinds.map((k) => (
          <Link key={k.value || "all"} href={href({ kind: k })} scroll={false} aria-current={k.value === f.kind.value ? "page" : undefined} className={chip}>
            <T vi={k.label} en={k.en} />
          </Link>
        ))}
      </Row>
      {f.area && (
        <div className="flex flex-wrap gap-x-6 gap-y-2.5">
          {near && (
            <Row label={<T vi="Trong vòng" en="Within" />}>
              {RADII.map((r) => (
                <Link key={r} href={href({ radius: r })} scroll={false} aria-current={r === f.radius ? "page" : undefined} className={chip}>
                  {r} km
                </Link>
              ))}
            </Row>
          )}
          <Row label={<T vi="Xếp theo" en="Sort by" />}>
            {(
              [
                near && ["gan", <T key="g" vi="Gần nhất" en="Nearest" />],
                ["sao", <T key="s" vi="Đánh giá cao" en="Top rated" />],
                ["nhieu", <T key="n" vi="Nhiều đánh giá" en="Most reviews" />],
              ].filter(Boolean) as [Sort, ReactNode][]
            ).map(([v, l]) => (
              <Link key={v} href={href({ sort: v })} scroll={false} aria-current={v === f.sort ? "page" : undefined} className={chip}>
                {l}
              </Link>
            ))}
          </Row>
          <Row label={<T vi="Lọc" en="Filter" />}>
            {[4, 4.5].map((s) => (
              <Link key={s} href={href({ minStars: f.minStars === s ? 0 : s })} scroll={false} aria-current={f.minStars === s ? "page" : undefined} className={chip}>
                <Icon name="star" className="fill-current" /> {s.toLocaleString("vi-VN")}+
              </Link>
            ))}
            <Link href={href({ openOnly: !f.openOnly })} scroll={false} aria-current={f.openOnly ? "page" : undefined} className={chip}>
              <T vi="Đang mở cửa" en="Open now" />
            </Link>
          </Row>
        </div>
      )}
    </nav>
  );
}

function GridSkeleton() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="h-80 animate-pulse rounded-3xl bg-white/70" />
      ))}
    </div>
  );
}

function SectionHead({ title, note, children }: { title: ReactNode; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className={`${display.className} text-3xl text-stone-900 sm:text-4xl`}>{title}</h2>
        {note && <p className="mt-1 text-sm text-stone-500">{note}</p>}
      </div>
      {children}
    </div>
  );
}

function PickArea({ focus }: { focus: Focus }) {
  return (
    <div className="rounded-3xl border border-dashed border-rose-200 bg-white/70 p-8 text-center">
      <p className="text-4xl" aria-hidden>
        <Icon name="pin" />
      </p>
      <p className="mt-3 text-lg font-semibold text-stone-800">
        <T vi={`Bấm “Gần tôi” để xem ${focus.short} quanh bạn`} en={`Tap “Near me” to see ${focus.shortEn} around you`} />
      </p>
      <p className="mt-1 text-sm text-stone-500">
        <T
          vi="Hoặc chọn tỉnh/thành ở trên. Vị trí chỉ dùng để tính khoảng cách, không lưu lại."
          en="Or choose a province above. Your location is only used to work out distances and is not stored."
        />
      </p>
    </div>
  );
}

const inFocus = (f: Filters) => (f.kind as { categories?: readonly string[] }).categories ?? (f.focus.categories as readonly string[]);

/** Nhà cung cấp đã đăng ký và được duyệt trên web: luôn xếp trước kết quả Google */
async function Listed({ f, empty = null }: { f: Filters; empty?: ReactNode }) {
  const { area } = f;
  const cats = inFocus(f);
  const all = (await getVendors(null)).filter((v) => cats.includes(v.category));
  const list = all
    .map((v) => ({ v, km: area?.kind === "near" && v.lat != null && v.lng != null ? distanceKm(area.at, { lat: v.lat, lng: v.lng }) : null }))
    .filter(({ v, km }) =>
      !area ? true : area.kind === "near" ? (km !== null ? km <= f.radius : v.province === area.province.value) : v.province === area.province.value,
    )
    // Trang chính chủ quản lý trước, rồi theo khoảng cách
    .sort((a, b) => Number(b.v.isClaimed) - Number(a.v.isClaimed) || (a.km ?? Infinity) - (b.km ?? Infinity))
    .slice(0, 36);
  if (!list.length) return empty;
  const ratings = await Promise.all(list.map(({ v }) => placeRating(v.googlePlaceId)));
  return (
    <section>
      <SectionHead
        title={area ? <T vi={`Trên ${SITE_NAME}`} en={`On ${SITE_NAME}`} /> : <T vi={`${f.focus.label} trên cả nước`} en={`${f.focus.en} across Vietnam`} />}
        note={
          <T
            vi="Trang có huy hiệu ✓ Đã xác thực do chính chủ quản lý: ảnh mẫu, bảng giá và liên hệ trực tiếp"
            en="Pages with the ✓ Verified badge are run by the business itself: sample photos, prices and direct contact"
          />
        }
      />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {list.map(({ v, km }, i) => (
          <VendorCardView key={v.id} v={v} km={km} rating={ratings[i]} />
        ))}
      </div>
    </section>
  );
}

/** Nhiếp ảnh gia có portfolio trên web (khớp khu vực theo ô "Khu vực" của Studio) */
async function Photographers({ area }: { area: NonNullable<Area> }) {
  const list = (await getPhotographerStudios()).filter((s) => locationMatches(s.location, area.province.value)).slice(0, 16);
  if (!list.length) return null;
  return (
    <section>
      <SectionHead
        title={<T vi={`Nhiếp ảnh gia ở ${area.province.name}`} en={`Photographers in ${area.province.name}`} />}
        note={<T vi="Xem portfolio, album mẫu và đặt lịch trực tiếp với thợ" en="See portfolios and sample albums, and book the photographer directly" />}
      >
        <Link href="/explore" className="text-sm font-semibold text-rose-600 hover:underline">
          <T vi="Khám phá thêm" en="Explore more" /> <Icon name="arrowRight" />
        </Link>
      </SectionHead>
      <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:thin]">
        {list.map((s) => (
          <StudioMini key={s.id} s={s} />
        ))}
      </div>
    </section>
  );
}

/** Quanh khách trên Google Maps: lọc bán kính / sao / đang mở, xếp theo lựa chọn */
async function Nearby({ f, title }: { f: Filters; title: ReactNode }) {
  const area = f.area!;
  const center = area.kind === "near" ? area.at : area.province;
  const query = area.kind === "near" ? f.kind.google : `${f.kind.google} ${area.province.name}`;
  const mapLink = `https://www.google.com/maps/search/${encodeURIComponent(f.kind.google)}/@${center.lat},${center.lng},${area.kind === "near" ? 14 : 12}z`;

  if (!(await mapsKey())) {
    // "Gần tôi": tìm quanh tọa độ của khách; theo tỉnh: thêm tên tỉnh vào câu tìm
    const embedQuery = area.kind === "near" ? `${f.kind.google} near ${center.lat},${center.lng}` : query;
    return (
      <section>
        <SectionHead title={title} />
        {/* Bản đồ nhúng miễn phí (không cần khóa API): kết quả tìm của Google quanh khu vực đang xem */}
        <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-stone-200/70">
          <iframe
            title={`Google Maps: ${f.focus.short}`}
            src={`https://maps.google.com/maps?q=${encodeURIComponent(embedQuery)}&z=${area.kind === "near" ? 14 : 12}&hl=vi&output=embed`}
            className="block h-[26rem] w-full border-0 sm:h-[32rem]"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
            <p className="text-sm text-stone-500">
              <T
                vi="Bấm vào ghim để xem đánh giá, giờ mở cửa và số điện thoại. Nguồn: Google Maps."
                en="Tap a pin to see reviews, opening hours and phone number. Source: Google Maps."
              />
            </p>
            <a href={mapLink} target="_blank" rel="noopener noreferrer" className="btn-primary px-5 py-2 text-sm">
              <Icon name="map" /> <T vi="Mở bản đồ lớn" en="Open the full map" />
            </a>
          </div>
        </div>
      </section>
    );
  }

  const [places, listed] = await Promise.all([searchPlaces(query, center, area.kind === "near" ? f.radius : 30), getVendors(null)]);
  // Bỏ các nơi đã có trang trên web (chủ gắn Google, hoặc dữ liệu nhập sẵn cùng place_id) để không hiện hai thẻ
  const known = new Set(listed.flatMap((v) => [v.googlePlaceId, v.externalPlaceId]).filter(Boolean));
  const now = new Date();
  const rows = places
    .filter((p) => !known.has(p.id))
    .map((p) => ({ p, km: p.lat != null && p.lng != null ? distanceKm(center, { lat: p.lat, lng: p.lng }) : null, open: openNow(p.periods, now) }))
    .filter(({ km }) => area.kind !== "near" || km === null || km <= f.radius);
  const shown = rows
    .filter(({ p }) => !f.minStars || (p.rating ?? 0) >= f.minStars)
    .filter(({ open }) => !f.openOnly || open === true)
    .sort((a, b) =>
      f.sort === "gan" ? (a.km ?? Infinity) - (b.km ?? Infinity) : f.sort === "nhieu" ? b.p.count - a.p.count : score(b.p.rating, b.p.count) - score(a.p.rating, a.p.count),
    );

  return (
    <section>
      <SectionHead
        title={title}
        note={
          <>
            <T
              vi={`${shown.length} kết quả ${area.kind === "near" ? `trong ${f.radius} km ` : ""}· nguồn Google Maps`}
              en={`${shown.length} results ${area.kind === "near" ? `within ${f.radius} km ` : ""}· source Google Maps`}
            />
          </>
        }
      >
        <a href={mapLink} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-rose-600 hover:underline">
          <Icon name="map" /> <T vi="Xem trên bản đồ" en="View on the map" /> <Icon name="external" />
        </a>
      </SectionHead>
      {shown.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map(({ p, km, open }) => (
            <PlaceCard key={p.id} p={p} km={area.kind === "near" ? km : null} open={open} icon={f.focus.icon} />
          ))}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-stone-200 bg-white/70 p-8 text-center text-sm text-stone-500">
          {rows.length ? (
            <T vi="Không có nơi nào khớp bộ lọc. Thử bỏ bớt điều kiện, hoặc" en="Nothing matches these filters. Try removing some, or" />
          ) : (
            <T vi="Chưa tìm thấy địa điểm nào. Thử nới rộng bán kính hoặc đổi kiểu, hoặc" en="No places found yet. Try a wider radius or another type, or" />
          )}{" "}
          <a href={mapLink} target="_blank" rel="noopener noreferrer" className="font-semibold text-rose-600 hover:underline">
            <T vi="mở Google Maps" en="open Google Maps" />
          </a>
          .
        </div>
      )}
      <p className="mt-4 text-xs text-stone-400">
        <T
          vi={`Dữ liệu địa điểm, ảnh và đánh giá © Google Maps. ${SITE_NAME} không xác minh các địa điểm này; hãy xem kỹ đánh giá và hỏi giá trước khi đặt.`}
          en={`Place data, photos and reviews © Google Maps. ${SITE_NAME} does not verify these places; read the reviews and ask for prices before booking.`}
        />{" "}
        <a href={mapsSearchUrl(f.kind.google)} target="_blank" rel="noopener noreferrer" className="hover:underline">
          <T vi="Tìm thêm trên Google Maps" en="Find more on Google Maps" />
        </a>
      </p>
    </section>
  );
}

function JoinCta() {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-[#a5122d] p-8 text-white sm:p-12">
      <h2 className={`${display.className} max-w-xl text-3xl leading-tight sm:text-4xl`}>
        <T vi="Bạn có studio, tiệm váy cưới hay tiệm vest?" en="Do you run a studio, bridal shop or suit shop?" />
      </h2>
      <p className="mt-3 max-w-xl text-white/90">
        <T
          vi="Đăng trang giới thiệu miễn phí với ảnh mẫu và bảng giá, gắn sao Google Maps, và luôn được xếp trên cùng khi các cặp đôi quanh bạn tìm kiếm."
          en="Post a free page with sample photos and prices, show your Google Maps stars, and always appear first when couples near you search."
        />
      </p>
      <Link href="/dashboard/vendors/new" className="mt-6 inline-flex rounded-lg bg-white px-6 py-3 text-sm font-semibold text-stone-900 transition hover:bg-rose-50">
        <T vi="Đăng ký miễn phí" en="Register for free" /> <Icon name="arrowRight" />
      </Link>
    </section>
  );
}
