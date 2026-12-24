import type { CSSProperties, ReactNode } from "react";
import { CRAFT_DEFAULT } from "./craft-paint";
import { FlowerPic } from "./Decor";
import type { Template } from "./index";
import { makeMotif, shapePath } from "./motif";
import { samplePhotoOf } from "./sample-photo";
import "./skins.css";
import "./europe.css";
import "./bodies.css";
import "./modern.css";
import "./photo.css";
import "./collage.css";

/**
 * Ảnh minh họa thu nhỏ (3:4) của một mẫu, vẽ bằng HTML/CSS theo màu và bố cục của mẫu.
 * Không dùng hook nên dùng được cả ở server lẫn client component.
 */
export function TemplateThumb({ template: t, className = "", photo }: { template: Template; className?: string; /** Ảnh thay cho ảnh minh họa (vd ảnh cưới của chính khách trong form) */ photo?: string }) {
  const c = t.colors;
  const style = {
    "--bg": c.bg,
    "--surface": c.surface,
    "--text": c.text,
    "--muted": c.muted,
    "--accent": c.accent,
    "--deep": c.deep ?? `color-mix(in oklab, ${c.accent} 55%, black)`,
    "--panel": c.panel ?? `color-mix(in oklab, ${c.accent} 80%, black)`,
    "--seal": t.seal ?? c.accent,
    "--paper": t.paper ?? c.surface,
    // Ảnh minh họa trong public/mau (xem CREDITS.md)
    "--thumb-photo": `url(${photo ?? `/mau/${samplePhotoOf(t)}-sm.webp`})`,
  } as CSSProperties;

  return (
    <div
      style={style}
      className={`relative aspect-[3/4] w-full overflow-hidden bg-[var(--bg)] text-[var(--text)] ${className}`}
      aria-hidden
    >
      {t.body === "deck" ? <DeckThumb t={t} /> : <Body t={t} />}
      {t.decor && t.layout !== "floral" && t.layout !== "atelier" && <ThumbDecor t={t} />}
    </div>
  );
}

