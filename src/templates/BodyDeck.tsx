import type { CSSProperties, ReactNode } from "react";
import { googleCalendarUrl, vietnamParts } from "@/lib/calendar";
import { formatLunarDate } from "@/lib/lunar";
import { SIDE_LABEL, type WeddingEvent } from "@/lib/events";
import { SITE_NAME } from "@/lib/site";
import type { TimelineItem } from "@/lib/timeline";
import type { AlbumStyle } from "@/lib/album";
import Link from "next/link";
import { Countdown } from "./Countdown";
import { Gallery, type GalleryPhoto } from "./Gallery";
import { Photo } from "./Heroes";
import { StationPlayer } from "./MusicPlayer";
import { StoryDeck } from "./StoryDeck";
import type { InvitationData } from "./Invitation";
import { longDateIn, monthYearIn, timeIn, weekdayIn, type InvLang, type InvText } from "./i18n";

const segmenter = new Intl.Segmenter("vi", { granularity: "grapheme" });

/**
 * Chữ hiện dần từng ký tự, từ mờ nhòe sang nét, mỗi lần tấm thiệp chứa nó được mở (story.css .bt-ch).
 * Tách theo grapheme để dấu tiếng Việt đi cùng chữ; mỗi từ giữ trên một dòng. Tắt khi "giảm chuyển động".
 */
export function BlurText({ text, className = "", delay = 0, step = 0.035 }: { text: string; className?: string; delay?: number; step?: number }) {
  let i = 0;
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      {words.map((word, w) => (
        <span key={w} aria-hidden>
          <span className="inline-block whitespace-nowrap">
            {[...segmenter.segment(word)].map(({ segment }, k) => (
              <span key={k} className="bt-ch" style={{ "--d": `${(delay + i++ * step).toFixed(2)}s` } as CSSProperties}>
                {segment}
              </span>
            ))}
          </span>
          {w < words.length - 1 && " "}
        </span>
      ))}
    </span>
  );
}

/** Khối hiện lên (mờ + trượt nhẹ) khi tấm được mở; `d`: giây trễ */
function Rise({ d = 0, className = "", children, id }: { d?: number; className?: string; children: ReactNode; id?: string }) {
  return (
    <div id={id} className={`sd-rise ${className}`} style={{ "--d": `${d}s` } as CSSProperties}>
      {children}
    </div>
  );
}

function Kicker({ n, children, hf }: { n: number; children: ReactNode; hf: string }) {
  return (
    <p className={`${hf} mb-6 text-[10px] font-semibold uppercase tracking-[0.4em] text-[var(--accent)]`}>
      <span className="opacity-60">{String(n).padStart(2, "0")}</span>
      <span className="mx-2 inline-block h-px w-6 translate-y-[-3px] bg-current opacity-40" />
      {children}
    </p>
  );
}

function Pill({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-block rounded-full border border-[var(--accent)] px-4 py-1.5 text-xs text-[var(--accent)] transition hover:bg-[var(--accent)] hover:text-[var(--surface)]"
    >
      {children}
    </a>
  );
}

function Sprig() {
  return (
    <svg viewBox="0 0 120 24" className="mx-auto h-5 w-28 text-[var(--accent)]" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden>
      <path d="M4 12 H48 M72 12 H116" opacity="0.5" />
      <path d="M60 4 C 54 8 54 16 60 20 C 66 16 66 8 60 4 Z" fill="currentColor" opacity="0.8" stroke="none" />
      <path d="M48 12 C 52 6 56 6 58 9 M72 12 C 68 6 64 6 62 9 M48 12 C 52 18 56 18 58 15 M72 12 C 68 18 64 18 62 15" />
    </svg>
  );
}

function Heart({ color, d }: { color: string; d: number }) {
  return (
    <span className="sd-rise" style={{ "--d": `${d}s` } as CSSProperties} title={color}>
      <svg viewBox="0 0 24 24" className="h-12 w-12 drop-shadow-[0_3px_5px_rgba(0,0,0,0.25)]" aria-hidden>
        <path
          d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
          fill={color}
          stroke="color-mix(in oklab, var(--accent) 35%, transparent)"
          strokeWidth="0.6"
        />
      </svg>
    </span>
  );
}

