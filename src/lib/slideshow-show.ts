import { decorUrl } from "./slideshow-decor";
import type { Box } from "./collage";
import { smartGroup } from "./slideshow-slides";
import type { DesignDecoEl, DesignPhotoEl, DesignTextEl, ElAnim, PhotoAdjust, SlideBg, SlideFx, SlideItem, SlideLayout, SlideLook, SlideMotion, SlideParticles, SmartCard } from "./slideshow-slides";

export type ShowPhoto = { src: string; width: number; height: number };
/** Nền, hạt bay, chuyển động ảnh của một slide; `bgSrc`: ảnh nền (nền "ảnh làm mờ" / "ảnh rõ") */
export type ShowDeco = { bg?: SlideBg; bgSrc?: string; particles?: SlideParticles; motion?: SlideMotion };
export type ShowEl = DesignTextEl | DesignDecoEl | (DesignPhotoEl & { src?: string });

/** Một slide sau màn tên mở đầu, đã đổi sang URL ảnh cho màn chiếu. `secs`: thời gian riêng (bỏ trống = mặc định) */
export type ShowSlide =
  | ({ kind: "photo"; fx?: SlideFx; look: SlideLook; caption?: string; secs?: number; adj?: PhotoAdjust } & ShowPhoto & ShowDeco)
  | ({ kind: "group"; layout: SlideLayout; /** Bố cục "smart": ô n là ảnh thứ n */ boxes?: Box[]; card?: SmartCard; photos: (ShowPhoto & { adj?: PhotoAdjust; anim?: ElAnim })[]; fx?: SlideFx; caption?: string; secs?: number; stagger?: number } & ShowDeco)
  | ({ kind: "text"; title: string; subtitle?: string; fx?: SlideFx; secs?: number } & ShowDeco)
  | ({ kind: "design"; els: ShowEl[]; fx?: SlideFx; secs?: number } & ShowDeco);

/**
 * Đổi một slide của kịch bản sang dữ liệu màn chiếu (dùng chung cho getSlideshow và khung xem thử của trình sửa).
 * `photo(id)`: URL + kích thước ảnh, null nếu ảnh không còn. Trả null nếu slide ảnh mất ảnh.
 */
export function toShowSlide(it: SlideItem, photo: (id: string) => ShowPhoto | null): ShowSlide | null {
  const deco: ShowDeco = {
    ...(it.bg && { bg: it.bg }),
    ...(it.particles && { particles: it.particles }),
    ...(it.motion && { motion: it.motion }),
  };
  const bgSrc = it.bgPhotoId ? photo(it.bgPhotoId)?.src : undefined;
  if (bgSrc) deco.bgSrc = bgSrc;
  if (it.kind === "text") return { kind: "text", title: it.title, subtitle: it.subtitle, fx: it.fx, secs: it.secs, ...deco };
  if (it.kind === "group") {
    const photos = it.photoIds
      .map((id, n) => {
        const p = photo(id);
        const adj = it.adjs?.[n];
        const anim = it.cellAnims?.[n];
        return p ? { ...p, ...(adj && { adj }), ...(anim && { anim }) } : null;
      })
      .filter((p) => p !== null);
    // Vị trí đã lưu chỉ dùng khi còn đủ ảnh; thiếu một tấm thì xếp lại cho số ảnh còn lại
    const smart = it.layout === "smart" && photos.length ? smartGroup(photos.map((p) => ({ id: p.src, ratio: p.width / p.height })), photos.length === it.photoIds.length ? it.boxes : undefined, it.card) : null;
    return photos.length ? { kind: "group", layout: it.layout, ...smart, photos, fx: it.fx, caption: it.caption, secs: it.secs, ...(it.stagger !== undefined && { stagger: it.stagger }), ...deco } : null;
  }
  if (it.kind === "design") {
    const els = it.els.map((e): ShowEl => (e.t === "photo" && e.photoId ? { ...e, src: photo(e.photoId)?.src } : e));
    // Nền ảnh không chọn ảnh riêng: lấy ảnh đầu tiên trên slide
    if (!deco.bgSrc) {
      const first = els.find((e) => e.t === "photo" && e.src);
      if (first && first.t === "photo" && first.src) deco.bgSrc = first.src;
    }
    return { kind: "design", els, fx: it.fx, secs: it.secs, ...deco };
  }
  const p = photo(it.photoId);
  return p ? { kind: "photo", ...p, fx: it.fx, look: it.look ?? "full", caption: it.caption, secs: it.secs, ...(it.adj && { adj: it.adj }), ...deco } : null;
}

/** URL ảnh của một slide (tải trước slide kế tiếp) */
export function showSlideUrls(s: ShowSlide): string[] {
  const out = s.bgSrc ? [s.bgSrc] : [];
  if (s.kind === "photo") out.push(s.src);
  else if (s.kind === "group") out.push(...s.photos.map((p) => p.src));
  else if (s.kind === "design")
    for (const e of s.els) {
      if (e.t === "photo" && e.src) out.push(e.src);
      else if (e.t === "deco") out.push(decorUrl(e.deco));
    }
  return out;
}
