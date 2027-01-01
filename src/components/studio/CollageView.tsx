/* eslint-disable @next/next/no-img-element -- ảnh Studio phát qua route có kiểm tra quyền, đã đổi cỡ sẵn */
import type { HTMLAttributes } from "react";
import { studioMediaUrl, type StudioVariant } from "@/lib/studio-tags";
import { COLLAGE_BGS, cellsOf, outerOf, toneCss, type CollageDesign } from "@/lib/studio-collage";
import { COLLAGE_FONT_FAMILY } from "./collage-fonts";
import "./collage.css";

/**
 * Vẽ một ảnh ghép bằng CSS từ bố cục đã lưu: dùng cho ảnh thu nhỏ, trang album của khách và khung sửa (`cell` gắn thêm sự kiện).
 * Ảnh đi qua /api/studio/media nên vẫn theo đúng quyền xem và logo của album.
 */
export function CollageView({
  design: d,
  variant = "thumb",
  alt = "",
  cell,
  className = "",
}: {
  design: CollageDesign;
  variant?: StudioVariant;
  alt?: string;
  cell?: (n: number) => HTMLAttributes<HTMLElement>;
  className?: string;
}) {
  const outer = outerOf(d);
  const cells = cellsOf(d);
  const bg = COLLAGE_BGS[d.bg];
  const tone = toneCss(d) || undefined;
  return (
    <div role={cell ? undefined : "img"} aria-label={cell ? undefined : alt || d.title || undefined} className={`cl cl-${d.kind} ${cell ? "cl-edit" : ""} ${className}`} style={{ aspectRatio: outer.ratio, background: bg.css ?? "#1d1216" }}>
      {d.bg === "blur" && <img src={studioMediaUrl(d.ids[0])} alt="" className="cl-blur" />}
      <div className="cl-photos" style={{ height: `${outer.photos * 100}%` }}>
        {cells.map(([x, y, w, h, rot], n) => {
          const [px, py, zoom] = d.focus[n] ?? [50, 50, 1];
          const extra = cell?.(n);
          const pos = `${px}% ${py}%`;
          return (
            <div
              key={d.ids[n]}
              {...extra}
              className={`cl-cell ${n > 0 ? "cl-over" : ""} ${extra?.className ?? ""}`}
              style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, rotate: rot ? `${rot}deg` : undefined, borderRadius: d.kind === "polaroid" ? undefined : `${d.round}cqw` }}
            >
              <div className="cl-photo" style={{ borderRadius: d.kind === "polaroid" ? undefined : `${d.round}cqw` }}>
                <img src={studioMediaUrl(d.ids[n], variant)} alt="" loading={cell ? undefined : "lazy"} draggable={false} style={{ objectPosition: pos, transformOrigin: pos, scale: zoom === 1 ? undefined : `${zoom}`, filter: tone }} />
              </div>
            </div>
          );
        })}
      </div>
      {d.title && (
        <p className="cl-title" style={{ height: `${(1 - outer.photos) * 100}%`, color: bg.dark ? "#fbf3ea" : "#1d1216", fontFamily: COLLAGE_FONT_FAMILY[d.font ?? "serif"] }}>
          {d.title}
        </p>
      )}
    </div>
  );
}