type Props = {
  data: InvitationData;
  hf: string;
  nf: string;
  guestName?: string;
  shortDate: string;
  cover: string | null | undefined;
  timeline: TimelineItem[];
  events: WeddingEvent[];
  primary: WeddingEvent;
  showSide: boolean;
  /** Các lễ ở nơi khác nhau: mỗi lễ có nút chỉ đường riêng */
  multiVenue: boolean;
  /** Tư gia hai họ (đã lọc theo bên khách) */
  familyHomes: { label: string; address: string | null; mapUrl?: string | null }[];
  gallery: GalleryPhoto[];
  album?: { style: AlbumStyle; seconds: number };
  albumSeconds: number;
  rsvp?: ReactNode;
  wishForm?: ReactNode;
  songRequestForm?: ReactNode;
  /** Hộp quà (đã kiểm tra gói); null khi không hiện */
  gift: ReactNode;
  showBranding: boolean;
  tx: InvText;
  lang: InvLang;
};

/**
 * Thân "deck": từng tấm thiệp theo thứ tự lời mời → tên cô dâu chú rể → ảnh vòm + ngày → địa điểm & lịch trình
 * → album → trang phục, khách sạn, quà → xác nhận tham dự → lưu bút, nhạc và lời cảm ơn.
 * Mục nào không có dữ liệu thì bỏ tấm đó. Mỗi tấm giữ id "inv-*" để khung xem trước lật tới đúng tấm.
 */
