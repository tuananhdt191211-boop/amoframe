export type SectionPhotoSlot = {
  photoId: string;
  focalX?: number;
  focalY?: number;
  caption?: string;
};

export type SectionPhotosMap = Record<string, SectionPhotoSlot | SectionPhotoSlot[] | null | undefined>;

export const WEDDING_PHOTO_SLOTS = {
  hero: "Ảnh bìa đầu trang (Hero)",
  couple: "Ảnh chung Cô dâu & Chú rể",
  invitation: "Ảnh khung Thiệp mời",
  countdown: "Ảnh nền Đếm ngược",
  gift: "Ảnh mục Hộp quà mừng",
} as const;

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
): { photo: T; focalX: number; focalY: number; caption?: string } | null {
  const map = parseSectionPhotos(sectionPhotos);
  const entry = map[slotKey];
  const slot = Array.isArray(entry) ? entry[0] : entry;

  if (slot?.photoId) {
    const found = photos.find((p) => p.id === slot.photoId);
    if (found) {
      return {
        photo: found,
        focalX: typeof slot.focalX === "number" ? slot.focalX : 50,
        focalY: typeof slot.focalY === "number" ? slot.focalY : 50,
        caption: slot.caption,
      };
    }
  }

  const fb = fallbackPhoto ?? photos[0] ?? null;
  return fb ? { photo: fb, focalX: 50, focalY: 50 } : null;
}
