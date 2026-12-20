"use client";
/* eslint-disable @next/next/no-img-element -- ảnh đã được nén/đổi cỡ sẵn khi tải lên */

import { useEffect, useRef, useState } from "react";

/**
 * Phần ảnh bị cắt tối đa khi lấp đầy khung (object-cover). Vượt mức này (ví dụ ảnh dọc trong dải ngang
 * tràn màn hình, ảnh ngang trong khung dọc) thì hiện trọn ảnh trên nền chính ảnh đó làm mờ,
 * để không bao giờ cắt mất mặt cô dâu chú rể.
 */
const MAX_CROP = 0.4;

/**
 * Căn ảnh lệch lên trên (50% 25%): khi phải cắt bớt chiều cao, mặt người nằm ở phần ba phía trên
 * nên được giữ lại. Khi cắt theo chiều ngang thì trục dọc không ảnh hưởng.
 */
const FOCUS = "object-[50%_25%]";

/** Mức cắt nếu lấp đầy khung w×h bằng ảnh iw×ih: 0 = vừa khít, 0.75 = chỉ còn thấy 1/4 ảnh */
function cropOf(w: number, h: number, iw: number, ih: number) {
  if (!w || !h || !iw || !ih) return 0;
  const box = w / h;
  const img = iw / ih;
  return 1 - Math.min(box / img, img / box);
}

/** maxCrop: mức cắt chấp nhận được trước khi chuyển sang hiện trọn ảnh (khung có mặt nạ như trái tim cho cắt nhiều hơn) */
export function SmartPhoto({ src, className = "", maxCrop = MAX_CROP, slot }: { src: string; className?: string; maxCrop?: number; slot?: string | null }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [whole, setWhole] = useState(false);

  useEffect(() => {
    const box = boxRef.current;
    const img = imgRef.current;
    if (!box || !img) return;
    // offsetWidth/Height bỏ qua transform (ken-burns, nghiêng), đúng kích thước khung thật
    const check = () => setWhole(cropOf(box.offsetWidth, box.offsetHeight, img.naturalWidth, img.naturalHeight) > maxCrop);
    if (img.complete) check();
    img.addEventListener("load", check);
    const ro = new ResizeObserver(check);
    ro.observe(box);
    return () => {
      img.removeEventListener("load", check);
      ro.disconnect();
    };
  }, [src, maxCrop]);

  // Khung có sẵn position (vd "absolute inset-0") thì giữ nguyên, không ghi đè bằng "relative"
  const positioned = /(^|\s)(absolute|fixed|relative|sticky)(\s|$)/.test(className);

  return (
    <div ref={boxRef} className={`${positioned ? "" : "relative"} overflow-hidden ${className}`} data-photo-fit={whole ? "whole" : "fill"} data-photo-slot={slot ?? undefined}>
      {whole && (
        <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl brightness-90" />
      )}
      <img
        ref={imgRef}
        src={src}
        alt=""
        decoding="async"
        className={`absolute inset-0 h-full w-full ${whole ? "object-contain drop-shadow-[0_10px_30px_rgba(0,0,0,0.35)]" : `object-cover ${FOCUS}`}`}
      />
    </div>
  );
}