export function BodyDeck(p: Props) {
  const { data, hf, nf, guestName } = p;
  const { day, month, year } = vietnamParts(data.eventDate);
  const { tx, lang } = p;
  const weekday = weekdayIn(data.eventDate, lang);
  const hasFamilies = data.groomFather || data.groomMother || data.brideFather || data.brideMother;
  const where = `${data.venueName}, ${data.venueAddress}`;
  const cards: { label: string; node: ReactNode }[] = [];
  const add = (label: string, node: (n: number) => ReactNode) => cards.push({ label, node: node(cards.length + 1) });

  add(tx.deckInvite, (n) => (
    <>
      <Kicker n={n} hf={hf}>
        Invitation
      </Kicker>
      <Sprig />
      <p className={`${hf} mt-6 text-[11px] font-semibold uppercase tracking-[0.4em] text-[var(--muted)]`}>
        <BlurText text={tx.invited} />
      </p>
      <p className={`${nf} mt-3 text-5xl leading-tight text-[var(--accent)]`}>
        <BlurText text={guestName || tx.dearGuest} delay={0.5} step={0.06} />
      </p>
      <Rise d={1.1}>
        <p className={`${hf} mx-auto mt-4 max-w-xs text-lg italic leading-relaxed`}>{tx.deckJoin}</p>
        <p className={`${hf} mt-6 text-sm font-semibold uppercase tracking-[0.3em] text-[var(--accent)]`}>{data.eventTitle}</p>
      </Rise>
      {hasFamilies && (
        <Rise d={1.4} className="mt-8 grid grid-cols-[1fr_auto_1fr] gap-4 text-sm">
          {[
            { t: tx.groomFamily, f: data.groomFather, m: data.groomMother, a: data.groomFamilyAddress },
            null,
            { t: tx.brideFamily, f: data.brideFather, m: data.brideMother, a: data.brideFamilyAddress },
          ].map((x, i) =>
            x ? (
              <div key={i}>
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-[var(--accent)]">{x.t}</p>
                {x.f && <p>{tx.mr} {x.f}</p>}
                {x.m && <p>{tx.mrs} {x.m}</p>}
                {x.a && <p className="mt-1 text-xs text-[var(--muted)]">{x.a}</p>}
              </div>
            ) : (
              <span key={i} className="w-px bg-[var(--accent)]/35" aria-hidden />
            ),
          )}
        </Rise>
      )}
      <Rise d={1.7}>
        <p className="mt-10 text-[10px] uppercase tracking-[0.35em] text-[var(--muted)]">{tx.deckTapEdge}</p>
      </Rise>
    </>
  ));

  add(tx.deckCouple, (n) => (
    <div id="inv-couple" className="relative">
      <Kicker n={n} hf={hf}>
        The wedding of
      </Kicker>
      <span className={`${nf} sd-amp pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-[15rem] leading-none text-[var(--accent)]`} aria-hidden>
        &amp;
      </span>
      <div className="relative py-6">
        <p className={`${nf} text-[3.2rem] leading-[1.05]`}>
          <BlurText text={data.groomName} step={0.05} />
        </p>
        <p className={`${nf} my-2 text-4xl text-[var(--accent)]`}>
          <BlurText text="&" delay={0.6} />
        </p>
        <p className={`${nf} text-[3.2rem] leading-[1.05]`}>
          <BlurText text={data.brideName} delay={0.8} step={0.05} />
        </p>
      </div>
      {data.coupleStory && (
        <Rise d={1.6}>
          <p className={`${hf} mx-auto mt-6 max-w-sm whitespace-pre-line text-lg italic leading-relaxed text-[var(--muted)]`}>{data.coupleStory}</p>
        </Rise>
      )}
    </div>
  ));

  add(tx.deckDate, (n) => (
    <div id="inv-ceremony">
      <Kicker n={n} hf={hf}>
        Save the date
      </Kicker>
      <Rise className="relative mx-auto w-[72%] max-w-[15rem]">
        <span className="absolute -inset-2 rounded-t-full border border-[var(--accent)]/45" aria-hidden />
        <span className="absolute -inset-4 rounded-t-full border border-[var(--accent)]/20" aria-hidden />
        <Photo src={p.cover} className="relative aspect-[3/4] w-full overflow-hidden rounded-t-full" />
      </Rise>
      <p className={`${hf} mt-9 text-xs font-semibold uppercase tracking-[0.35em] text-[var(--accent)]`}>
        <BlurText text={data.eventTitle} delay={0.4} />
      </p>
      <div className={`${hf} mx-auto mt-5 grid max-w-xs grid-cols-[1fr_auto_1fr] items-center gap-4`}>
        <span className="border-y border-current/35 py-2 text-[11px] font-semibold uppercase tracking-[0.25em]">
          <BlurText text={weekday} delay={0.7} />
        </span>
        <span className="text-6xl leading-none">
          <BlurText text={String(day).padStart(2, "0")} delay={0.9} step={0.12} />
        </span>
        <span className="border-y border-current/35 py-2 text-[11px] font-semibold uppercase tracking-[0.25em]">
          <BlurText text={timeIn(data.eventDate, lang)} delay={1.1} />
        </span>
      </div>
      <Rise d={1.3}>
        <p className={`${hf} mt-3 text-sm uppercase tracking-[0.3em]`}>
          {monthYearIn(month, year, lang)}
        </p>
        {lang === "vi" && <p className="mt-1 text-sm italic text-[var(--muted)]">(Tức {formatLunarDate(data.eventDate)})</p>}
        <p className={`${hf} mt-6 text-xl font-semibold`}>{data.venueName}</p>
        <p className="mt-1 text-sm text-[var(--muted)]">{data.venueAddress}</p>
        {data.message && <p className={`${hf} mx-auto mt-5 max-w-sm whitespace-pre-line italic leading-relaxed`}>{data.message}</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Pill href={data.mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where)}`}>{tx.directions}</Pill>
          <Pill href={googleCalendarUrl({ title: tx.weddingOf(data.groomName, data.brideName), start: data.eventDate, location: where })}>
            {tx.addToCalendar}
          </Pill>
        </div>
      </Rise>
    </div>
  ));

  add(tx.deckVenue, (n) => (
    <div id="inv-venue">
      <Kicker n={n} hf={hf}>
        The day
      </Kicker>
      <p className={`${nf} text-4xl text-[var(--accent)]`}>
        <BlurText text={tx.deckCountdown} />
      </p>
      <Rise d={0.6} className="mt-6">
        <Countdown target={data.eventDate.toISOString()} nf={hf} />
      </Rise>
      {p.timeline.length > 0 && (
        <Rise d={0.9} className="mt-9">
          <p className={`${hf} mb-5 text-xs font-semibold uppercase tracking-[0.35em] text-[var(--muted)]`}>{tx.schedule}</p>
          <ol className="mx-auto max-w-xs">
            {p.timeline.map((item, i) => (
              <li key={i} className="sd-rise grid grid-cols-[4.5rem_auto_1fr] items-center gap-3 text-left" style={{ "--d": `${1 + i * 0.15}s` } as CSSProperties}>
                <span className={`${hf} text-right text-xl text-[var(--accent)]`}>{item.time}</span>
                <span className="relative flex h-10 w-3 justify-center" aria-hidden>
                  <span className="absolute inset-y-0 w-px border-l border-dashed border-[var(--accent)]/50" />
                  <span className="relative mt-auto mb-auto h-2.5 w-2.5 rotate-45 bg-[var(--accent)]" />
                </span>
                <span>{item.title}</span>
              </li>
            ))}
          </ol>
        </Rise>
      )}
      {p.events.length > 1 && (
        <Rise d={1.2} id="inv-events" className="mt-9 space-y-3 text-left">
          <p className={`${hf} text-center text-xs font-semibold uppercase tracking-[0.35em] text-[var(--muted)]`}>{tx.eventsTitle}</p>
          {p.events.map((e, i) => (
            <div key={i} className={`border-l-2 py-1 pl-4 ${e === p.primary ? "border-[var(--accent)]" : "border-[var(--accent)]/30"}`}>
              <p className={`${hf} text-lg`}>
                {e.title}
                {p.showSide && e.side !== "both" && <span className="ml-2 text-[10px] uppercase tracking-wider text-[var(--accent)]">{SIDE_LABEL[e.side]}</span>}
              </p>
              <p className="text-sm">
                {timeIn(e.date, lang)} · {longDateIn(e.date, lang)}
              </p>
              <p className="text-xs text-[var(--muted)]">
                {e.venueName} · {e.venueAddress}
              </p>
              {p.multiVenue && (
                <a
                  href={e.mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${e.venueName}, ${e.venueAddress}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-block text-xs font-semibold text-[var(--accent)] underline underline-offset-4"
                >
                  {tx.directions} →
                </a>
              )}
            </div>
          ))}
        </Rise>
      )}
      <Rise d={1.3} className="mt-8 overflow-hidden rounded-lg border border-[var(--accent)]/25">
        <iframe
          title={tx.mapTo(data.venueName)}
          src={`https://www.google.com/maps?q=${encodeURIComponent(where)}&output=embed`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="block h-52 w-full border-0"
        />
      </Rise>
      {p.familyHomes.length > 0 && (
        <Rise d={1.4} className="mt-9 space-y-3 text-left">
          <p className={`${hf} text-center text-xs font-semibold uppercase tracking-[0.35em] text-[var(--muted)]`}>{tx.familyHomes}</p>
          {p.familyHomes.map((h) => (
            <div key={h.label} className="border-l-2 border-[var(--accent)]/30 py-1 pl-4">
              <p className={`${hf} text-lg`}>{h.label}</p>
              {h.address && <p className="text-xs text-[var(--muted)]">{h.address}</p>}
              <a
                href={h.mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(h.address ?? "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-block text-xs font-semibold text-[var(--accent)] underline underline-offset-4"
              >
                {tx.directions} →
              </a>
            </div>
          ))}
        </Rise>
      )}
    </div>
  ));

  if (p.gallery.length > 1) {
    add(tx.deckAlbum, (n) => (
      <div id="inv-album">
        <Kicker n={n} hf={hf}>
          Our moments
        </Kicker>
        <p className={`${nf} mb-6 text-4xl text-[var(--accent)]`}>
          <BlurText text={tx.albumTitle} />
        </p>
        <Gallery photos={p.gallery} kind={p.album?.style ?? "auto"} seconds={p.albumSeconds} layout="vintage" captionFont={nf} />
      </div>
    ));
  }

  const hasDress = !!data.dressCode || data.dressColors.length > 0;
  const hasHotel = !!data.hotelName && data.hotelShown !== false;
  if (hasDress || hasHotel || p.gift) {
    add(tx.deckMore, (n) => (
      <div>
        <Kicker n={n} hf={hf}>
          Details
        </Kicker>
        {hasDress && (
          <div id="inv-dress">
            <p className={`${nf} text-4xl text-[var(--accent)]`}>
              <BlurText text={tx.dressTitle} />
            </p>
            {data.dressCode && (
              <Rise d={0.5}>
                <p className="mx-auto mt-3 max-w-xs whitespace-pre-line text-[var(--muted)]">{data.dressCode}</p>
              </Rise>
            )}
            {data.dressColors.length > 0 && (
              <div className="mt-5 flex flex-wrap justify-center gap-1.5">
                {data.dressColors.map((c, i) => (
                  <Heart key={i} color={c} d={0.6 + i * 0.12} />
                ))}
              </div>
            )}
          </div>
        )}
        {hasHotel && (
          <Rise d={0.9} id="inv-hotel" className={hasDress ? "mt-10 border-t border-[var(--accent)]/20 pt-8" : ""}>
            <p className={`${hf} text-xs font-semibold uppercase tracking-[0.35em] text-[var(--muted)]`}>{tx.hotelTitle}</p>
            <p className={`${hf} mt-2 text-2xl`}>{data.hotelName}</p>
            {data.hotelAddress && <p className="mx-auto mt-1 max-w-xs whitespace-pre-line text-sm text-[var(--muted)]">{data.hotelAddress}</p>}
            <div className="mt-4">
              <Pill
                href={data.hotelUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${data.hotelName} ${data.hotelAddress ?? ""}`)}`}
              >
                {tx.viewHotel}
              </Pill>
            </div>
          </Rise>
        )}
        {p.gift && (
          <Rise d={1.1} id="inv-gift" className={hasDress || hasHotel ? "mt-10 border-t border-[var(--accent)]/20 pt-8" : ""}>
            <p className={`${hf} mb-5 text-xs font-semibold uppercase tracking-[0.35em] text-[var(--muted)]`}>{tx.giftTitle}</p>
            {p.gift}
          </Rise>
        )}
      </div>
    ));
  }

  if (p.rsvp) {
    add(tx.deckRsvp, (n) => (
      <div className="text-left">
        <div className="text-center">
          <Kicker n={n} hf={hf}>
            RSVP
          </Kicker>
          <p className={`${nf} mb-6 text-4xl text-[var(--accent)]`}>
            <BlurText text={tx.deckWillYouCome} />
          </p>
        </div>
        <Rise d={0.5}>{p.rsvp}</Rise>
      </div>
    ));
  }

  add(tx.deckWishes, (n) => (
    <div>
      <Kicker n={n} hf={hf}>
        With love
      </Kicker>
      {(p.wishForm || data.wishes.length > 0) && (
        <div className="text-left">
          <p className={`${nf} mb-5 text-center text-4xl text-[var(--accent)]`}>
            <BlurText text={tx.guestbookTitle} />
          </p>
          {p.wishForm}
          {data.wishes.length > 0 && (
            <ul className="mt-5 max-h-72 space-y-3 overflow-y-auto pr-1">
              {data.wishes.map((w) => (
                <li key={w.id} className="border-l-2 border-[var(--accent)]/40 py-1 pl-3">
                  <p className="text-sm font-semibold text-[var(--accent)]">{w.name}</p>
                  <p className="whitespace-pre-line text-sm">{w.message}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {(data.tracks.length > 0 || p.songRequestForm) && (
        <div id="inv-music" className="mt-10 border-t border-[var(--accent)]/20 pt-8">
          <p className={`${hf} mb-5 text-xs font-semibold uppercase tracking-[0.35em] text-[var(--muted)]`}>{tx.musicTitle}</p>
          {data.tracks.length > 0 && <StationPlayer headingFont={hf} />}
          {p.songRequestForm && <div className="mt-6 text-left">{p.songRequestForm}</div>}
        </div>
      )}
      <div className="mt-10">
        <Sprig />
        <p className={`${nf} mt-4 text-5xl text-[var(--accent)]`}>
          <BlurText text="Thank you!" delay={0.3} />
        </p>
        <p className="mt-2 text-[var(--muted)]">{tx.thanksLine}</p>
        <p className={`${nf} mt-3 text-2xl`}>
          {data.groomName} &amp; {data.brideName}
        </p>
        <p className="mt-1 text-xs tracking-[0.3em] text-[var(--muted)]">{p.shortDate}</p>
        {p.showBranding && (
          <p className="mt-8 text-xs text-[var(--muted)] opacity-70">
            {tx.madeWith}{" "}
            <Link href="/" prefetch={false} className="underline">
              {SITE_NAME}
            </Link>
          </p>
        )}
      </div>
    </div>
  ));

  return <StoryDeck labels={cards.map((c) => c.label)} cards={cards.map((c) => c.node)} />;
}
