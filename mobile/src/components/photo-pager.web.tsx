import { mountPhotoStage, type Stage } from "@web/photo-stage";
import { useEffect, useEffectEvent, useMemo, useRef } from "react";
import type { PhotoPagerProps } from "@/components/photo-pager";
import { photoSource } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

/**
 * Bản web (/studio-app) dùng chung khung xem ảnh với trang album: FlatList của react-native-web chặn ngón tay
 * (ScrollView tắt cuộn đặt touch-action: none) nên không vuốt được, và không có phóng to.
 */
export function PhotoPager({ photos, start, onIndex, onClose, onTap }: PhotoPagerProps) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage>(null);
  const list = useMemo(() => photos.map((p) => ({ id: p.id, width: p.width, height: p.height, thumb: photoSource(p.id).uri, full: photoSource(p.id, "preview").uri, alt: p.fileName ?? "", dim: p.hidden })), [photos]);
  const index = useEffectEvent(onIndex);
  const close = useEffectEvent(onClose);
  const tap = useEffectEvent(onTap);
  const mount = useEffectEvent((el: HTMLElement) =>
    mountPhotoStage(el, { photos: list, index: start, retryLabel: t("Ảnh chưa tải được, bấm để thử lại", "Photo didn't load, tap to retry"), onIndex: (i) => index(i), onClose: () => close(), onTap: () => tap() }),
  );
  useEffect(() => {
    const s = mount(box.current!);
    stage.current = s;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") s.go(s.index() - 1);
      else if (e.key === "ArrowRight") s.go(s.index() + 1);
      else if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      stage.current = null;
      s.destroy();
    };
  }, []);
  useEffect(() => stage.current?.setPhotos(list), [list]);
  return <div ref={box} style={{ position: "absolute", inset: 0, opacity: "var(--stage-fade, 1)" }} />;
}
