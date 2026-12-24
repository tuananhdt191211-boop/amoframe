import { monthIn, monthYearIn, type InvLang, type InvText } from "./i18n";
import type { ReactNode } from "react";
import { AnimatedText } from "./AnimatedText";
import { FloralHero, LuxeHero, MinimalHero } from "./HeroesMore";
import { AtelierHero } from "./HeroesEurope";
import { ArchHero, CoverHero, SongHyHero } from "./HeroesVN";
import { BoardingHero, FilmCalHero, ScrapbookHero, SeoulHero } from "./HeroesStyle";
import { DiptychHero, GlassHero, HeartFrameHero, HyRedHero, RibbonHero, StampHero } from "./HeroesPhoto";
import { ClotheslineHero, Grid6Hero, LayeredHero, MosaicHero, TriptychHero } from "./HeroesCollage";
import { ShotHero } from "./HeroShot";
import { CraftHero } from "./HeroesCraft";
import { parseFit, type PhotoFit } from "@/lib/section-photos";
import { SmartPhoto } from "./SmartPhoto";
import type { Template } from "./index";

export type HeroProps = {
  template: Template;
  groomName: string;
  brideName: string;
  shortDate: string;
  /** URL ảnh lớn: [0] là ảnh bìa, tới 6 ảnh (ô hero … hero6). null = ô minh họa (xem trước mẫu) */
  images: (string | null)[];
  ornament: ReactNode;
  /** Giờ lễ chính "10:30" (bìa vé máy bay, tạp chí) */
  timeText?: string;
  /** Tên nơi tổ chức (cuống vé máy bay) */
  venueName?: string;
  /** Chữ cố định theo ngôn ngữ thiệp (src/templates/i18n.ts) */
  tx: InvText;
  lang: InvLang;
};

/**
 * Phần mở đầu theo bố cục của mẫu. Gốc mỗi hero có class "await-open":
 * animation chỉ chạy sau khi khách mở phong bì.
 */
export function Hero(props: HeroProps) {
  switch (props.template.layout) {
    case "cinema":
      return <CinemaHero {...props} />;
    case "polaroid":
      return <PolaroidHero {...props} />;
    case "magazine":
      return <MagazineHero {...props} />;
    case "forest":
      return <ForestHero {...props} />;
    case "oriental":
      return <OrientalHero {...props} />;
    case "botanical":
      return <BotanicalHero {...props} />;
    case "deco":
      return <DecoHero {...props} />;
    case "ocean":
      return <OceanHero {...props} />;
    case "neon":
      return <NeonHero {...props} />;
    case "vintage":
      return <VintageHero {...props} />;
    case "watercolor":
      return <WatercolorHero {...props} />;
    case "split":
      return <SplitHero {...props} />;
    case "floral":
      return <FloralHero {...props} />;
    case "minimal":
      return <MinimalHero {...props} />;
    case "luxe":
      return <LuxeHero {...props} />;
    case "atelier":
      return <AtelierHero {...props} />;
    case "arch":
      return <ArchHero {...props} />;
    case "songhy":
      return <SongHyHero {...props} />;
    case "cover":
      return <CoverHero {...props} />;
    case "seoul":
      return <SeoulHero {...props} />;
    case "scrapbook":
      return <ScrapbookHero {...props} />;
    case "boarding":
      return <BoardingHero {...props} />;
    case "filmcal":
      return <FilmCalHero {...props} />;
    case "ribbon":
      return <RibbonHero {...props} />;
    case "heartframe":
      return <HeartFrameHero {...props} />;
    case "hyred":
      return <HyRedHero {...props} />;
    case "stamp":
      return <StampHero {...props} />;
    case "glass":
      return <GlassHero {...props} />;
    case "diptych":
      return <DiptychHero {...props} />;
    case "mosaic":
      return <MosaicHero {...props} />;
    case "triptych":
      return <TriptychHero {...props} />;
    case "clothesline":
      return <ClotheslineHero {...props} />;
    case "grid6":
      return <Grid6Hero {...props} />;
    case "layered":
      return <LayeredHero {...props} />;
    case "anhcuoi":
      return <ShotHero {...props} />;
    case "theu":
    case "kham":
    case "moc":
      return <CraftHero {...props} />;
    default:
      return <ClassicHero {...props} />;
  }
}

