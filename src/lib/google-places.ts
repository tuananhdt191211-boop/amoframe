import "server-only";
import { cacheLife } from "next/cache";
import { getSettings } from "./settings";

/**
 * Google Places API (New), gọi từ server bằng khóa admin nhập ở /admin/settings (GOOGLE_MAPS_API_KEY).
 * Chưa có khóa: mọi hàm trả về null / [] và giao diện ẩn phần Google.
 *
 * Chi phí: Places tính tiền theo lượt và theo nhóm trường (rating/userRatingCount thuộc nhóm "Enterprise"),
 * có hạn mức miễn phí mỗi tháng. Kết quả được cache tạm vài ngày ("use cache", khóa API nằm trong khóa cache)
 * để mỗi địa điểm / mỗi vùng tìm kiếm chỉ tốn vài lượt mỗi tháng. Lỗi thì ném ra (không bị cache) và nơi gọi bắt.
 * Mọi chỗ hiện dữ liệu Google phải ghi nguồn "Google Maps" và có link mở địa điểm trên Google Maps.
 */

const BASE = "https://places.googleapis.com/v1";
/** Cache tạm: dùng lại trong 3 ngày, sau 7 ngày bỏ hẳn */
const LIFE = { stale: 3600, revalidate: 3 * 86_400, expire: 7 * 86_400 };

export type GoogleRating = { rating: number | null; count: number; mapsUri: string | null };
export type GooglePlace = {
  id: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  rating: number | null;
  count: number;
  mapsUri: string | null;
  phone: string | null;
  website: string | null;
  /** Giờ mở cửa hằng tuần (Google), tính "đang mở" bằng openNow() lúc hiển thị */
  periods: Period[] | null;
  /** Ảnh đầu tiên: tên ảnh để lấy qua /api/dich-vu-cuoi/anh-google, kèm tác giả (Google bắt buộc ghi) */
  photo: { name: string; author: string | null; authorUri: string | null } | null;
};

type Point = { day: number; hour: number; minute: number };
export type Period = { open?: Point; close?: Point };

type RawPlace = {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  nationalPhoneNumber?: string;
  websiteUri?: string;
  regularOpeningHours?: { periods?: Period[] };
  photos?: { name?: string; authorAttributions?: { displayName?: string; uri?: string }[] }[];
};

export async function mapsKey() {
  return (await getSettings()).GOOGLE_MAPS_API_KEY || null;
}

const PLACE_ID_RE = /^[A-Za-z0-9_-]{10,300}$/;
export const isPlaceId = (v: string) => PLACE_ID_RE.test(v);

