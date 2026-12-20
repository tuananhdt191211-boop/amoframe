/**
 * Kịch bản slideshow tiệc cưới do chủ thiệp sắp xếp (Wedding.slideshowSlides, Json) và hiệu ứng chuyển cảnh.
 * Dùng chung cho trình sửa (/dashboard/[id]/slideshow), server action lưu và màn chiếu (/slideshow/[token]).
 * slideshowSlides = null: chiếu mọi ảnh trong thư viện theo thứ tự, hiệu ứng mặc định (như trước khi có trình sửa).
 */

/** Hiệu ứng chuyển cảnh: tên khớp lớp `fx-<key>` trong src/app/slideshow/slideshow.css */
export const SLIDE_FX = {
  fade: { vi: "Mờ dần", en: "Fade" },
  zoom: { vi: "Phóng vào", en: "Zoom in" },
  zoomout: { vi: "Lùi xa", en: "Zoom out" },
  slide: { vi: "Trượt ngang", en: "Slide" },
  rise: { vi: "Trượt lên", en: "Rise" },
  blur: { vi: "Nhòe", en: "Blur" },
  iris: { vi: "Vòng tròn mở", en: "Circle reveal" },
  wipe: { vi: "Kéo rèm", en: "Wipe" },
  flip: { vi: "Lật 3D", en: "3D flip" },
  spin: { vi: "Xoay nhẹ", en: "Swirl" },
  flash: { vi: "Lóe sáng", en: "Flash" },
} as const;
export type SlideFx = keyof typeof SLIDE_FX;
export const SLIDE_FX_KEYS = Object.keys(SLIDE_FX) as SlideFx[];

/** "auto": mỗi slide một hiệu ứng theo vòng này (chọn những kiểu êm, hợp tiệc cưới) */
export const AUTO_FX_CYCLE: SlideFx[] = ["fade", "zoom", "slide", "iris", "blur", "rise", "wipe", "zoomout", "flip", "spin"];
export type FxChoice = SlideFx | "auto";
export const isFx = (v: unknown): v is SlideFx => typeof v === "string" && v in SLIDE_FX;
export const isFxChoice = (v: unknown): v is FxChoice => v === "auto" || isFx(v);

/** Cách bày ảnh trên màn chiếu */
export const SLIDE_LOOKS = {
  full: { vi: "Toàn màn hình", en: "Full screen" },
  polaroid: { vi: "Polaroid", en: "Polaroid" },
  frame: { vi: "Khung viền", en: "Framed" },
} as const;
export type SlideLook = keyof typeof SLIDE_LOOKS;
export const isLook = (v: unknown): v is SlideLook => typeof v === "string" && v in SLIDE_LOOKS;

/**
 * Bố cục nhiều ảnh trên một slide. `cells`: số ô; các ô đánh số 1, 2, 3… theo thứ tự trong `photoIds`
 * (khung xem thử và hàng trong trình sắp xếp hiện cùng số để biết ảnh nào ở ô nào). Lớp CSS: `.ss-grid-<key>`.
 */
export const GROUP_LAYOUTS = {
  duo: { vi: "2 ảnh cạnh nhau", en: "Two side by side", cells: 2 },
  duoTilt: { vi: "2 polaroid chồng nhau", en: "Two overlapping polaroids", cells: 2 },
  trio: { vi: "3 ảnh hàng ngang", en: "Three in a row", cells: 3 },
  feature: { vi: "1 lớn + 2 nhỏ", en: "One large + two small", cells: 3 },
  scatter: { vi: "3 polaroid rải trên bàn", en: "Three scattered polaroids", cells: 3 },
  quad: { vi: "Lưới 4 ảnh", en: "Grid of four", cells: 4 },
} as const;
export type GroupLayout = keyof typeof GROUP_LAYOUTS;
export const GROUP_LAYOUT_KEYS = Object.keys(GROUP_LAYOUTS) as GroupLayout[];
export const isGroupLayout = (v: unknown): v is GroupLayout => typeof v === "string" && v in GROUP_LAYOUTS;