export function Photo({
  src,
  className = "",
  maxCrop,
  objectPosition,
}: {
  src: string | null | undefined;
  className?: string;
  maxCrop?: number;
  objectPosition?: string;
}) {
  if (!src) {
    return (
      <div
        className={`flex items-center justify-center bg-[linear-gradient(160deg,color-mix(in_oklab,var(--accent)_45%,var(--surface)),color-mix(in_oklab,var(--accent)_10%,var(--bg)))] ${className}`}
      >
        <span className="text-center text-xs text-[var(--accent)] opacity-80">
          <span className="block text-3xl">♥</span>Ảnh cưới của bạn
        </span>
      </div>
    );
  }
  // Chủ thiệp đã chỉnh khung ảnh (`#fit=` do withFit gắn vào URL): cắt đúng điểm và độ phóng đã chọn
  // `slot` (chỉ có trong khung xem trước của form) thành data-photo-slot: bấm vào ảnh là mở đúng ô đổi ảnh
  const { url, fit, slot } = parseFit(src);
  if (fit) return <FittedPhoto src={url} className={className} fit={fit} slot={slot} />;
  if (objectPosition && objectPosition !== "50% 50%") {
    const [x, y] = objectPosition.split(" ").map((v) => parseFloat(v));
    return <FittedPhoto src={url} className={className} fit={{ focalX: x, focalY: y, zoom: 1 }} slot={slot} />;
  }
  return <SmartPhoto src={url} className={className} maxCrop={maxCrop} slot={slot} />;
}

/**
 * Ảnh lấp khung theo thông số chủ thiệp chỉnh: điểm (x%, y%) của ảnh nằm ở (x%, y%) của khung (object-position),
 * phóng to quanh chính điểm đó. Trình chỉnh ảnh trong form (PhotoAdjuster) vẽ bằng đúng công thức này.
 */