/** Thân "xem từng tấm": nền nhung tối, thanh tiến trình, tấm giấy mép xé có ảnh vòm và chữ "&" lớn mờ */
function DeckThumb({ t }: { t: Template }) {
  const seal = t.seal ?? t.colors.accent;
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(120% 70% at 50% 15%, color-mix(in oklab, ${t.colors.bg} 80%, white), ${t.colors.bg} 60%)` }}
    >
      <div className="absolute inset-x-3 top-2 flex gap-0.5">
        {[1, 1, 0.3, 0.3, 0.3].map((o, i) => (
          <span key={i} className="h-[2px] flex-1 rounded bg-white" style={{ opacity: o }} />
        ))}
      </div>
      <div className="eu-paper eu-deckle absolute inset-x-[12%] bottom-[8%] top-[9%] flex flex-col items-center px-2 pt-3">
        <span className="absolute inset-1 border border-[var(--accent)]/25" />
        <span className={`${t.nameFont} absolute inset-x-0 top-[30%] text-center text-[5rem] leading-none text-[var(--accent)] opacity-[0.07]`}>&amp;</span>
        <p className={`${t.headingFont} text-[5px] uppercase tracking-[0.35em] text-[var(--accent)]`}>Save the date</p>
        <Pic className="mt-1.5 h-[46%] w-[54%] rounded-t-full" />
        <Names t={t} className="mt-1 text-base text-[var(--accent)]" />
        <p className={`${t.headingFont} mt-0.5 grid grid-cols-[1fr_auto_1fr] items-center gap-1 text-[5px] uppercase tracking-[0.2em]`}>
          <span className="border-y border-current/40 py-0.5">Thứ 2</span>
          <span className="text-sm leading-none">20</span>
          <span className="border-y border-current/40 py-0.5">18:00</span>
        </p>
      </div>
      <span
        className="absolute bottom-[4%] right-[8%] h-7 w-7 rounded-full shadow-[0_3px_5px_rgba(0,0,0,0.4)]"
        style={{
          background: `radial-gradient(circle at 35% 30%, color-mix(in oklab, ${seal} 70%, white), ${seal} 45%, color-mix(in oklab, ${seal} 60%, black))`,
        }}
      />
    </div>
  );
}

/** Hai cụm hoa thật ở góc cho mẫu có decor (floral tự vẽ hoa trong Body) */
function ThumbDecor({ t }: { t: Template }) {
  const [a, b] = [t.decor!.flowers[0], t.decor!.flowers[1 % t.decor!.flowers.length]];
  return (
    <>
      <FlowerPic name={a} className="absolute -left-5 -top-4 w-20 -rotate-12 drop-shadow" />
      <FlowerPic name={b} className="absolute left-8 -top-3 w-9 rotate-12" />
      <FlowerPic name={a} className="absolute -bottom-5 -right-5 w-20 rotate-[160deg] -scale-x-100 drop-shadow" />
    </>
  );
}

/** Khối ảnh giả */
function Pic({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <div
      className={`bg-cover bg-center ${className}`}
      style={{
        backgroundImage:
          "var(--thumb-photo), linear-gradient(160deg, color-mix(in oklab, var(--accent) 55%, var(--surface)), color-mix(in oklab, var(--accent) 15%, var(--bg)))",
        ...style,
      }}
    />
  );
}

function Names({ t, className = "" }: { t: Template; className?: string }) {
  return <div className={`${t.nameFont} text-center leading-tight ${className}`}>Khang &amp; Hà</div>;
}

function Lines({ n = 3, className = "" }: { n?: number; className?: string }) {
  return (
    <div className={`space-y-1 ${className}`}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="mx-auto h-[3px] rounded bg-current opacity-25" style={{ width: `${80 - i * 15}%` }} />
      ))}
    </div>
  );
}

function Center({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`absolute inset-0 flex flex-col items-center justify-center ${className}`}>{children}</div>;
}

function Body({ t }: { t: Template }) {
  switch (t.layout) {
    case "forest":
      return (
        <>
          <Pic className="absolute inset-0 opacity-50" />
          <div className="absolute inset-0 bg-[color-mix(in_oklab,var(--bg)_70%,transparent)]" />
          <div className="absolute inset-[6%] border border-[var(--accent)]/60" />
          <Center className="gap-1.5 px-3">
            <p className="text-[6px] uppercase tracking-[0.3em] text-[var(--accent)]">Welcome to our wedding</p>
            <Names t={t} className="text-2xl" />
            <div className="mt-1 flex items-center gap-2 text-[8px] text-[var(--accent)]">
              <span>20</span>
              <span className="h-3 w-px bg-current" />
              <span>12</span>
              <span className="h-3 w-px bg-current" />
              <span>2027</span>
            </div>
          </Center>
        </>
      );
    case "oriental":
      return (
        <>
          <div className="absolute inset-[5%] rounded border-2 border-[var(--accent)]" />
          <div className="absolute inset-[9%] rounded border border-[var(--accent)]/50" />
          {[18, 82].map((x) => (
            <div key={x} className="absolute top-0 flex flex-col items-center" style={{ left: `${x}%`, translate: "-50% 0" }}>
              <span className="h-3 w-px bg-[var(--accent)]" />
              <span className="h-5 w-4 rounded-[45%] bg-[#d42a2a] shadow-[0_0_6px_#f59e0b]" />
            </div>
          ))}
          <Center className="gap-2">
            <span className="shimmer text-4xl font-bold">囍</span>
            <Names t={t} className="text-lg text-[var(--accent)]" />
            <p className="text-[7px] tracking-[0.2em]">20 . 12 . 2027</p>
          </Center>
        </>
      );
    case "botanical":
      return (
        <>
          <Center className="gap-2 pt-2">
            <div className="relative">
              <Pic className="h-24 w-16 rounded-t-full" />
              <Leaf className="absolute -left-4 -top-2 h-10 w-10 text-[var(--accent)]" />
              <Leaf className="absolute -bottom-3 -right-4 h-10 w-10 rotate-180 text-[var(--accent)]" />
            </div>
            <Names t={t} className="mt-1 text-xl text-[var(--accent)]" />
            <p className="text-[7px] tracking-[0.2em] text-[var(--muted)]">20 . 12 . 2027</p>
          </Center>
        </>
      );
    case "deco":
      return (
        <>
          <div
            className="absolute left-1/2 top-[38%] h-[160%] w-[160%] -translate-x-1/2 -translate-y-1/2 opacity-20"
            style={{ background: "repeating-conic-gradient(var(--accent) 0 4deg, transparent 4deg 14deg)" }}
          />
          <div className="absolute inset-[6%] border border-[var(--accent)]" />
          <Center className="gap-2">
            <Pic
              className="h-20 w-16"
              style={{ clipPath: "polygon(30% 0,70% 0,100% 30%,100% 70%,70% 100%,30% 100%,0 70%,0 30%)" }}
            />
            <Names t={t} className="shimmer text-xl" />
            <p className="text-[7px] uppercase tracking-[0.3em] text-[var(--accent)]">◆ 20.12.2027 ◆</p>
          </Center>
        </>
      );
    case "ocean":
      return (
        <>
          <Pic className="absolute inset-x-0 top-0 h-[58%]" />
          <svg viewBox="0 0 120 20" preserveAspectRatio="none" className="absolute inset-x-0 top-[50%] h-6 w-full">
            <path d="M0 10 Q15 0 30 10 T60 10 T90 10 T120 10 V20 H0Z" fill="var(--bg)" />
          </svg>
          <div className="absolute inset-x-0 bottom-[8%] text-center">
            <Names t={t} className="text-xl text-[var(--accent)]" />
            <p className="mt-1 text-[7px] tracking-[0.2em] text-[var(--muted)]">20 . 12 . 2027</p>
          </div>
        </>
      );
    case "cinema":
      return (
        <>
          <Pic className="absolute inset-0 opacity-70" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/40" />
          <div className="absolute inset-x-0 top-0 h-[8%] bg-black" />
          <div className="absolute inset-x-0 bottom-0 h-[8%] bg-black" />
          <div className="absolute inset-x-0 bottom-[14%] text-center text-white">
            <p className="text-[6px] uppercase tracking-[0.4em] opacity-70">A love story</p>
            <Names t={t} className="text-2xl" />
            <p className="text-[7px] tracking-[0.3em] text-[var(--accent)]">20 . 12 . 2027</p>
          </div>
        </>
      );
    case "polaroid":
      return (
        <Center className="gap-3">
          <div className="relative h-24 w-full">
            {[
              "-rotate-12 -translate-x-8",
              "rotate-[10deg] translate-x-8",
              "z-10 rotate-1",
            ].map((pos, i) => (
              <div
                key={i}
                className={`absolute left-1/2 top-0 -ml-9 w-[4.5rem] bg-white p-1 pb-4 shadow-md ${pos}`}
              >
                <Pic className="aspect-square w-full" />
              </div>
            ))}
          </div>
          <Names t={t} className="text-lg" />
        </Center>
      );
    case "magazine":
      return (
        <>
          <Pic className="absolute inset-0" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/60" />
          <p className={`${t.headingFont} absolute inset-x-0 top-[6%] text-center text-5xl font-bold uppercase leading-none text-white`}>
            Love
          </p>
          <div className="absolute bottom-[7%] left-[8%] text-white">
            <p className="mb-1 w-fit bg-[var(--accent)] px-1 text-[6px] uppercase tracking-widest">Độc quyền</p>
            <div className={`${t.nameFont} text-lg italic leading-tight`}>
              Khang
              <br />&amp; Hà
            </div>
          </div>
        </>
      );
    case "neon":
      return (
        <>
          <div
            className="absolute inset-x-0 bottom-0 h-[45%] opacity-60"
            style={{
              background:
                "repeating-linear-gradient(90deg, var(--accent) 0 1px, transparent 1px 14px), repeating-linear-gradient(0deg, var(--accent) 0 1px, transparent 1px 10px)",
              maskImage: "linear-gradient(to top, black, transparent)",
            }}
          />
          <div className="absolute left-1/2 top-[22%] h-16 w-16 -translate-x-1/2 rounded-full bg-gradient-to-b from-[#ffd36e] to-[#ff4fa3] opacity-80" />
          <Center className="gap-1 pt-10">
            <Names t={t} className="text-2xl text-white [text-shadow:0_0_6px_var(--accent),0_0_14px_var(--accent)]" />
            <p className="text-[7px] uppercase tracking-[0.3em] text-[#7cf7ff] [text-shadow:0_0_6px_#7cf7ff]">20 . 12 . 2027</p>
          </Center>
        </>
      );
    case "vintage":
      return (
        <>
          <div
            className="absolute inset-[5%] border-[3px] border-transparent"
            style={{
              borderImage:
                "repeating-linear-gradient(45deg, #c0392b 0 6px, var(--surface) 6px 12px, #2c5aa0 12px 18px, var(--surface) 18px 24px) 3",
            }}
          />
          <div className="absolute right-[12%] top-[11%] h-9 w-8 rotate-6 border-2 border-dotted border-[var(--muted)] bg-[var(--surface)] p-0.5">
            <Pic className="h-full w-full" />
          </div>
          <div className="absolute right-[26%] top-[18%] h-8 w-8 rounded-full border border-[var(--accent)]/60" />
          <Center className="gap-1.5 px-4 pt-6">
            <Names t={t} className="text-2xl text-[var(--accent)]" />
            <Lines n={3} className="w-full text-[var(--muted)]" />
            <p className="text-[7px] tracking-[0.2em] text-[var(--muted)]">20 . 12 . 2027</p>
          </Center>
        </>
      );
    case "watercolor":
      return (
        <>
          <div className="absolute -left-6 -top-6 h-24 w-24 rounded-full bg-[var(--accent)] opacity-25 blur-xl" />
          <div className="absolute -bottom-6 -right-4 h-24 w-28 rounded-full bg-[var(--fx,var(--accent))] opacity-20 blur-xl" />
          <Center className="gap-2">
            <Pic className="h-24 w-20 rounded-[48%_52%_45%_55%/55%_45%_55%_45%]" />
            <Names t={t} className="text-xl text-[var(--accent)]" />
            <p className="text-[7px] tracking-[0.2em] text-[var(--muted)]">20 . 12 . 2027</p>
          </Center>
        </>
      );
    case "split":
      return (
        <>
          <Pic className="absolute inset-y-0 left-0 w-1/2" />
          <div className="absolute inset-y-[10%] left-1/2 w-px bg-[var(--accent)]" />
          <div className="absolute inset-y-0 right-0 flex w-1/2 flex-col items-center justify-center gap-2 px-2">
            <div className={`${t.nameFont} text-center text-lg leading-tight`}>
              Khang
              <br />
              <span className="text-[var(--accent)]">&amp;</span>
              <br />
              Hà
            </div>
            <p className="text-[6px] tracking-[0.2em] text-[var(--muted)]">20.12.2027</p>
          </div>
        </>
      );
    case "floral": {
      const fl = t.decor?.flowers ?? ["rose-pink", "peony-blush", "fern"];
      const [a, b, c] = [fl[0], fl[1 % fl.length], fl[2 % fl.length]];
      return (
        <Center className="gap-2">
          <div className="relative">
            <span className="absolute -inset-1.5 rounded-t-full border border-[var(--accent)]/40" />
            <Pic className="relative h-28 w-20 rounded-t-full" />
            <FlowerPic name={c} className="absolute -right-6 -top-5 w-12 rotate-45" />
            <FlowerPic name={a} className="absolute -right-8 -top-3 w-16 drop-shadow" />
            <FlowerPic name={b} className="absolute -right-2 top-8 w-8" />
            <FlowerPic name={a} className="absolute -bottom-4 -left-8 w-16 -scale-x-100 drop-shadow" />
            <FlowerPic name={b} className="absolute -left-3 bottom-7 w-8" />
          </div>
          <Names t={t} className="mt-3 text-xl text-[var(--accent)]" />
          <p className="text-[7px] tracking-[0.2em] text-[var(--muted)]">20 . 12 . 2027</p>
        </Center>
      );
    }
    case "minimal":
      return (
        <div className="absolute inset-0 flex flex-col px-[9%] py-[10%]">
          <div className="flex justify-between text-[5px] uppercase tracking-[0.3em] text-[var(--muted)]">
            <span>The wedding of</span>
            <span>20.12</span>
          </div>
          <div className="mt-1 h-px w-full bg-[var(--text)]" />
          <div className={`${t.nameFont} mt-3 text-2xl leading-[0.95]`}>
            Khang
            <span className={`${t.headingFont} my-0.5 block text-[10px] italic text-[var(--accent)]`}>and</span>
            <span className="block text-right">Hà</span>
          </div>
          <div className="relative mt-auto self-end">
            <span className="absolute -left-1.5 -top-1.5 h-full w-full border border-[var(--text)]/50" />
            <Pic className="relative h-16 w-12 grayscale-[30%]" />
          </div>
          <div className="mt-2 h-px w-full bg-[var(--text)]" />
        </div>
      );
    case "luxe":
      return (
        <>
          <div className="absolute inset-[5%] border border-[var(--accent)]/50" />
          <Center className="gap-2">
            <p className={`${t.headingFont} shimmer text-3xl leading-none`}>K&amp;H</p>
            <div className="relative">
              <span className="luxe-ring absolute -inset-2 rounded-full" />
              <Pic className="h-16 w-16 rounded-full" />
            </div>
            <Names t={t} className="mt-1 text-lg" />
            <p className="text-[7px] tracking-[0.3em] text-[var(--accent)]">◆ 20.12.2027 ◆</p>
          </Center>
        </>
      );
    case "atelier": {
      const fl = t.decor?.flowers ?? ["rose-cream", "peony-blush", "fern"];
      return (
        <div className="eu-linen absolute inset-0">
          <FlowerPic name={fl[2 % fl.length]} className="eu-object absolute -left-6 -top-5 w-20 -rotate-[30deg]" />
          <FlowerPic name={fl[0]} className="eu-object absolute -left-4 top-0 w-16" />
          <div className="eu-paper eu-card-shadow absolute left-[20%] top-[14%] h-[70%] w-[62%] rotate-[5deg]" />
          <div className="eu-paper eu-card-shadow absolute left-[16%] top-[12%] flex h-[72%] w-[64%] -rotate-[2deg] flex-col items-center px-2 pt-2.5">
            <span className="absolute inset-1 border border-[var(--accent)]/30" />
            <Pic className="aspect-[4/5] w-[72%] border-2 border-white" />
            <p className={`${t.headingFont} mt-1.5 text-center text-[7px] uppercase leading-tight tracking-[0.25em]`}>
              Khang
              <br />
              <span className={`${t.nameFont} text-[10px] normal-case tracking-normal text-[var(--accent)]`}>&amp;</span>
              <br />
              Hà
            </p>
          </div>
          <FlowerPic name={fl[1 % fl.length]} className="eu-object absolute -bottom-4 -right-5 w-16 rotate-[150deg]" />
          <span
            className="absolute bottom-[10%] right-[12%] h-9 w-9 rounded-full shadow-[0_3px_5px_rgba(0,0,0,0.35)]"
            style={{
              background: `radial-gradient(circle at 35% 30%, color-mix(in oklab, ${t.seal ?? t.colors.accent} 70%, white), ${t.seal ?? t.colors.accent} 45%, color-mix(in oklab, ${t.seal ?? t.colors.accent} 60%, black))`,
            }}
          >
            <span className="absolute inset-[18%] rounded-full border border-white/30" />
          </span>
        </div>
      );
    }
    case "arch":
      return (
        <div className="vn-paper absolute inset-0">
          <Center className="gap-1.5 px-4">
            <p className="text-[5px] font-semibold uppercase tracking-[0.4em] text-[var(--accent)]">The wedding of</p>
            <Names t={t} className="text-lg" />
            <div className="relative mt-1">
              <span className="absolute -inset-1.5 rounded-t-full border border-[var(--accent)]/50" />
              <span className="absolute -inset-[11px] rounded-t-full border border-[var(--accent)]/20" />
              <Pic className="relative h-20 w-[3.75rem] rounded-t-full" />
            </div>
            <div className={`${t.headingFont} mt-2 flex items-center gap-1.5 text-[6px] uppercase`}>
              <span className="border-y border-current/40 px-0.5 py-0.5">Thứ 2</span>
              <span className="text-base leading-none">20</span>
              <span className="border-y border-current/40 px-0.5 py-0.5">12.2027</span>
            </div>
          </Center>
        </div>
      );
    case "songhy":
      return (
        <div className="absolute inset-0 bg-[var(--panel)] text-[#e8c77e]">
          <span className="vn-songhy-pattern absolute inset-0" />
          <div className="absolute inset-[5%] border border-current/50" />
          <Center className="gap-1.5">
            <p className="text-[5px] font-semibold uppercase tracking-[0.4em]">Lễ thành hôn</p>
            <div className="relative">
              <Pic className="h-16 w-16 rounded-full border-2 border-[#e8c77e]" />
              <span className="absolute -bottom-2 left-1/2 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full border border-[#e8c77e] bg-[var(--panel)] text-[10px] font-bold">
                囍
              </span>
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <span className={`${t.nameFont} text-sm text-[#fff4dc]`}>Khang</span>
              <span className="text-lg font-bold">囍</span>
              <span className={`${t.nameFont} text-sm text-[#fff4dc]`}>Hà</span>
            </div>
            <p className="text-[6px] tracking-[0.25em]">20 . 12 . 2027</p>
          </Center>
        </div>
      );
    case "cover":
      return (
        <>
          <Pic className="absolute inset-x-0 top-0 h-[72%]" />
          <div className="absolute inset-x-0 top-0 h-[72%] bg-gradient-to-b from-black/40 via-transparent to-black/70" />
          <p className="absolute inset-x-0 top-[6%] text-center text-[5px] font-semibold uppercase tracking-[0.45em] text-white">Thiệp mời cưới</p>
          <div className="absolute inset-x-0 top-[48%] text-center text-white">
            <Names t={t} className="text-xl" />
            <p className="mt-0.5 text-[6px] tracking-[0.35em]">20.12.2027</p>
          </div>
          <div className="vn-paper absolute inset-x-0 bottom-0 flex h-[28%] flex-col items-center justify-center gap-1">
            <p className={`${t.nameFont} text-sm text-[var(--accent)]`}>Forever &amp; Always</p>
            <Lines n={2} className="w-2/3 text-[var(--muted)]" />
          </div>
        </>
      );
    case "seoul":
      return (
        <div className="absolute inset-0 flex flex-col px-3 pt-2.5 text-left">
          <p className={`${t.headingFont} flex justify-between border-b border-current/25 pb-0.5 text-[4px] uppercase tracking-[0.3em]`}>
            <span>Vol. 2027</span>
            <span>The wedding issue</span>
          </p>
          <div className="relative mt-1.5 bg-[var(--surface)] p-[3px] shadow-sm">
            <Pic className="h-[5.5rem] w-full" />
            <span className="absolute right-1.5 top-2 text-[4px] uppercase tracking-[0.3em] text-white [writing-mode:vertical-rl]">Our wedding day</span>
          </div>
          <p className={`${t.nameFont} mt-2 text-base font-light leading-none`}>Minh Khang</p>
          <p className={`${t.headingFont} text-[6px] italic text-[var(--accent)]`}>and</p>
          <p className={`${t.nameFont} text-base font-light leading-none`}>Thu Hà</p>
          <p className={`${t.headingFont} mt-auto mb-2 grid grid-cols-3 border-y border-current/25 py-0.5 text-[4px] uppercase tracking-[0.2em]`}>
            <span>20.12.27</span>
            <span>Thứ 2</span>
            <span>10:30</span>
          </p>
        </div>
      );
    case "scrapbook":
      return (
        <div className="md-dots-page absolute inset-0">
          <p className={`${t.nameFont} md-label absolute left-1/2 top-[5%] -translate-x-1/2 -rotate-3 px-2 text-[9px] text-[var(--accent)]`}>save the date ♡</p>
          <div className="absolute left-[16%] top-[19%] w-[58%] -rotate-[4deg] bg-white p-1 pb-3 shadow-md">
            <span className="md-tape md-tape-top !h-2 !w-7" />
            <Pic className="aspect-[4/5] w-full" />
          </div>
          <div className="absolute right-[6%] top-[14%] w-[30%] rotate-[9deg] bg-white p-[3px] pb-2 shadow-md">
            <Pic className="aspect-square w-full" />
          </div>
          <div className="absolute bottom-[24%] left-[6%] w-[28%] -rotate-[11deg] bg-white p-[3px] pb-2 shadow-md">
            <Pic className="aspect-square w-full" />
          </div>
          <Names t={t} className="absolute inset-x-0 bottom-[10%] text-center text-base" />
          <span className="absolute bottom-[3%] right-[8%] grid h-7 w-7 place-content-center rounded-full border border-dashed border-[var(--accent)] text-[4px] font-bold text-[var(--accent)] -rotate-12">
            20.12
          </span>
        </div>
      );
    case "boarding":
      return (
        <Center className="px-3">
          <div className="w-full overflow-hidden rounded-md bg-[var(--surface)] text-left shadow-md">
            <p className="flex justify-between bg-[var(--accent)] px-1.5 py-0.5 text-[4px] font-semibold uppercase tracking-[0.2em] text-[var(--surface)]">
              <span>✈ Love Airlines</span>
              <span>Boarding pass</span>
            </p>
            <Pic className="h-12 w-full" />
            <div className={`${t.headingFont} grid grid-cols-[1fr_auto_1fr] items-center px-1.5 pt-1`}>
              <span className="text-sm font-bold leading-none">KHA</span>
              <span className="text-[7px] text-[var(--accent)]">✈</span>
              <span className="text-right text-sm font-bold leading-none">THA</span>
            </div>
            <div className="grid grid-cols-3 gap-0.5 px-1.5 py-1 text-[4px] uppercase">
              <span>Ngày<br /><b className="text-[5px]">20.12</b></span>
              <span>Giờ<br /><b className="text-[5px]">10:30</b></span>
              <span>Cổng<br /><b className="text-[5px]">♥</b></span>
            </div>
            <div className="mx-1.5 border-t border-dashed border-current/40" />
            <div className="md-barcode mx-1.5 my-1 h-3" />
          </div>
        </Center>
      );
    case "filmcal":
      return (
        <div className="absolute inset-0">
          <div className="md-film absolute inset-x-0 top-[10%] flex -rotate-3 gap-1 !py-2.5 px-1">
            {[0, 1, 2].map((i) => (
              <Pic key={i} className="h-10 flex-1 rounded-[1px]" />
            ))}
          </div>
          <Names t={t} className="absolute inset-x-0 top-[44%] text-center text-base" />
          <div className="absolute inset-x-[22%] bottom-[6%] rotate-1 bg-[var(--surface)] px-1.5 py-1 text-center shadow-md">
            <p className={`${t.headingFont} text-[6px]`}>Tháng 12</p>
            <div className="mt-0.5 grid grid-cols-7 gap-[1px] text-[3.5px]">
              {Array.from({ length: 28 }, (_, i) => (
                <span key={i} className={i === 19 ? "rounded-full border border-[var(--accent)] font-bold text-[var(--accent)]" : "opacity-60"}>
                  {i + 1}
                </span>
              ))}
            </div>
          </div>
        </div>
      );
    case "ribbon":
      return (
        <>
          <Pic className="absolute inset-0" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/70" />
          <span className="absolute inset-1.5 border border-white/80" />
          <svg viewBox="0 0 120 92" className="absolute left-1/2 top-0 w-12 -translate-x-1/2 text-[var(--accent)] drop-shadow" fill="currentColor">
            <path d="M57 34 C 52 50, 44 66, 34 82 L 45 78 L 49 90 C 56 70, 60 52, 60 36 Z M63 34 C 68 50, 76 66, 86 82 L 75 78 L 71 90 C 64 70, 60 52, 60 36 Z M60 31 C 42 8, 8 10, 12 30 C 16 48, 44 44, 60 31 Z M60 31 C 78 8, 112 10, 108 30 C 104 48, 76 44, 60 31 Z" />
            <ellipse cx="60" cy="32" rx="7.5" ry="9" />
          </svg>
          <p className="absolute inset-x-0 top-[24%] text-center text-[4.5px] font-semibold uppercase tracking-[0.4em] text-white">We&apos;re getting married</p>
          <div className="absolute inset-x-0 bottom-[8%] text-center text-white">
            <Names t={t} className="text-xl" />
            <p className="mt-0.5 text-[5px] tracking-[0.3em]">THỨ 2 · 20.12.2027</p>
          </div>
        </>
      );
    case "heartframe":
      return (
        <Center className="gap-1 px-3">
          <p className={`${t.nameFont} text-[10px] text-[var(--accent)]`}>Save our date</p>
          <div className="relative aspect-[100/90] w-[78%]">
            <Pic className="ph-heart-mask absolute inset-0" />
            <svg viewBox="-4 -4 108 98" className="absolute -inset-[4%] h-[108%] w-[108%] text-[var(--accent)]" fill="none" stroke="currentColor" strokeWidth="1.2">
              <path d="M50 88 C 22 68, 2 50, 2 28 C 2 12, 14 2, 28 2 C 38 2, 46 8, 50 17 C 54 8, 62 2, 72 2 C 86 2, 98 12, 98 28 C 98 50, 78 68, 50 88 Z" />
            </svg>
          </div>
          <Names t={t} className="mt-1 text-lg" />
          <p className={`${t.headingFont} grid grid-cols-[1fr_auto_1fr] items-center gap-1 text-[4.5px] uppercase tracking-[0.2em]`}>
            <span className="border-y border-[var(--accent)]/40 py-0.5">Thứ 2</span>
            <span className="text-sm leading-none text-[var(--accent)]">20</span>
            <span className="border-y border-[var(--accent)]/40 py-0.5">12 · 2027</span>
          </p>
        </Center>
      );
    case "hyred":
      return (
        <div className="ph-hy absolute inset-0 text-[#fbe9c6]">
          <div className="ph-valance absolute inset-x-0 top-0 h-3" style={{ backgroundSize: "0.8rem 0.6rem, auto" }} />
          <Center className="gap-1 pt-3">
            <span className="grid h-5 w-5 place-content-center rounded-full border border-[#e8c77e] bg-[var(--accent)] text-[10px] text-[#f6d98f]">囍</span>
            <div className="relative w-[46%] rounded-t-full border border-[#e8c77e]/70 p-[2px]">
              <Pic className="aspect-[3/4] w-full rounded-t-full" />
              <span className="absolute -left-[22%] -top-1 bottom-0 w-[22%] rounded-br-[60%_18%] bg-[repeating-linear-gradient(90deg,color-mix(in_oklab,var(--accent)_55%,black)_0_25%,var(--accent)_50%,color-mix(in_oklab,var(--accent)_55%,black)_75%)]" />
              <span className="absolute -right-[22%] -top-1 bottom-0 w-[22%] rounded-bl-[60%_18%] bg-[repeating-linear-gradient(90deg,color-mix(in_oklab,var(--accent)_55%,black)_0_25%,var(--accent)_50%,color-mix(in_oklab,var(--accent)_55%,black)_75%)]" />
            </div>
            <p className="text-[4.5px] font-semibold uppercase tracking-[0.4em] text-[#e8c77e]">Lễ thành hôn</p>
            <Names t={t} className="text-base" />
            <p className="text-[5px] tracking-[0.25em]">20.12.2027</p>
          </Center>
        </div>
      );
    case "stamp":
      return (
        <div className="ph-stamp-page absolute inset-0">
          <p className="absolute inset-x-0 top-[5%] text-center text-[4px] font-semibold uppercase tracking-[0.35em] text-[var(--accent)]">Bưu chính tình yêu</p>
          <div className="ph-stamp-shadow absolute left-[20%] top-[13%] w-[52%] -rotate-3">
            <div className="ph-stamp" style={{ ["--r" as string]: "2.5px" }}>
              <Pic className="aspect-[4/5] w-full" />
            </div>
          </div>
          <span className="absolute right-[10%] top-[10%] grid h-9 w-9 -rotate-12 place-content-center rounded-full border-2 border-[var(--accent)] text-center text-[5px] font-bold leading-tight text-[var(--accent)] opacity-80">
            20.12
            <br />
            2027
          </span>
          <div className="absolute inset-x-[14%] bottom-[9%] text-left">
            <p className="text-[4px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]">Thân gửi bạn, từ</p>
            <p className={`${t.nameFont} border-b border-dashed border-current/35 text-base leading-tight`}>Minh Khang</p>
            <p className={`${t.nameFont} border-b border-dashed border-current/35 text-base leading-tight`}>
              <span className="text-[var(--accent)]">&amp;</span> Thu Hà
            </p>
          </div>
        </div>
      );
    case "glass":
      return (
        <>
          <Pic className="absolute inset-0" />
          <div className="ph-leak absolute inset-0" style={{ animation: "none" }} />
          <p className="absolute inset-x-3 top-2.5 flex justify-between text-[4px] font-semibold uppercase tracking-[0.35em] text-white">
            <span>Save the date</span>
            <span>2027</span>
          </p>
          <div className="ph-glass-card absolute inset-x-2.5 bottom-3 rounded-xl p-2 text-left text-white" style={{ animation: "none" }}>
            <p className={`${t.nameFont} text-base leading-none`}>Minh Khang</p>
            <p className={`${t.nameFont} pl-4 text-base leading-tight`}>&amp; Thu Hà</p>
            <p className="mt-1 grid grid-cols-3 border-t border-white/30 pt-1 text-center text-[5px]">
              <span>20.12</span>
              <span>10:30</span>
              <span>Hà Nội</span>
            </p>
          </div>
        </>
      );
    case "diptych":
      return (
        <Center className="gap-1.5 px-3">
          <p className="text-[4px] font-semibold uppercase tracking-[0.4em] text-[var(--accent)]">Two hearts · One day</p>
          <div className="relative grid w-full grid-cols-2 gap-1">
            <Pic className="aspect-[3/5] w-full rounded-t-full" style={{ backgroundImage: "url(/mau/groom-sm.webp)" }} />
            <Pic className="mt-3 aspect-[3/5] w-full rounded-b-full" style={{ backgroundImage: "url(/mau/bride-sm.webp)" }} />
            <span className="absolute left-1/2 top-1/2 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-content-center rounded-full border border-[var(--accent)]/50 bg-[var(--surface)] text-center shadow">
              <span className={`${t.nameFont} text-sm leading-none text-[var(--accent)]`}>&amp;</span>
              <span className="text-[3.5px] font-semibold">20.12.27</span>
            </span>
          </div>
          <p className={`${t.nameFont} grid w-full grid-cols-2 text-center text-sm`}>
            <span>Khang</span>
            <span>Thu Hà</span>
          </p>
        </Center>
      );
    case "mosaic":
      return (
        <Center className="gap-[3px] px-2.5">
          <p className="mb-0.5 flex w-full justify-between text-[4px] font-semibold uppercase tracking-[0.35em] text-[var(--accent)]">
            <span>The wedding of</span>
            <span>2027</span>
          </p>
          <div className="grid w-full grid-cols-3 grid-rows-2 gap-[3px]" style={{ aspectRatio: "3 / 2.2" }}>
            <Pic className="col-span-2 row-span-2 rounded-tl-lg" />
            <Pic className="rounded-tr-lg" style={{ backgroundImage: "url(/mau/groom-sm.webp)" }} />
            <Pic style={{ backgroundImage: "url(/mau/bouquet-sm.webp)" }} />
          </div>
          <div className="w-full rounded-[2px_10px_2px_10px] bg-[var(--surface)] py-1.5 shadow-sm">
            <Names t={t} className="text-base" />
            <p className="text-[5px] tracking-[0.25em] text-[var(--accent)]">20 . 12 . 2027</p>
          </div>
          <div className="grid w-full grid-cols-3 gap-[3px]" style={{ aspectRatio: "3 / 1.15" }}>
            <Pic className="rounded-bl-lg" style={{ backgroundImage: "url(/mau/bride-sm.webp)" }} />
            <Pic style={{ backgroundImage: "url(/mau/rings-sm.webp)" }} />
            <Pic className="rounded-br-lg" style={{ backgroundImage: "url(/mau/roses-sm.webp)" }} />
          </div>
        </Center>
      );
    case "triptych":
      return (
        <Center className="gap-1 px-3">
          <p className={`${t.nameFont} text-[10px] text-[var(--accent)]`}>Save the date</p>
          <div className="grid w-full grid-cols-[1fr_1.25fr_1fr] items-end gap-1">
            <Pic className="mb-2 aspect-[2/3.3] w-full rounded-t-full" style={{ backgroundImage: "url(/mau/groom-sm.webp)" }} />
            <Pic className="aspect-[2/3.3] w-full rounded-t-full" />
            <Pic className="mb-2 aspect-[2/3.3] w-full rounded-t-full" style={{ backgroundImage: "url(/mau/bride-sm.webp)" }} />
          </div>
          <Names t={t} className="mt-1 text-lg" />
          <p className="text-[5px] tracking-[0.25em] text-[var(--accent)]">20 . 12 . 2027</p>
          <div className="flex gap-1">
            {["rings", "bouquet", "roses"].map((id) => (
              <Pic key={id} className="h-3.5 w-3.5 rounded-full" style={{ backgroundImage: `url(/mau/${id}-sm.webp)` }} />
            ))}
          </div>
        </Center>
      );
    case "clothesline":
      return (
        <div className="cl-line absolute inset-0">
          <Center className="gap-1 px-2">
            <p className={`${t.nameFont} text-[10px] text-[var(--accent)]`}>Our little moments</p>
            {[
              ["white", "groom", "bouquet"],
              ["bride", "rings", "roses"],
            ].map((row, r) => (
              <div key={r} className="relative w-full pt-1">
                <svg viewBox="0 0 100 14" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-3 w-full text-[var(--muted)]">
                  <path d="M0 2 Q 50 18 100 2" fill="none" stroke="currentColor" strokeWidth="0.8" vectorEffect="non-scaling-stroke" />
                </svg>
                <div className="grid grid-cols-3 gap-1.5">
                  {row.map((id, i) => (
                    <div key={id} className="bg-white p-[2px] pb-1.5 shadow-sm" style={{ marginTop: i === 1 ? 4 : 0, rotate: `${[-5, 3, -3][i] * (r ? -1 : 1)}deg` }}>
                      <Pic className="aspect-square w-full" style={{ backgroundImage: `url(/mau/${id}-sm.webp)` }} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <Names t={t} className="mt-1 text-base" />
            <p className="text-[5px] tracking-[0.25em]">♥ 20.12.2027 ♥</p>
          </Center>
        </div>
      );
    case "grid6":
      return (
        <Center className="gap-1 px-2.5">
          <p className="text-[4px] font-semibold uppercase tracking-[0.45em] text-[var(--muted)]">— Save the date —</p>
          <div className="grid w-full grid-cols-3 gap-[2px]">
            {["white", "groom", "bouquet"].map((id) => (
              <Pic key={id} className="aspect-square" style={{ backgroundImage: `url(/mau/${id}-sm.webp)` }} />
            ))}
          </div>
          <Names t={t} className="my-1 text-lg" />
          <p className="-mt-1 mb-1 text-[5px] uppercase tracking-[0.3em]">Thứ 2 · 20.12.2027</p>
          <div className="grid w-full grid-cols-3 gap-[2px]">
            {["bride", "rings", "roses"].map((id) => (
              <Pic key={id} className="aspect-square" style={{ backgroundImage: `url(/mau/${id}-sm.webp)` }} />
            ))}
          </div>
        </Center>
      );
    case "layered":
      return (
        <>
          <Pic className="absolute inset-x-0 top-0 h-[58%]" />
          <div className="absolute inset-x-0 top-[38%] h-[20%] bg-gradient-to-t from-[var(--bg)] to-transparent" />
          <p className="absolute inset-x-2.5 top-2 flex justify-between text-[4px] font-semibold uppercase tracking-[0.35em] text-white">
            <span>The wedding of</span>
            <span>2027</span>
          </p>
          <div className="absolute left-[8%] top-[44%] w-[36%] -rotate-6 border-2 border-[var(--surface)] shadow">
            <Pic className="aspect-[3/4] w-full" style={{ backgroundImage: "url(/mau/groom-sm.webp)" }} />
          </div>
          <div className="absolute right-[8%] top-[50%] w-[36%] rotate-[4deg] border-2 border-[var(--surface)] shadow">
            <Pic className="aspect-[3/4] w-full" style={{ backgroundImage: "url(/mau/bride-sm.webp)" }} />
          </div>
          <div className="absolute inset-x-0 bottom-[5%] text-center">
            <Names t={t} className="text-lg" />
            <p className="text-[5px] tracking-[0.25em] text-[var(--accent)]">20 . 12 . 2027</p>
          </div>
        </>
      );
    // Nghề Việt: vòng hoa của mẫu quanh ảnh (thẻ trong bộ sưu tập dùng ảnh chụp thật, đây chỉ là bản thay thế)
    case "theu":
    case "kham":
    case "moc":
    case "lam": {
      const m = makeMotif({ groom: "Khang", bride: "Thu Hà", date: "20", salt: t.id }, "frame");
      const tones = (t.craft ?? CRAFT_DEFAULT[t.layout]).tones;
      return (
        <Center className="gap-1 px-3">
          <div className="relative w-[78%]" style={{ aspectRatio: "100 / 142" }}>
            <Pic className="absolute inset-[18%_21%_24%] rounded-[50%]" />
            <svg viewBox="0 0 100 142" className="absolute inset-0 h-full w-full">
              {m.shapes.map((s, i) =>
                s.k === "dot" ? null : s.k === "stem" ? (
                  <path key={i} d={shapePath(s)} fill="none" stroke={tones[s.a]} strokeWidth={s.w} />
                ) : (
                  <path key={i} d={shapePath(s)} fill={tones[s.b]} stroke={tones[s.a]} strokeWidth="0.3" />
                ),
              )}
            </svg>
          </div>
          <Names t={t} className="text-lg" />
        </Center>
      );
    }
    default:
      return (
        <Center className="gap-2 px-4">
          <div className="relative">
            <span className="absolute -inset-1.5 rounded-t-full border border-[var(--accent)]/50" />
            <Pic className="relative h-24 w-[4.5rem] rounded-t-full border-2 border-[var(--surface)]" />
          </div>
          <Names t={t} className="mt-1 text-xl" />
          <p className="text-[7px] tracking-[0.2em] text-[var(--accent)]">20 . 12 . 2027</p>
          <Lines n={2} className="w-full text-[var(--muted)]" />
        </Center>
      );
  }
}

function Leaf({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="currentColor">
      <path d="M4 36 C 14 26, 22 18, 36 4" stroke="currentColor" strokeWidth="1.2" fill="none" />
      <ellipse cx="13" cy="27" rx="6" ry="2.4" transform="rotate(-55 13 27)" />
      <ellipse cx="20" cy="18" rx="6" ry="2.4" transform="rotate(-25 20 18)" />
      <ellipse cx="28" cy="12" rx="5" ry="2" transform="rotate(-60 28 12)" />
    </svg>
  );
}