async function call(key: string, path: string, fieldMask: string, body?: object) {
  const res = await fetch(`${BASE}${path}`, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": fieldMask },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Google Places ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

function toPlace(p: RawPlace): GooglePlace | null {
  if (!p.id || !p.displayName?.text) return null;
  return {
    id: p.id,
    name: p.displayName.text,
    address: p.formattedAddress ?? "",
    lat: p.location?.latitude ?? null,
    lng: p.location?.longitude ?? null,
    rating: typeof p.rating === "number" ? p.rating : null,
    count: p.userRatingCount ?? 0,
    mapsUri: p.googleMapsUri ?? null,
    phone: p.nationalPhoneNumber ?? null,
    website: p.websiteUri?.startsWith("http") ? p.websiteUri : null,
    periods: p.regularOpeningHours?.periods?.length ? p.regularOpeningHours.periods : null,
    photo:
      p.photos?.[0]?.name && PHOTO_NAME_RE.test(p.photos[0].name)
        ? { name: p.photos[0].name, author: p.photos[0].authorAttributions?.[0]?.displayName ?? null, authorUri: p.photos[0].authorAttributions?.[0]?.uri ?? null }
        : null,
  };
}

/** Tên ảnh Google: places/{placeId}/photos/{photoRef} */
export const PHOTO_NAME_RE = /^places\/[A-Za-z0-9_-]{10,300}\/photos\/[A-Za-z0-9_-]{10,1000}$/;

/**
 * Địa điểm có đang mở cửa lúc `now` không, theo giờ Việt Nam. null = Google không có giờ mở cửa.
 * Tính lúc hiển thị (không cache) vì kết quả tìm kiếm được cache nhiều ngày.
 */
export function openNow(periods: Period[] | null, now = new Date()): boolean | null {
  if (!periods?.length) return null;
  const WEEK = 7 * 1440;
  const vn = new Date(now.getTime() + 7 * 3_600_000);
  const t = vn.getUTCDay() * 1440 + vn.getUTCHours() * 60 + vn.getUTCMinutes();
  const at = (p: Point) => p.day * 1440 + (p.hour ?? 0) * 60 + (p.minute ?? 0);
  for (const p of periods) {
    if (!p.open) continue;
    if (!p.close) return true; // mở 24/7
    const o = at(p.open);
    let c = at(p.close);
    if (c <= o) c += WEEK; // khoảng vắt qua cuối tuần (tối Thứ Bảy → sáng Chủ Nhật)
    if ((t >= o && t < c) || (t + WEEK >= o && t + WEEK < c)) return true;
  }
  return false;
}

async function cachedPhotoUri(key: string, name: string): Promise<string | null> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 86_400, expire: 2 * 86_400 });
  const res = await fetch(`${BASE}/${name}/media?maxWidthPx=640&skipHttpRedirect=true`, {
    headers: { "X-Goog-Api-Key": key },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Google photo ${res.status}`);
  const uri = ((await res.json()) as { photoUri?: string }).photoUri;
  return uri?.startsWith("https://") ? uri : null;
}

/** Link ảnh thật (googleusercontent) của một ảnh địa điểm; null nếu chưa có khóa hoặc lỗi */
export async function placePhotoUri(name: string) {
  if (!PHOTO_NAME_RE.test(name)) return null;
  const key = await mapsKey();
  if (!key) return null;
  try {
    return await cachedPhotoUri(key, name);
  } catch (err) {
    console.error("placePhotoUri:", err);
    return null;
  }
}

async function cachedRating(key: string, placeId: string): Promise<GoogleRating> {
  "use cache";
  cacheLife(LIFE);
  const p = (await call(key, `/places/${encodeURIComponent(placeId)}?languageCode=vi`, "rating,userRatingCount,googleMapsUri")) as RawPlace;
  return { rating: typeof p.rating === "number" ? p.rating : null, count: p.userRatingCount ?? 0, mapsUri: p.googleMapsUri ?? null };
}

/** Sao và số đánh giá Google của một địa điểm đã gắn với nhà cung cấp; null nếu chưa có khóa hoặc lỗi */
export async function placeRating(placeId: string | null | undefined): Promise<GoogleRating | null> {
  if (!placeId || !isPlaceId(placeId)) return null;
  const key = await mapsKey();
  if (!key) return null;
  try {
    return await cachedRating(key, placeId);
  } catch (err) {
    console.error("placeRating:", err);
    return null;
  }
}

async function cachedSearch(key: string, query: string, lat: number, lng: number, radiusM: number): Promise<GooglePlace[]> {
  "use cache";
  cacheLife(LIFE);
  const data = (await call(
    key,
    "/places:searchText",
    // Cùng nhóm giá Enterprise với rating: thêm điện thoại, website, giờ mở cửa, ảnh không tốn thêm lượt tìm
    "places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.googleMapsUri,places.nationalPhoneNumber,places.websiteUri,places.regularOpeningHours.periods,places.photos",
    {
      textQuery: query,
      languageCode: "vi",
      regionCode: "VN",
      pageSize: 20,
      locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: radiusM } },
    },
  )) as { places?: RawPlace[] };
  return (data.places ?? []).flatMap((p) => toPlace(p) ?? []);
}

/**
 * Gợi ý từ Google Maps quanh một điểm (định vị của khách hoặc trung tâm tỉnh).
 * Tọa độ được làm tròn ~5km để các khách ở gần nhau dùng chung một kết quả cache.
 */
export async function searchPlaces(query: string, at: { lat: number; lng: number }, radiusKm: number): Promise<GooglePlace[]> {
  const key = await mapsKey();
  if (!key) return [];
  const round = (n: number) => Math.round(n * 20) / 20;
  try {
    return await cachedSearch(key, query, round(at.lat), round(at.lng), Math.min(50_000, Math.round(radiusKm * 1000)));
  } catch (err) {
    console.error("searchPlaces:", err);
    return [];
  }
}

/** Tìm địa điểm để nhà cung cấp gắn trang của mình (form đăng ký); không cache, server action tự giới hạn tần suất */
export async function findPlacesForForm(query: string, near?: { lat: number; lng: number }): Promise<GooglePlace[]> {
  const key = await mapsKey();
  if (!key) return [];
  const data = (await call(key, "/places:searchText", "places.id,places.displayName,places.formattedAddress,places.location", {
    textQuery: query,
    languageCode: "vi",
    regionCode: "VN",
    pageSize: 6,
    ...(near && { locationBias: { circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 50_000 } } }),
  })) as { places?: RawPlace[] };
  return (data.places ?? []).flatMap((p) => toPlace(p) ?? []);
}