function FittedPhoto({ src, className, fit, slot }: { src: string; className: string; fit: PhotoFit; slot?: string | null }) {
  const pos = `${fit.focalX}% ${fit.focalY}%`;
  const positioned = /(^|\s)(absolute|fixed|relative|sticky)(\s|$)/.test(className);
  return (
    <div className={`${positioned ? "" : "relative"} overflow-hidden ${className}`} data-photo-fit="fill" data-photo-slot={slot ?? undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover"
        style={{ objectPosition: pos, transformOrigin: pos, transform: fit.zoom !== 1 ? `scale(${fit.zoom})` : undefined }}
      />
    </div>
  );
}

function ScrollHint({ className = "" }: { className?: string }) {
  return (
    <p className={`mt-10 animate-bounce text-sm opacity-70 ${className}`} aria-hidden>
      ↓
    </p>
  );
}

/** Hiện dần lên sau một khoảng trễ (giây) */
function FadeUp({ delay, children, className = "" }: { delay: number; children: ReactNode; className?: string }) {
  return (
    <div className={`fade-up ${className}`} style={{ animationDelay: `${delay}s` }}>
      {children}
    </div>
  );
}

function splitDate(shortDate: string) {
  const [day, month, year] = shortDate.split(" . ");
  return { day, month, year };
}

function ClassicHero({ template: t, groomName, brideName, shortDate, images, ornament }: HeroProps) {
  const hasPhoto = images.length > 0;
  return (
    <header className="await-open flex min-h-[100svh] flex-col items-center justify-center py-14 text-center">
      {ornament}
      {hasPhoto ? (
        <FadeUp delay={0.1} className="relative mt-8 w-64 sm:w-72">
          <span className="absolute -inset-3 rounded-t-full border border-[var(--accent)]/50" aria-hidden />
          <Photo
            src={images[0]}
            className="relative aspect-[3/4] w-full rounded-t-full border-4 border-[var(--surface)] shadow-xl"
          />
        </FadeUp>
      ) : (
        <p className={`${t.headingFont} mt-8 text-sm uppercase tracking-[0.4em] text-[var(--muted)]`}>Save the date</p>
      )}
      <h1 className={`${t.nameFont} my-8 text-5xl leading-tight sm:text-6xl`}>
        <AnimatedText text={groomName} delay={0.5} className="block" />
        <FadeUp delay={1} className="my-1 text-3xl text-[var(--accent)]">
          &amp;
        </FadeUp>
        <AnimatedText text={brideName} delay={1.2} className="block" />
      </h1>
      <FadeUp delay={1.8}>
        <p className={`${t.headingFont} text-xl tracking-[0.25em]`}>{shortDate}</p>
      </FadeUp>
      <div className="mt-8">{ornament}</div>
      <ScrollHint />
    </header>
  );
}

/** Ảnh toàn màn hình zoom chậm + viền đen màn ảnh rộng */
function CinemaHero({ template: t, groomName, brideName, shortDate, images, tx }: HeroProps) {
  return (
    <header className="await-open relative -mx-6 flex h-[100svh] flex-col items-center justify-end overflow-hidden pb-[14vh] text-center text-white">
      <div className="ken-burns absolute inset-0">
        <Photo src={images[0]} className="h-full w-full" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/40" />
      <div className="absolute inset-x-0 top-0 h-[7vh] bg-black" aria-hidden />
      <div className="absolute inset-x-0 bottom-0 h-[7vh] bg-black" aria-hidden />

      <div className="relative px-6">
        <FadeUp delay={0.2}>
          <p className={`${t.headingFont} text-xs uppercase tracking-[0.5em] text-white/75`}>A love story</p>
        </FadeUp>
        <h1 className={`${t.nameFont} mt-4 text-6xl leading-none drop-shadow-lg sm:text-7xl`}>
          <AnimatedText text={groomName} delay={0.6} step={0.07} />
          <span className="mx-3 text-4xl text-[var(--accent)]">&amp;</span>
          <AnimatedText text={brideName} delay={1.2} step={0.07} />
        </h1>
        <FadeUp delay={2} className="mx-auto mt-6 flex items-center justify-center gap-4 text-[var(--accent)]">
          <span className="h-px w-12 bg-current" />
          <span className={`${t.headingFont} text-lg tracking-[0.35em] text-white`}>{shortDate}</span>
          <span className="h-px w-12 bg-current" />
        </FadeUp>
        <FadeUp delay={2.4}>
          <p className={`${t.headingFont} mt-6 text-sm italic text-white/70`}>{tx.comingSoon}</p>
        </FadeUp>
      </div>
    </header>
  );
}

/** Ba tấm polaroid xếp quạt, có băng dính, lần lượt rơi xuống bàn */
function PolaroidHero({ template: t, groomName, brideName, shortDate, images }: HeroProps) {
  const pics = [images[1] ?? images[0] ?? null, images[2] ?? images[0] ?? null, images[0] ?? null];
  const pos = ["-rotate-12 -translate-x-24 translate-y-6", "rotate-[10deg] translate-x-24 translate-y-4", "z-10 rotate-1"];
  return (
    <header className="await-open flex min-h-[100svh] flex-col items-center justify-center py-14 text-center">
      <FadeUp delay={0.1}>
        <p className={`${t.headingFont} text-sm uppercase tracking-[0.4em] text-[var(--muted)]`}>We&apos;re getting married</p>
      </FadeUp>
      <div className="relative mt-10 h-80 w-full max-w-sm">
        {pics.map((src, i) => (
          <div key={i} className={`absolute left-1/2 top-0 -ml-[6.5rem] w-52 ${pos[i]}`}>
            <figure
              className="drop-in relative bg-white p-2.5 pb-10 shadow-[0_12px_30px_rgba(0,0,0,0.2)]"
              style={{ animationDelay: `${0.3 + i * 0.35}s` }}
            >
              <span className="absolute -top-3 left-1/2 h-6 w-16 -translate-x-1/2 -rotate-3 bg-[var(--accent)]/30" aria-hidden />
              <Photo src={src} className="aspect-square w-full" />
              {i === 2 && (
                <figcaption className={`${t.nameFont} absolute inset-x-0 bottom-2 text-xl text-stone-700`}>
                  {shortDate}
                </figcaption>
              )}
            </figure>
          </div>
        ))}
      </div>
      <h1 className={`${t.nameFont} mt-16 text-5xl leading-tight`}>
        <AnimatedText text={groomName} delay={1.4} className="block" />
        <span className="heartbeat my-1 inline-block text-3xl text-[var(--accent)]">♥</span>
        <AnimatedText text={brideName} delay={1.9} className="block" />
      </h1>
      <ScrollHint />
    </header>
  );
}

/** Bìa tạp chí: tên báo khổng lồ, ảnh bìa, tít bài */
function MagazineHero({ template: t, groomName, brideName, shortDate, images, tx, lang }: HeroProps) {
  const { day, month, year } = splitDate(shortDate);
  return (
    <header className="await-open relative -mx-6 flex h-[100svh] flex-col overflow-hidden text-left text-white">
      <div className="ken-burns absolute inset-0">
        <Photo src={images[0]} className="h-full w-full" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/70" />

      <div className="relative flex items-baseline justify-between px-5 pt-4 text-[10px] uppercase tracking-[0.3em]">
        <span>{tx.specialIssue}</span>
        <span>{monthYearIn(Number(month), Number(year), lang)}</span>
      </div>
      <h1
        className={`${t.headingFont} relative px-4 text-center text-[24vw] font-bold uppercase leading-[0.85] tracking-tight sm:text-[9rem]`}
      >
        <AnimatedText text="Love" step={0.12} />
      </h1>

      <div className="relative mt-auto space-y-3 px-5 pb-10">
        <FadeUp delay={0.8}>
          <p className={`${t.headingFont} w-fit bg-[var(--accent)] px-2 py-0.5 text-xs font-semibold uppercase tracking-widest`}>
            {tx.exclusive}
          </p>
        </FadeUp>
        <p className={`${t.nameFont} text-5xl italic leading-none sm:text-6xl`}>
          <AnimatedText text={groomName} delay={1} />
          <br />
          <AnimatedText text={`& ${brideName}`} delay={1.5} />
        </p>
        <FadeUp delay={2.1}>
          <p className={`${t.headingFont} max-w-[16rem] text-sm uppercase tracking-wider text-white/85`}>
            {tx.magazineLine}
          </p>
        </FadeUp>
        <div className="flex items-end justify-between">
          <p className={`${t.headingFont} text-3xl font-bold`}>
            {day}.{month}
          </p>
          <span
            className="h-8 w-24 bg-[repeating-linear-gradient(90deg,#fff_0_2px,transparent_2px_4px,#fff_4px_5px,transparent_5px_8px)] opacity-80"
            aria-hidden
          />
        </div>
      </div>
    </header>
  );
}

/** Xanh rêu (theo thiệp mẫu): ảnh phủ màu rêu, khung mảnh ánh kim, tên cỡ lớn, khối ngày | tháng | năm */
function ForestHero({ template: t, groomName, brideName, shortDate, images, tx }: HeroProps) {
  const { day, month, year } = splitDate(shortDate);
  return (
    <header className="await-open relative -mx-6 flex min-h-[100svh] items-center justify-center overflow-hidden px-8 py-20 text-center">
      <div className="ken-burns absolute inset-0">
        <Photo src={images[0]} className="h-full w-full" />
      </div>
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, color-mix(in oklab, var(--deep) 70%, transparent), color-mix(in oklab, var(--bg) 55%, transparent) 45%, color-mix(in oklab, var(--deep) 88%, transparent))",
        }}
      />
      <div className="pointer-events-none absolute inset-4 border border-[var(--accent)]/55 sm:inset-6" aria-hidden>
        <div className="absolute inset-1.5 border border-[var(--accent)]/20" />
      </div>

      <div className="relative max-w-md">
        <FadeUp delay={0.1}>
          <p className="text-[11px] uppercase tracking-[0.45em] text-[var(--accent)]">Welcome to our wedding</p>
        </FadeUp>
        <h1 className={`${t.nameFont} mt-8 text-6xl font-light leading-[1.05] sm:text-7xl`}>
          <AnimatedText text={groomName} delay={0.5} step={0.06} className="block" />
          <FadeUp delay={1.2} className="my-1 text-5xl italic text-[var(--accent)]">
            &amp;
          </FadeUp>
          <AnimatedText text={brideName} delay={1.4} step={0.06} className="block" />
        </h1>
        <FadeUp delay={2.2}>
          <p className={`${t.headingFont} mx-auto mt-6 max-w-xs text-lg italic leading-relaxed text-[var(--muted)]`}>
            {tx.happyWithYou}
          </p>
        </FadeUp>
        <FadeUp delay={2.6} className="mt-10">
          <p className="text-[10px] uppercase tracking-[0.45em] text-[var(--accent)]">Save the date</p>
          <div className="mt-4 flex items-center justify-center gap-5">
            {[
              [day, tx.day],
              [month, tx.month],
              [year, tx.year],
            ].map(([n, label], i) => (
              <div key={label} className="flex items-center gap-5">
                {i > 0 && <span className="h-10 w-px bg-[var(--accent)]/60" />}
                <div>
                  <div className={`${t.headingFont} text-4xl leading-none`}>{n}</div>
                  <div className="mt-1 text-[9px] uppercase tracking-[0.3em] text-[var(--accent)]">{label}</div>
                </div>
              </div>
            ))}
          </div>
        </FadeUp>
        <ScrollHint className="text-[var(--accent)]" />
      </div>
    </header>
  );
}

