export type SectionPhotoSlot = {
  photoId: string;
  /** Điểm giữ lại khi cắt ảnh vào khung, % theo chiều ngang / dọc (mặc định 50) */
  focalX?: number;
  focalY?: number;
  /** Độ phóng 1–3 quanh điểm trên (mặc định 1 = vừa khung) */
  zoom?: number;
  caption?: string;
};

/** Thông số căn ảnh vào khung */
export type PhotoFit = { focalX: number; focalY: number; zoom: number };

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;
const clamp = (n: unknown, lo: number, hi: number, d: number) => (typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d);

/** Đọc thông số căn ảnh của một ô (giá trị hỏng thì về mặc định) */
export function fitOf(slot: Partial<SectionPhotoSlot> | null | undefined): PhotoFit {
  return { focalX: clamp(slot?.focalX, 0, 100, 50), focalY: clamp(slot?.focalY, 0, 100, 50), zoom: clamp(slot?.zoom, ZOOM_MIN, ZOOM_MAX, 1) };
}

/**
 * Gắn thông số căn ảnh vào cuối URL ảnh dạng `#fit=x,y,zoom`. Phần # không gửi lên máy chủ nên ảnh vẫn tải như cũ;
 * `Photo` (src/templates/Heroes.tsx) đọc lại để cắt đúng như chủ thiệp đã chỉnh. Nhờ vậy ảnh bìa, ảnh chuyển cảnh,
 * chân dung… đi qua các bố cục chỉ nhận chuỗi URL mà không phải sửa từng bố cục.
 * Ảnh chưa chỉnh (50, 50, 1) giữ URL gốc để `SmartPhoto` tự căn như trước.
 */
export function withFit(url: string, fit: Partial<PhotoFit> | null | undefined) {
  const f = fitOf(fit);
  if (f.focalX === 50 && f.focalY === 50 && f.zoom === 1) return url;
  return `${url}#fit=${Math.round(f.focalX)},${Math.round(f.focalY)},${Math.round(f.zoom * 100) / 100}`;
}

/** Tách URL ảnh và thông số căn ảnh (nếu có) */
export function parseFit(src: string): { url: string; fit: PhotoFit | null } {
  const m = /#fit=([\d.]+),([\d.]+),([\d.]+)$/.exec(src);
  if (!m) return { url: src, fit: null };
  return { url: src.slice(0, m.index), fit: fitOf({ focalX: +m[1], focalY: +m[2], zoom: +m[3] }) };
}

export type SectionPhotosMap = Record<string, SectionPhotoSlot | SectionPhotoSlot[] | null | undefined>;

/**
 * Các chỗ ảnh cố định của một thiệp (ngoài ảnh riêng từng lễ `event:<i>` và album), theo thứ tự xuất hiện.
 * `step` là bước của form nơi ô ảnh này nằm; bảng "Tất cả ảnh trên thiệp" ở bước Album gom đủ 7 ô.
 */
export const FIXED_PHOTO_SLOTS = {
  hero: { vi: "Ảnh bìa đầu trang (Hero)", en: "Hero cover photo", step: "template" },
  invitation: { vi: "Ảnh khung Thiệp mời", en: "Invitation card photo", step: "template" },
  groomPortrait: { vi: "Ảnh chân dung Chú rể", en: "Groom portrait", step: "couple" },
  bridePortrait: { vi: "Ảnh chân dung Cô dâu", en: "Bride portrait", step: "couple" },
  couple: { vi: "Ảnh chung Cô dâu & Chú rể", en: "Couple feature photo", step: "couple" },
  countdown: { vi: "Ảnh nền Đếm ngược / Lễ cưới", en: "Countdown / Ceremony photo", step: "ceremony" },
  gift: { vi: "Ảnh mục Hộp quà mừng", en: "Gift box section photo", step: "gift" },
} as const;

export type FixedPhotoSlot = keyof typeof FIXED_PHOTO_SLOTS;

export type MinimalPhoto = {
  id: string;
  storageKey: string;
  width?: number;
  height?: number;
};

export function parseSectionPhotos(raw: unknown): SectionPhotosMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as SectionPhotosMap;
}

export function resolveSectionPhoto<T extends MinimalPhoto>(
  sectionPhotos: unknown,
  slotKey: string,
  photos: T[],
  fallbackPhoto?: T | null,
): { photo: T; focalX: number; focalY: number; zoom: number; caption?: string } | null {
  const map = parseSectionPhotos(sectionPhotos);
  const entry = map[slotKey];
  const slot = Array.isArray(entry) ? entry[0] : entry;

  if (slot?.photoId) {
    const found = photos.find((p) => p.id === slot.photoId);
    if (found) {
      return { photo: found, ...fitOf(slot), caption: slot.caption };
    }
  }

  const fb = fallbackPhoto ?? photos[0] ?? null;
  return fb ? { photo: fb, focalX: 50, focalY: 50, zoom: 1 } : null;
}

/** Lấy danh sách ảnh đã chọn & sắp xếp cho Album/Carousel; nếu chưa chọn riêng thì tự động lấy toàn bộ kho ảnh */
export function resolveSectionPhotoList<T extends MinimalPhoto>(
  sectionPhotos: unknown,
  slotKey: string,
  photos: T[],
): { items: { photo: T; focalX: number; focalY: number; caption?: string }[]; isCustom: boolean } {
  const map = parseSectionPhotos(sectionPhotos);
  const entry = map[slotKey];

  if (Array.isArray(entry)) {
    const byId = new Map(photos.map((p) => [p.id, p]));
    const items = entry
      .map((slot) => {
        const photo = slot?.photoId ? byId.get(slot.photoId) : undefined;
        if (!photo) return null;
        return {
          photo,
          focalX: typeof slot.focalX === "number" ? slot.focalX : 50,
          focalY: typeof slot.focalY === "number" ? slot.focalY : 50,
          caption: slot.caption,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    return { items, isCustom: true };
  }

  return {
    items: photos.map((photo) => ({ photo, focalX: 50, focalY: 50 })),
    isCustom: false,
  };
}
