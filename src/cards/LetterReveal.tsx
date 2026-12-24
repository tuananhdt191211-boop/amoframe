"use client";

/* eslint-disable @next/next/no-img-element -- ảnh tĩnh đã nén sẵn trong public/mo-thiep */
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { T } from "@/components/T";
import { SITE_NAME } from "@/lib/site";
import { Effects } from "@/templates/Effects";
import { PHOTO_OPENINGS, type PhotoOpeningSpec } from "@/templates/photo-openings";
import { PALETTES, artOf, assetUrl, type CardTemplate, type LetterText } from "./catalog";
import { HANDS } from "./fonts";
import { LetterCard } from "./LetterCard";
import { LetterIntro } from "./LetterIntro";
import { useLetterMusic } from "./LetterMusic";
import { START, burst, followPen, poke, writeStep } from "./play";

/**
 * Trang người nhận: intro 3D của mẫu (LetterIntro), mở ra lá thư, chữ hiện dần như đang viết.
 * Mở thư: giấy hạ xuống, hình trang trí nhảy vào rồi cử động (motion.ts), cây bút chạy theo chữ. Chạm vào hình thì hình nhảy, chạm chỗ khác
 * khi chữ đang chạy thì chữ hiện hết ngay; chỗ nào chạm cũng tung ra vài hình nhỏ của mẫu (play.ts). `preview`: người viết xem thử trong trình soạn, không có link chân trang.
 */
export function LetterReveal({ template, text, music, preview = false }: { template: CardTemplate; text: LetterText; /** link bài nhạc nền, null = không nhạc */ music: string | null; preview?: boolean }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const letter = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const pen = useRef<HTMLImageElement>(null);
  const art = artOf(template);
  const step = writeStep([text.title, text.toName, text.body, text.closing, text.fromName].join(" ").split(/\s+/).length);
  const p = PALETTES[template.palette];
  const { start, node } = useLetterMusic(music);
  const show = () => {
    setOpen(true);
    // Đưa con trỏ bàn phím / trình đọc màn hình vào lá thư vừa mở
    setTimeout(() => letter.current?.focus({ preventScroll: true }), 100);
  };

  useEffect(() => {
    if (open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (!open || done || !letter.current || !pen.current) return;
    return followPen(letter.current, pen.current, step, () => setDone(true));
  }, [open, done, step]);

  const tap = (e: MouseEvent) => {
    // Đang bôi đen để sao chép chữ thì thôi
    if (!letter.current || !sky.current || getSelection()?.toString()) return;
    const hit = poke(letter.current, e.clientX, e.clientY);
    if (!hit) setDone(true);
    burst(sky.current, e.clientX, e.clientY, art.small.map(assetUrl), hit ? 12 : 7);
  };

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center px-3 py-8 sm:py-12" style={{ background: `color-mix(in oklab, ${p.desk} 82%, #fff)`, "--fx": p.accent, "--accent": p.accent, "--w0": `${START}ms`, "--wd": `${step}ms` } as CSSProperties}>
      <div ref={letter} tabIndex={-1} onClick={tap} className={`tl-sheet w-full max-w-[36rem] overflow-hidden rounded-2xl shadow-2xl outline-none ${open ? "is-open" : ""}`} inert={!open}>
        <LetterCard template={template} text={text} write className={`${open ? "is-open" : ""} ${done ? "is-done" : ""}`} />
      </div>
      <p className={`mt-5 text-center text-sm transition-opacity duration-700 ${done ? "opacity-100" : "opacity-0"}`} style={{ color: p.deep }}>
        <span className="inline-block rounded-full bg-white/70 px-4 py-1"><T vi="Chạm vào hình trên thư để chúng nhảy múa" en="Tap the pictures to make them dance" /></span>
      </p>
      <footer className={`mt-4 text-center text-sm ${preview ? "invisible" : ""}`}>
        <Link href="/cards" className="inline-block rounded-full bg-white/90 px-5 py-2.5 font-semibold text-stone-800 shadow-sm ring-1 ring-black/5">
          <T vi="Viết một lá thư đáp lại" en="Write a letter back" />
        </Link>
        <p className="mt-3 inline-block rounded-full bg-white/70 px-3 py-0.5 text-xs text-stone-700 sm:ml-3">{SITE_NAME}</p>
      </footer>
      {open && <Effects kind={art.fx} />}
      <div ref={sky} className="tl-sky" aria-hidden />
      <img ref={pen} src={assetUrl(template.theme === "ky-yeu" ? "s:but-chi" : "s:but-may")} alt="" className="tl-pen" />
      <LetterIntro template={template} text={text} onTap={start} onOpen={show} fallback={<SealedLetter template={template} toName={text.toName} open={open} onOpen={() => (start(), show())} />} />
      {node}
    </main>
  );
}

/** Bản dự phòng khi máy không chạy được 3D: ảnh lá thư niêm phong bằng sáp, chạm thì phóng vào dấu sáp */
function SealedLetter({ template, toName, open, onOpen }: { template: CardTemplate; toName: string; open: boolean; onOpen: () => void }) {
  const spec: PhotoOpeningSpec = PHOTO_OPENINGS[PALETTES[template.palette].open];
  const hand = HANDS[template.hand];
  const vars = {
    "--lo-bg": spec.backdrop,
    "--et": spec.envelope.top / 100,
    "--eb": spec.envelope.bottom / 100,
    "--sx": `${spec.seal.x}%`,
    "--sy": `${spec.seal.y}%`,
  } as CSSProperties;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`lo ${spec.ink === "dark" ? "lo-dark" : ""} ${open ? "is-gone" : ""}`}
      style={vars}
    >
      <img src={spec.still} alt="" className="lo-back" />
      <img src={spec.still} alt="" className="lo-still" fetchPriority="high" />
      <span className="lo-top">
        <span className="text-xs font-semibold uppercase tracking-[0.3em]"><T vi="Có một lá thư gửi" en="A letter for" /></span>
        <span className={`lo-name mt-2 ${hand.title}`}>{toName}</span>
      </span>
      <span className="lo-bottom">
        <span className="lo-hint text-sm font-semibold tracking-wide"><T vi="Chạm vào dấu sáp để mở thư" en="Tap the wax seal to open" /></span>
      </span>
    </button>
  );
}