/** Thời gian riêng của một slide (giây); bỏ trống = theo "Mỗi ảnh" của cả slideshow */
export const SLIDE_SECS = [3, 4, 5, 7, 10, 12, 15, 20] as const;
const isSecs = (v: unknown): v is number => typeof v === "number" && (SLIDE_SECS as readonly number[]).includes(v);

export const CAPTION_MAX = 120;
export const TEXT_TITLE_MAX = 80;
export const TEXT_SUB_MAX = 160;
/** Trang chữ tối đa (ngoài ảnh) */
export const MAX_TEXT_SLIDES = 40;

/** fx bỏ trống = theo hiệu ứng mặc định của cả slideshow */
export type SlideItem =
  | { kind: "photo"; photoId: string; fx?: SlideFx; look?: SlideLook; caption?: string; secs?: number }
  | { kind: "group"; layout: GroupLayout; photoIds: string[]; fx?: SlideFx; caption?: string; secs?: number }
  | { kind: "text"; title: string; subtitle?: string; fx?: SlideFx; bgPhotoId?: string; secs?: number };

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/**
 * Đọc và làm sạch kịch bản (từ DB hoặc từ trình duyệt gửi lên). Bỏ ảnh không còn trong `photoIds` (đã xóa / của thiệp khác),
 * trang chữ trống, vượt giới hạn. Trả null nếu không phải mảng (= chiếu tất cả ảnh).
 */
export function readSlides(raw: unknown, photoIds: Set<string>, maxPhotos: number): SlideItem[] | null {
  if (!Array.isArray(raw)) return null;
  const out: SlideItem[] = [];
  let photos = 0;
  let texts = 0;
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const fx = isFx(r.fx) ? r.fx : undefined;
    const secs = isSecs(r.secs) ? r.secs : undefined;
    const common = { ...(fx && { fx }), ...(secs && { secs }) };
    if (r.kind === "photo") {
      if (typeof r.photoId !== "string" || !photoIds.has(r.photoId) || photos >= maxPhotos) continue;
      photos++;
      const caption = str(r.caption, CAPTION_MAX);
      out.push({ kind: "photo", photoId: r.photoId, ...common, ...(isLook(r.look) && r.look !== "full" && { look: r.look }), ...(caption && { caption }) });
    } else if (r.kind === "group") {
      const layout: unknown = r.layout;
      if (!isGroupLayout(layout) || !Array.isArray(r.photoIds)) continue;
      // Giữ đúng số ô của bố cục; ảnh đã xóa thì bỏ (ô đó để trống), cả nhóm hỏng hết thì bỏ slide
      const ids = (r.photoIds as unknown[]).slice(0, GROUP_LAYOUTS[layout].cells).filter((id): id is string => typeof id === "string" && photoIds.has(id));
      if (ids.length === 0 || photos + ids.length > maxPhotos) continue;
      photos += ids.length;
      const caption = str(r.caption, CAPTION_MAX);
      out.push({ kind: "group", layout, photoIds: ids, ...common, ...(caption && { caption }) });
    } else if (r.kind === "text") {
      const title = str(r.title, TEXT_TITLE_MAX);
      if (!title || texts >= MAX_TEXT_SLIDES) continue;
      texts++;
      const subtitle = str(r.subtitle, TEXT_SUB_MAX);
      const bg = typeof r.bgPhotoId === "string" && photoIds.has(r.bgPhotoId) ? r.bgPhotoId : undefined;
      out.push({ kind: "text", title, ...(subtitle && { subtitle }), ...common, ...(bg && { bgPhotoId: bg }) });
    }
  }
  return out;
}

/** Hiệu ứng thật của slide thứ `i` (đếm cả màn tên mở đầu = 0) */
export function fxAt(own: SlideFx | undefined, fallback: FxChoice, i: number): SlideFx {
  const fx = own ?? fallback;
  return fx === "auto" ? AUTO_FX_CYCLE[i % AUTO_FX_CYCLE.length] : fx;
}