/** Truyền thống: đèn lồng đung đưa, mây trôi, chữ Hỷ ánh kim */
function OrientalHero({ template: t, groomName, brideName, shortDate, images, tx }: HeroProps) {
  return (
    <header className="await-open relative -mx-6 flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-6 py-20 text-center">
      {/* Mây tường vân trôi */}
      <Cloud className="drift absolute left-0 top-[12%] w-40 opacity-30" />
      <Cloud className="drift absolute bottom-[14%] right-0 w-48 opacity-25 [animation-delay:-9s]" />
      {/* Đèn lồng */}
      {[
        ["left-[8%]", "0s"],
        ["right-[8%]", "-2s"],
      ].map(([pos, d]) => (
        <div key={pos} className={`sway absolute top-0 ${pos}`} style={{ animationDelay: d }} aria-hidden>
          <Lantern />
        </div>
      ))}

      <FadeUp delay={0.1}>
        <span className="shimmer block text-8xl font-bold leading-none">囍</span>
      </FadeUp>
      <FadeUp delay={0.5}>
        <p className={`${t.headingFont} mt-6 text-xs uppercase tracking-[0.5em] text-[var(--muted)]`}>{tx.ceremony}</p>
      </FadeUp>
      {images[0] !== undefined && (
        <FadeUp delay={0.8} className="relative mt-8">
          <div className="absolute -inset-2 rounded-full border-2 border-dashed border-[var(--accent)]/60" aria-hidden />
          <Photo src={images[0]} className="h-48 w-48 rounded-full border-4 border-[var(--accent)]" />
        </FadeUp>
      )}
      <h1 className={`${t.nameFont} mt-8 text-5xl leading-tight text-[var(--accent)] sm:text-6xl`}>
        <AnimatedText text={groomName} delay={1.2} className="block" />
        <span className="my-1 block text-2xl text-[var(--text)]">♥</span>
        <AnimatedText text={brideName} delay={1.8} className="block" />
      </h1>
      <FadeUp delay={2.4} className="mt-6 flex items-center gap-3 text-[var(--accent)]">
        <span className="h-px w-10 bg-current" />
        <span className={`${t.headingFont} tracking-[0.3em] text-[var(--text)]`}>{shortDate}</span>
        <span className="h-px w-10 bg-current" />
      </FadeUp>
    </header>
  );
}

