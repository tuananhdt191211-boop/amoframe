/* eslint-disable @next/next/no-img-element -- ảnh thiệp đã đổi cỡ sẵn (-lg.webp), chiếu toàn màn hình */
import type { CSSProperties } from "react";
import type { ShowSlide } from "@/lib/slideshow";
import type { SlideFx } from "@/lib/slideshow-slides";

/** Màn tên cô dâu chú rể (slide 0) */
export type IntroSlide = { kind: "intro"; kicker: string; names: [string, string]; date: string; cover: string | null; note?: string };
export type AnySlide = ShowSlide | IntroSlide;

/**
 * Vẽ một slide của màn chiếu. Dùng chung cho SlideshowPlayer và khung xem thử trong trình sắp xếp slide
 * (bọc trong `.ss-mini` để chữ nhỏ lại). `fx` là hiệu ứng chuyển cảnh của slide đang VÀO: slide đang rời đi
 * cũng nhận fx của slide mới để hai lớp khớp nhau (VD trượt ngang: cũ trượt ra, mới trượt vào).
 */
export function SlideView({
  slide,
  i,
  fx,
  leaving,
  seconds,
  paused,
}: {
  slide: AnySlide;
  /** Số thứ tự slide, để mỗi ảnh trôi một hướng */
  i: number;
  fx: SlideFx;
  leaving: boolean;
  /** Thời gian trôi chậm (Ken Burns) */
  seconds: number;
  paused?: boolean;
}) {
  const cls = `ss-slide ${leaving ? "ss-out" : "ss-in"} fx-${fx}`;
  const style = { "--ss-dur": `${seconds}s`, animationPlayState: paused ? "paused" : undefined } as CSSProperties;

  if (slide.kind === "intro") {
    return (
      <div className={cls}>
        {slide.cover && <img src={slide.cover} alt="" className="ss-backdrop" />}
        <div className="ss-intro">
          <p className="ss-kicker">{slide.kicker}</p>
          <p className="ss-names ss-serif">
            {slide.names[0]}
            <span>&amp;</span>
            {slide.names[1]}
          </p>
          <p className="ss-date">{slide.date}</p>
          {slide.note && <p className="ss-hint">{slide.note}</p>}
        </div>
      </div>
    );
  }

  if (slide.kind === "text") {
    return (
      <div className={cls}>
        {slide.bg ? <img src={slide.bg} alt="" className="ss-backdrop ss-kb ss-kb-soft-bg" style={style} /> : <div className="ss-text-bg" />}
        <div className="ss-intro ss-textcard">
          <span className="ss-rule" aria-hidden />
          <p className="ss-text-title ss-serif">{slide.title}</p>
          {slide.subtitle && <p className="ss-text-sub">{slide.subtitle}</p>}
          <span className="ss-rule" aria-hidden />
        </div>
      </div>
    );
  }

  // Hướng trôi khác nhau giữa các ảnh để đỡ đơn điệu
  const drift = ["ss-kb-a", "ss-kb-b", "ss-kb-c", "ss-kb-d"][i % 4];
  const caption = slide.caption ? <p className={`ss-caption ss-serif ${slide.look === "polaroid" ? "ss-caption-card" : ""}`}>{slide.caption}</p> : null;

  if (slide.look === "polaroid" || slide.look === "frame") {
    // Ảnh nằm trong thẻ giữa màn, nền là chính ảnh đó làm mờ; polaroid nghiêng nhẹ, chú thích viết trên thẻ
    const tilt = slide.look === "polaroid" ? ["-2.5deg", "2deg", "-1.5deg", "3deg"][i % 4] : "0deg";
    const landscape = slide.width / slide.height >= 1.2;
    return (
      <div className={cls}>
        <img src={slide.src} alt="" className="ss-backdrop" />
        <div className="ss-card-wrap">
          <figure className={`ss-card ss-card-${slide.look} ${landscape ? "ss-card-land" : "ss-card-port"}`} style={{ "--ss-tilt": tilt } as CSSProperties}>
            <div className="ss-card-photo">
              <img src={slide.src} alt="" className={`ss-cover ss-kb ${drift}`} style={style} />
            </div>
            {slide.look === "polaroid" && caption}
          </figure>
        </div>
        {slide.look === "frame" && caption}
      </div>
    );
  }

  // Ảnh dọc (hoặc gần vuông) trên màn ngang: đặt giữa, nền là chính ảnh đó làm mờ, không cắt mất mặt
  const portrait = slide.width / slide.height < 1.2;
  return (
    <div className={cls}>
      {portrait ? (
        <>
          <img src={slide.src} alt="" className="ss-backdrop" />
          <img src={slide.src} alt="" className={`ss-contain ss-kb ${drift}`} style={style} />
        </>
      ) : (
        <img src={slide.src} alt="" className={`ss-cover ss-kb ${drift}`} style={style} />
      )}
      {caption}
    </div>
  );
}
