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

/** Tách URL ảnh, thông số căn ảnh và tên ô (nếu có) */
export function parseFit(src: string): { url: string; fit: PhotoFit | null; slot: string | null } {
  const hash = src.indexOf("#");
  if (hash < 0) return { url: src, fit: null, slot: null };
  const url = src.slice(0, hash);
  const params = new URLSearchParams(src.slice(hash + 1));
  const m = /^([\d.]+),([\d.]+),([\d.]+)$/.exec(params.get("fit") ?? "");
  const fit = m ? fitOf({ focalX: +m[1], focalY: +m[2], zoom: +m[3] }) : null;
  const slot = params.get("slot");
  return { url, fit, slot: slot && /^[a-zA-Z0-9:]+$/.test(slot) ? slot : null };
}

export type SectionPhotosMap = Record<string, SectionPhotoSlot | SectionPhotoSlot[] | null | undefined>;

/**
 * Các chỗ ảnh cố định của một thiệp (ngoài ảnh riêng từng lễ `event:<i>` và album), theo thứ tự xuất hiện trên thiệp.
 * `hint` nói ảnh nằm ở đâu để chủ thiệp dễ nhận ra; bảng "Tất cả ảnh trên thiệp" ở bước Album gom đủ các ô.
 * Ô chưa chọn ảnh thì thiệp tự lấy ảnh theo thứ tự thư viện (xem `autoPhotoIndex`).
 */
export const FIXED_PHOTO_SLOTS = {
  hero: { vi: "Ảnh bìa đầu thiệp", en: "Cover photo", hint: { vi: "Ảnh lớn đầu tiên khách thấy, cạnh tên hai bạn", en: "The first big photo guests see, next to your names" } },
  hero2: { vi: "Ảnh phụ đầu thiệp 2", en: "Opening photo 2", hint: { vi: "Mẫu xếp nhiều ảnh ở đầu thiệp (polaroid, đôi ảnh, lưới ảnh, màn mở bằng ảnh) dùng thêm ảnh này", en: "Used by templates with several opening photos (polaroids, diptych, photo grids, photo openings)" } },
  hero3: { vi: "Ảnh phụ đầu thiệp 3", en: "Opening photo 3", hint: { vi: "Tấm thứ ba của các mẫu xếp nhiều ảnh ở đầu thiệp", en: "The third photo of templates with several opening photos" } },
  hero4: { vi: "Ảnh phụ đầu thiệp 4", en: "Opening photo 4", hint: { vi: "Chỉ các mẫu nhiều ảnh (lưới ảnh, ba khung, dây kẹp ảnh, lưới 6 ô, ảnh chồng lớp) dùng ảnh này", en: "Only for multi-photo templates (photo grid, triptych, clothesline, 6-photo grid, layered)" } },
  hero5: { vi: "Ảnh phụ đầu thiệp 5", en: "Opening photo 5", hint: { vi: "Tấm thứ năm của các mẫu nhiều ảnh", en: "The fifth photo of multi-photo templates" } },
  hero6: { vi: "Ảnh phụ đầu thiệp 6", en: "Opening photo 6", hint: { vi: "Tấm thứ sáu của các mẫu nhiều ảnh", en: "The sixth photo of multi-photo templates" } },
  groomPortrait: { vi: "Ảnh chân dung Chú rể", en: "Groom portrait", hint: { vi: "Mục giới thiệu Cô dâu & Chú rể", en: "The bride & groom section" } },
  bridePortrait: { vi: "Ảnh chân dung Cô dâu", en: "Bride portrait", hint: { vi: "Mục giới thiệu Cô dâu & Chú rể", en: "The bride & groom section" } },
  couple: { vi: "Ảnh chung Cô dâu & Chú rể", en: "Couple feature photo", hint: { vi: "Ảnh lớn trong mục giới thiệu hai bạn", en: "The big photo in the couple section" } },
  invitation: { vi: "Ảnh chuyển cảnh giữa thiệp", en: "Mid-invitation photo", hint: { vi: "Ảnh nền có câu trích dẫn và tên hai bạn, ngay sau mục Cô dâu & Chú rể", en: "Full photo with a quote and your names, right after the couple section" } },
  countdown: { vi: "Ảnh nền Đếm ngược / Lễ cưới", en: "Countdown / Ceremony photo", hint: { vi: "Ảnh trong mục ngày cưới và đồng hồ đếm ngược", en: "The wedding date and countdown section" } },
  interlude2: { vi: "Ảnh \"Hẹn gặp bạn\" cuối thiệp", en: "\"See you\" photo near the end", hint: { vi: "Ảnh có câu \"Hẹn gặp bạn trong ngày vui\" và ngày cưới (có mẫu đặt trong khung polaroid), sau album", en: "The photo with \"See you on our big day\" and the date (a polaroid in some templates), after the album" } },
  gift: { vi: "Ảnh mục Hộp quà mừng", en: "Gift box section photo", hint: { vi: "Mục mừng cưới cuối thiệp", en: "The gift section at the end" } },
} as const;

/**
 * Ô chưa chọn ảnh thì thiệp tự lấy ảnh thứ mấy trong thư viện (0 = ảnh bìa); null = không tự lấy (mục ẩn khi chưa chọn).
 * Phải khớp với cách Invitation.tsx dựng ảnh. `[i, fallback]`: lấy ảnh i, thiếu thì ảnh fallback.
 */
export function autoPhotoIndex(slotKey: string, count: number): number | null {
  if (count === 0) return null;
  if (slotKey === "groomPortrait" || slotKey === "bridePortrait") return null;
  if (slotKey === "hero2") return count > 1 ? 1 : 0;
  if (slotKey === "hero3") return count > 2 ? 2 : 0;
  // Mẫu nhiều ảnh lặp lại các ảnh đã có khi thư viện ít ảnh (fillPhotos trong HeroesCollage.tsx)
  if (slotKey === "hero4") return 3 % count;
  if (slotKey === "hero5") return 4 % count;
  if (slotKey === "hero6") return 5 % count;
  if (slotKey === "interlude2") return count > 2 ? 2 : null;
  return 0;
}

/** Ảnh chủ thiệp đã chọn riêng cho ô này (không tự lấy ảnh khác) */
export function chosenSectionPhoto<T extends MinimalPhoto>(sectionPhotos: unknown, slotKey: string, photos: T[]) {
  const entry = parseSectionPhotos(sectionPhotos)[slotKey];
  const slot = Array.isArray(entry) ? entry[0] : entry;
  const photo = slot?.photoId ? photos.find((p) => p.id === slot.photoId) : undefined;
  return photo ? { photo, ...fitOf(slot) } : null;
}

/**
 * Trong khung xem trước của form, mỗi ảnh mang tên ô của nó (`slot=` sau dấu #, cạnh `fit=`), để bấm vào ảnh
 * là mở đúng ô đổi ảnh (`Photo` gắn `data-photo-slot`, src/app/preview/PhotoSlotPicker.tsx bắt cú bấm).
 */
export function withSlot(url: string | null | undefined, slot: string): string | null {
  if (!url) return url ?? null;
  return url.includes("#") ? `${url}&slot=${slot}` : `${url}#slot=${slot}`;
}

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