function Lantern() {
  return (
    <svg viewBox="0 0 60 150" className="w-12 drop-shadow-[0_0_14px_rgba(255,170,60,0.55)] sm:w-14">
      <line x1="30" y1="0" x2="30" y2="40" stroke="var(--accent)" strokeWidth="1.5" />
      <rect x="20" y="38" width="20" height="6" rx="2" fill="var(--accent)" />
      <ellipse cx="30" cy="72" rx="26" ry="30" fill="#d62828" />
      {[-14, 0, 14].map((dx) => (
        <path key={dx} d={`M${30 + dx} 43 Q ${30 + dx * 1.9} 72 ${30 + dx} 101`} stroke="var(--accent)" strokeWidth="1" fill="none" opacity="0.7" />
      ))}
      <text x="30" y="79" textAnchor="middle" fontSize="18" fill="var(--accent)" fontWeight="700">
        囍
      </text>
      <rect x="20" y="100" width="20" height="6" rx="2" fill="var(--accent)" />
      {[24, 30, 36].map((x) => (
        <line key={x} x1={x} y1="106" x2={x} y2="140" stroke="var(--accent)" strokeWidth="1.5" />
      ))}
    </svg>
  );
}

function Cloud({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 60" className={`text-[var(--accent)] ${className}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M10 45 h120 M20 45 c-10 0 -10 -16 2 -16 c0 -14 22 -16 26 -4 c4 -16 30 -16 32 2 c10 -8 26 0 20 14" />
      <path d="M60 30 c0 -8 12 -8 12 0 c0 6 -8 6 -8 2" />
      <path d="M100 52 h50 M110 52 c-6 0 -6 -10 2 -10 c2 -8 16 -8 18 0 c8 -4 14 4 10 10" />
    </svg>
  );
}

/** Vườn hoa: cành lá tự vẽ quanh khung ảnh vòm */
function BotanicalHero({ template: t, groomName, brideName, shortDate, images }: HeroProps) {
  return (
    <header className="await-open flex min-h-[100svh] flex-col items-center justify-center py-14 text-center">
      <FadeUp delay={0.1}>
        <p className={`${t.headingFont} text-sm uppercase tracking-[0.4em] text-[var(--muted)]`}>Save the date</p>
      </FadeUp>
      <div className="relative mt-8 w-60 sm:w-64">
        <FadeUp delay={0.3}>
          <Photo src={images[0] ?? null} className="aspect-[3/4] w-full rounded-t-full shadow-xl" />
        </FadeUp>
        <Branch className="absolute -left-14 -top-8 w-36 text-[var(--accent)]" delay={0.6} />
        <Branch className="absolute -bottom-10 -right-14 w-36 rotate-180 text-[var(--accent)]" delay={1.1} />
      </div>
      <h1 className={`${t.nameFont} mt-12 text-5xl leading-tight text-[var(--accent)] sm:text-6xl`}>
        <AnimatedText text={groomName} delay={1.4} />
        <span className="mx-3 text-3xl text-[var(--text)]">&amp;</span>
        <AnimatedText text={brideName} delay={1.9} />
      </h1>
      <FadeUp delay={2.5}>
        <p className={`${t.headingFont} mt-4 text-xl tracking-[0.25em]`}>{shortDate}</p>
      </FadeUp>
      <ScrollHint />
    </header>
  );
}

/** Lá mọc từ thân: [x, y gốc lá trên thân, góc, độ dài] */
const BRANCH_LEAVES: [number, number, number, number][] = [
  [30, 107, -95, 24],
  [41, 97, 5, 26],
  [54, 85, -92, 27],
  [66, 73, 2, 26],
  [79, 60, -88, 24],
  [92, 47, -2, 22],
  [104, 35, -84, 19],
  [115, 24, -8, 16],
  [127, 12, -46, 16],
];

/** Cành lá: thân tự vẽ (stroke-dash) rồi lá mọc ra lần lượt từ thân */
function Branch({ className = "", delay = 0 }: { className?: string; delay?: number }) {
  return (
    <svg viewBox="-6 -10 160 145" className={className} aria-hidden>
      <g className="draw">
        <path
          d="M10 125 C 40 100, 70 70, 130 10"
          pathLength={1}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinecap="round"
          style={{ animationDelay: `${delay}s` }}
        />
      </g>
      {/* Vị trí và góc đặt ở <g> ngoài: .pop đổi transform-origin nên không được mang thuộc tính transform */}
      {BRANCH_LEAVES.map(([x, y, r, len], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${r}) scale(${len / 24})`}>
          <g className="pop" style={{ transformOrigin: "left center", animationDelay: `${delay + 0.5 + i * 0.12}s` }}>
            <path d="M0 0 C 6 -6.5, 16 -6, 24 0 C 16 4.5, 6 5, 0 0Z" fill="currentColor" opacity={0.6 + (i % 3) * 0.12} />
            <path d="M1 0 Q 12 -1.6 21 -0.2" fill="none" stroke="var(--bg)" strokeWidth="0.6" opacity="0.7" />
          </g>
        </g>
      ))}
    </svg>
  );
}

/** Art deco: tia nắng xoay, ảnh khung bát giác, chữ ánh kim */
function DecoHero({ template: t, groomName, brideName, shortDate, images, tx }: HeroProps) {
  const octagon = "polygon(30% 0,70% 0,100% 30%,100% 70%,70% 100%,30% 100%,0 70%,0 30%)";
  return (
    <header className="await-open relative -mx-6 flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-6 py-16 text-center">
      <div
        className="rays absolute left-1/2 top-[40%] -ml-[75vmax] -mt-[75vmax] h-[150vmax] w-[150vmax] opacity-[0.13]"
        style={{ background: "repeating-conic-gradient(var(--accent) 0 3deg, transparent 3deg 12deg)" }}
        aria-hidden
      />
      <div className="pointer-events-none absolute inset-4 border border-[var(--accent)]/70" aria-hidden>
        <div className="absolute inset-2 border border-[var(--accent)]/30" />
        {["-left-1.5 -top-1.5", "-right-1.5 -top-1.5", "-bottom-1.5 -left-1.5", "-bottom-1.5 -right-1.5"].map((p) => (
          <span key={p} className={`absolute ${p} h-3 w-3 rotate-45 bg-[var(--accent)]`} />
        ))}
      </div>

      <FadeUp delay={0.1}>
        <p className={`${t.headingFont} text-xs uppercase tracking-[0.6em] text-[var(--accent)]`}>◆ The wedding of ◆</p>
      </FadeUp>
      <FadeUp delay={0.4} className="relative mt-8">
        <div className="absolute -inset-2 bg-[var(--accent)]" style={{ clipPath: octagon }} aria-hidden />
        <div className="absolute -inset-1 bg-[var(--bg)]" style={{ clipPath: octagon }} aria-hidden />
        <div style={{ clipPath: octagon }} className="relative">
          <Photo src={images[0] ?? null} className="h-64 w-52" />
        </div>
      </FadeUp>
      <h1 className={`${t.nameFont} mt-10 text-5xl leading-tight sm:text-6xl`}>
        {/* Chữ ánh kim (background-clip: text) không phủ được chữ đang chạy animation từng ký tự,
            nên tên hiện cả khối rồi ánh kim chạy qua */}
        <FadeUp delay={1}>
          <span className="shimmer block">{groomName}</span>
        </FadeUp>
        <FadeUp delay={1.4}>
          <span className={`${t.headingFont} my-2 block text-base uppercase tracking-[0.5em] text-[var(--muted)]`}>{tx.and}</span>
        </FadeUp>
        <FadeUp delay={1.7}>
          <span className="shimmer block">{brideName}</span>
        </FadeUp>
      </h1>
      <FadeUp delay={2.2} className="mt-8 border-y border-[var(--accent)]/60 px-6 py-2">
        <p className={`${t.headingFont} tracking-[0.4em] text-[var(--accent)]`}>{shortDate}</p>
      </FadeUp>
    </header>
  );
}

/** Biển: ảnh trên, các lớp sóng chuyển động, tên phía dưới */
function OceanHero({ template: t, groomName, brideName, shortDate, images }: HeroProps) {
  const wave = "M0 30 Q 75 0 150 30 T 300 30 T 450 30 T 600 30 V60 H0Z";
  return (
    <header className="await-open relative -mx-6 flex min-h-[100svh] flex-col overflow-hidden text-center">
      <div className="relative h-[62svh] overflow-hidden">
        <div className="ken-burns absolute inset-0">
          <Photo src={images[0] ?? null} className="h-full w-full" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[color-mix(in_oklab,var(--accent)_30%,transparent)]" />
        <FadeUp delay={0.2} className="absolute inset-x-0 top-8">
          <p className={`${t.headingFont} text-xs uppercase tracking-[0.5em] text-white drop-shadow`}>Our forever begins</p>
        </FadeUp>
        {/* Ba lớp sóng chạy ngược chiều nhau */}
        {[
          ["wave slow", "opacity-40", "bottom-4"],
          ["wave", "opacity-60", "bottom-1"],
          ["wave slow", "", "-bottom-1"],
        ].map(([anim, op, pos], i) => (
          <div key={i} className={`absolute inset-x-0 ${pos} h-14 overflow-hidden`} aria-hidden>
            <svg viewBox="0 0 600 60" preserveAspectRatio="none" className={`${anim} ${op} h-full w-[200%]`}>
              <path d={wave} fill={i === 2 ? "var(--bg)" : "var(--surface)"} />
            </svg>
          </div>
        ))}
      </div>
      <div className="flex flex-1 flex-col items-center justify-center px-6 pb-10">
        <h1 className={`${t.nameFont} text-5xl leading-tight text-[var(--accent)] sm:text-6xl`}>
          <AnimatedText text={groomName} delay={0.6} />
          <span className="mx-3 text-3xl text-[var(--text)]">&amp;</span>
          <AnimatedText text={brideName} delay={1.1} />
        </h1>
        <FadeUp delay={1.8}>
          <p className={`${t.headingFont} mt-4 text-xl tracking-[0.3em]`}>{shortDate}</p>
        </FadeUp>
        <ScrollHint className="mt-6 text-[var(--accent)]" />
      </div>
    </header>
  );
}

/** Neon: lưới retro chạy về phía chân trời, ảnh viền neon, tên như biển hiệu neon nhấp nháy */
function NeonHero({ template: t, groomName, brideName, shortDate, images }: HeroProps) {
  return (
    <header className="await-open relative -mx-6 flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-6 py-16 text-center">
      <div className="neon-grid" aria-hidden />
      <div className="neon-sun" aria-hidden />
      <FadeUp delay={0.1}>
        <p className={`${t.headingFont} text-[11px] font-medium uppercase tracking-[0.5em] text-[var(--fx)]`}>
          We&apos;re getting married
        </p>
      </FadeUp>
      <FadeUp delay={0.4} className="neon-frame relative mt-8 rounded-[2rem] p-1.5">
        <Photo src={images[0] ?? null} className="h-72 w-56 rounded-[1.6rem] sm:h-80 sm:w-64" />
      </FadeUp>
      <h1 className={`${t.nameFont} neon-text mt-10 text-5xl leading-tight sm:text-6xl`}>
        <AnimatedText text={groomName} delay={1} className="block" />
        <span className="neon-flicker my-1 block text-3xl text-[var(--fx)]">&amp;</span>
        <AnimatedText text={brideName} delay={1.6} className="block" />
      </h1>
      <FadeUp delay={2.3}>
        <p className={`${t.headingFont} neon-cyan mt-6 text-lg font-medium tracking-[0.4em]`}>{shortDate}</p>
      </FadeUp>
      <ScrollHint className="text-[var(--fx)]" />
    </header>
  );
}

/** Thư tay: lá thư viền airmail, ảnh là con tem răng cưa, dấu bưu điện đóng ngày cưới */
function VintageHero({ template: t, groomName, brideName, shortDate, images, tx }: HeroProps) {
  const { day, month, year } = splitDate(shortDate);
  return (
    <header className="await-open flex min-h-[100svh] flex-col items-center justify-center py-12">
      <div className="airmail relative w-full max-w-md p-2.5">
        <div className="relative bg-[var(--surface)] px-6 pb-10 pt-8 text-left">
          <div className="flex items-start justify-between gap-4">
            <FadeUp delay={0.2}>
              <p className={`${t.headingFont} text-sm italic text-[var(--muted)]`}>{tx.dearFriend}</p>
              <p className="mt-1 text-[10px] uppercase tracking-[0.3em] text-[var(--accent)]">{tx.parAvion}</p>
            </FadeUp>
            <FadeUp delay={0.5} className="stamp relative shrink-0 rotate-3">
              <Photo src={images[0] ?? null} className="h-28 w-[5.5rem]" />
            </FadeUp>
          </div>
          {/* Dấu bưu điện */}
          <div className="postmark absolute right-20 top-24" aria-hidden>
            <span className="text-[8px] uppercase tracking-[0.2em]">{tx.bigDay}</span>
            <span className={`${t.headingFont} text-lg font-bold leading-none`}>
              {day}.{month}
            </span>
            <span className="text-[9px] tracking-[0.2em]">{year}</span>
          </div>

          <h1 className={`${t.nameFont} mt-14 text-5xl leading-tight text-[var(--text)]`}>
            <AnimatedText text={groomName} delay={1.2} className="block" />
            <span className="ml-10 block text-3xl text-[var(--accent)]">&amp;</span>
            <AnimatedText text={brideName} delay={1.7} className="ml-6 block" />
          </h1>
          <FadeUp delay={2.3}>
            <p className={`${t.headingFont} mt-6 text-base italic leading-relaxed text-[var(--muted)]`}>
              {tx.vintageLetter}
            </p>
            <p className={`${t.nameFont} mt-4 text-right text-2xl text-[var(--accent)]`}>{tx.withLove}</p>
          </FadeUp>
        </div>
      </div>
      <ScrollHint className="text-[var(--accent)]" />
    </header>
  );
}

/** Màu nước: các mảng màu loang đổi hình, ảnh trong khung hình giọt nước mềm */
function WatercolorHero({ template: t, groomName, brideName, shortDate, images }: HeroProps) {
  return (
    <header className="await-open relative -mx-6 flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-6 py-16 text-center">
      <span className="blob left-[-15%] top-[6%] h-72 w-72" style={{ background: "var(--accent)" }} aria-hidden />
      <span className="blob right-[-20%] top-[30%] h-80 w-80 [animation-delay:-6s]" style={{ background: "var(--fx)" }} aria-hidden />
      <span className="blob bottom-[2%] left-[10%] h-64 w-64 [animation-delay:-11s]" style={{ background: "var(--panel)" }} aria-hidden />

      <FadeUp delay={0.1}>
        <p className={`${t.headingFont} text-sm uppercase tracking-[0.45em] text-[var(--muted)]`}>Save the date</p>
      </FadeUp>
      <FadeUp delay={0.4} className="relative mt-8">
        <div className="blob-frame overflow-hidden shadow-xl">
          <Photo src={images[0] ?? null} className="h-80 w-64" />
        </div>
      </FadeUp>
      <h1 className={`${t.nameFont} relative mt-10 text-5xl leading-tight text-[var(--accent)] sm:text-6xl`}>
        <AnimatedText text={groomName} delay={1} />
        <span className="mx-3 text-3xl text-[var(--text)]">&amp;</span>
        <AnimatedText text={brideName} delay={1.5} />
      </h1>
      <FadeUp delay={2.1}>
        <p className={`${t.headingFont} relative mt-4 text-xl tracking-[0.3em]`}>{shortDate}</p>
      </FadeUp>
      <ScrollHint className="relative" />
    </header>
  );
}

/** Chia đôi kiểu Hàn: ảnh một nửa, chữ dọc, ngày cỡ lớn nét mảnh */
function SplitHero({ template: t, groomName, brideName, shortDate, images, lang }: HeroProps) {
  const { day, month, year } = splitDate(shortDate);
  return (
    <header className="await-open relative -mx-6 grid min-h-[100svh] grid-rows-[58svh_auto] text-left sm:grid-cols-2 sm:grid-rows-1">
      <div className="relative overflow-hidden">
        <div className="ken-burns absolute inset-0">
          <Photo src={images[0] ?? null} className="h-full w-full" />
        </div>
        <p
          className={`${t.headingFont} absolute bottom-6 left-4 text-[10px] font-medium uppercase tracking-[0.6em] text-white [writing-mode:vertical-rl] rotate-180`}
        >
          Wedding invitation
        </p>
      </div>
      <div className="flex flex-col justify-center px-7 py-10">
        <FadeUp delay={0.2}>
          <p className={`${t.headingFont} text-[10px] font-medium uppercase tracking-[0.5em] text-[var(--muted)]`}>The wedding of</p>
        </FadeUp>
        <h1 className={`${t.nameFont} mt-4 text-5xl leading-[1.05]`}>
          <AnimatedText text={groomName} delay={0.6} className="block" />
          <AnimatedText text={`& ${brideName}`} delay={1.1} className="block" />
        </h1>
        <span className="split-line mt-6 block h-px bg-[var(--accent)]" aria-hidden />
        <FadeUp delay={1.8} className="mt-6 flex items-end gap-4">
          <span className={`${t.headingFont} text-6xl font-light leading-none`}>{day}</span>
          <span className={`${t.headingFont} pb-1 text-xs font-medium uppercase leading-relaxed tracking-[0.3em] text-[var(--muted)]`}>
            {monthIn(Number(month), lang)}
            <br />
            {year}
          </span>
        </FadeUp>
      </div>
    </header>
  );
}
