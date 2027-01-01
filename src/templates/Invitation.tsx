import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { ALBUM_SECONDS_DEFAULT, type AlbumStyle } from "@/lib/album";
import { googleCalendarUrl, monthGrid, vietnamParts } from "@/lib/calendar";
import { formatLunarDate } from "@/lib/lunar";
import { SITE_NAME } from "@/lib/site";
import { readTimeline } from "@/lib/timeline";
import { eventsFor, type Side, type WeddingEvent } from "@/lib/events";
import { mediaUrl, photoUrl, type InvitationPhoto } from "@/lib/media";
import { chosenSectionPhoto, parseSectionPhotos, resolveSectionPhoto, resolveSectionPhotoList, withFit, withSlot } from "@/lib/section-photos";
import type { PlayerTrack } from "@/lib/tracks";
import { bankName, vietQrPayload } from "@/lib/vietqr";
import { Countdown } from "./Countdown";
import { DecorDivider, DecorFrame, DecorHero } from "./Decor";
import { Effects } from "./Effects";
import { Gallery, type GalleryPhoto } from "./Gallery";
import { GiftBox, type GiftAccount } from "./GiftBox";
import { Hero, Photo } from "./Heroes";
import { CraftDivider, craftOf } from "./HeroesCraft";
import { Interactions } from "./Interactions";
import { MusicButton, MusicProvider, StationPlayer } from "./MusicPlayer";
import { AlreadyOpen, Opening } from "./Opening";
import { OpeningVideo } from "./OpeningVideo";
import { CloseInvitation, PhotoOpening } from "./PhotoOpening";
import { PHOTO_OPENINGS } from "./photo-openings";
import { bodyOf, type Body, type Effect, type Template } from "./index";
import * as FONTS from "./fonts";
import { flowerUrl, type Flower } from "./flowers";
import { DateRow } from "./HeroesVN";
import { BodyDeck } from "./BodyDeck";
import { INV_TEXT, eventTitleIn, longDateIn, monthIn, monthYearIn, shortDateIn, timeIn, weekdayIn, weekdaysShort, type InvLang, type InvText } from "./i18n";
import { InvLangProvider } from "./InvLang";
import { LangSwitch } from "./LangSwitch";
import "./skins.css";
import "./europe.css";
import "./bodies.css";
import "./story.css";
import "./modern.css";
import "./photo.css";
import "./collage.css";
import "./craft.css";
import "./shot.css";

/** Bố cục tự vẽ hoa hoặc lấy ảnh tràn màn hình: không rải hoa trang trí lên phần mở đầu */
const NO_HERO_DECOR = new Set<Template["layout"]>(["floral", "cover", "songhy", "ribbon", "glass", "hyred", "mosaic", "grid6", "layered", "clothesline", "theu", "kham", "moc", "anhcuoi"]);
/** Tên ô của từng ảnh đầu thiệp, theo thứ tự `images` của Hero */
const HERO_SLOTS = ["hero", "hero2", "hero3", "hero4", "hero5", "hero6"] as const;

export type InvitationData = {
  groomName: string;
  brideName: string;
  eventTitle: string;
  eventDate: Date;
  venueName: string;
  venueAddress: string;
  mapUrl: string | null;
  message: string | null;
  coupleStory: string | null;
  groomFather: string | null;
  groomMother: string | null;
  groomFamilyAddress: string | null;
  brideFather: string | null;
  brideMother: string | null;
  brideFamilyAddress: string | null;
  /** Link Google Maps tới tư gia hai họ (khối "Tư gia hai họ" ở mục Địa điểm) */
  groomFamilyMapUrl?: string | null;
  brideFamilyMapUrl?: string | null;
  dressCode: string | null;
  dressColors: string[];
  /** Khách sạn gợi ý (không bắt buộc) */
  hotelName?: string | null;
  hotelAddress?: string | null;
  hotelUrl?: string | null;
  /** false = cặp đôi tắt mục khách sạn (giữ thông tin nhưng không hiện) */
  hotelShown?: boolean;
  timeline: unknown;
  groomBankBin: string | null;
  groomBankAccount: string | null;
  groomBankHolder: string | null;
  brideBankBin: string | null;
  brideBankAccount: string | null;
  brideBankHolder: string | null;
  groomQrKey?: string | null;
  brideQrKey?: string | null;
  wishes: { id: string; name: string; message: string; createdAt: Date }[];
  /** Ảnh đã sắp xếp; ảnh đầu tiên là ảnh bìa */
  photos: InvitationPhoto[];
  groomPhotoId: string | null;
  bridePhotoId: string | null;
  sectionPhotos?: unknown;
  /** Danh sách phát của Trạm phát nhạc (đã xếp thứ tự) */
  tracks: PlayerTrack[];
  /** Lễ chính dành cho bên nào; các lễ khác (Json). Xem src/lib/events.ts */
  eventSide?: string;
  extraEvents?: unknown;
  /** Bản tiếng Anh do cặp đôi nhập (thiệp tiếng Anh / song ngữ); trống thì dùng bản tiếng Việt */
  messageEn?: string | null;
  coupleStoryEn?: string | null;
  dressCodeEn?: string | null;
  eventTitleEn?: string | null;
};

type Props = {
  template: Template;
  data: InvitationData;
  showBranding: boolean;
  showGiftBox: boolean;
  /** Tên khách lấy từ link mời riêng (?khach=...) */
  guestName?: string;
  /** Form xác nhận tham dự; để trống khi xem trước mẫu */
  rsvp?: ReactNode;
  /** Form gửi lời chúc; để trống khi xem trước mẫu */
  wishForm?: ReactNode;
  /** Form yêu cầu bài hát (Trạm phát nhạc); để trống khi chủ thiệp tắt tính năng này */
  songRequestForm?: ReactNode;
  /** Xáo thứ tự danh sách phát mỗi lần khách mở thiệp (Wedding.musicShuffle) */
  shuffleMusic?: boolean;
  /** Kiểu album và số giây tự chuyển ảnh (Wedding.albumStyle / albumSeconds); bỏ trống = theo mẫu, 4 giây */
  album?: { style: AlbumStyle; seconds: number };
  /** Xem trước mẫu: chưa có ảnh thì hiện ô minh họa để thấy bố cục */
  placeholders?: boolean;
  /** Xem trước trực tiếp trong form sửa thiệp: bỏ màn mở đầu, không tự cuộn, không tự phát nhạc */
  preview?: boolean;
  /** Xem trước kèm màn mở (nút "Xem thử màn mở" của form); bình thường xem trước vào thẳng thiệp */
  previewOpening?: boolean;
  /** Video mở thiệp của cặp đôi (gói có PLANS.videoOpening): thay cho màn mở đầu của mẫu */
  openingVideo?: { src: string; poster?: string };
  /** Link mời riêng cho khách nhà trai / nhà gái (?ben=): chỉ hiện lễ của bên đó và lễ chung */
  side?: Exclude<Side, "both">;
  /** Ngôn ngữ khách đang xem (src/templates/i18n.ts) */
  lang?: InvLang;
  /** Thiệp song ngữ: hiện nút VI / EN */
  langSwitch?: boolean;
};

/** Bố cục có lớp giấy nhám phủ toàn trang */
const GRAIN: Template["layout"][] = ["forest", "polaroid", "botanical", "vintage", "watercolor", "floral"];

/** font-family thật của một class next/font (để CSS dùng font tên cho nhãn chữ thảo: var(--nf)) */
function fontFamilyOf(className: string) {
  for (const f of Object.values(FONTS) as { className?: string; style?: { fontFamily?: string } }[]) {
    if (f?.className === className) return f.style?.fontFamily;
  }
  return undefined;
}

/** Nhánh lá/hoa thật đặt đầu mỗi mục của thân "vn": ưu tiên lá, không có thì lấy hoa chính */
const FOLIAGE: Flower[] = ["fern", "leaf-dark", "anemone-leaf"];
function sprigOf(t: Template) {
  const list = t.decor?.flowers ?? [];
  return list.find((f) => FOLIAGE.includes(f)) ?? list[0];
}

/** Hạt bung ra khi chạm vào thiệp, hợp với hiệu ứng nền */
const TAP_GLYPH: Record<Effect, string> = {
  petals: "♥",
  hearts: "♥",
  sparkles: "✦",
  stars: "✦",
  snow: "❄",
  leaves: "❦",
  fireflies: "✦",
  bubbles: "○",
  confetti: "✦",
  lanterns: "✦",
  gold: "✦",
  butterflies: "❀",
  balloons: "♥",
  blossoms: "❀",
  dandelion: "✻",
  feathers: "❦",
  none: "♥",
};

/**
 * Bố cục chung cho mọi mẫu thiệp. Màu, font, hoa văn lấy từ `template`;
 * phần mở đầu và album theo `template.layout`; kiểu khung các mục ở skins.css (.skin-{layout}).
 */
export function Invitation({
  template,
  data: rawData,
  showBranding,
  showGiftBox,
  guestName,
  rsvp,
  wishForm,
  songRequestForm,
  shuffleMusic,
  album,
  placeholders,
  preview,
  previewOpening,
  side,
  lang = "vi",
  langSwitch = false,
  openingVideo,
}: Props) {
  const tx = INV_TEXT[lang];
  const en = lang === "en";
  // Tiếng Anh: chữ cặp đôi nhập dùng bản tiếng Anh nếu có; tên lễ hay gặp dịch sẵn
  const source: InvitationData = en
    ? {
        ...rawData,
        eventTitle: eventTitleIn(rawData.eventTitle, lang, rawData.eventTitleEn),
        message: rawData.messageEn?.trim() || rawData.message,
        coupleStory: rawData.coupleStoryEn?.trim() || rawData.coupleStory,
        dressCode: rawData.dressCodeEn?.trim() || rawData.dressCode,
      }
    : rawData;
  // Nhiều lễ: bìa, khung ngày cưới, đếm ngược, bản đồ dùng lễ chính của bên khách này
  const events = eventsFor(source, side);
  if (en) for (const e of events.list) e.title = eventTitleIn(e.title, lang);
  const p = events.primary;
  const data: InvitationData = {
    ...source,
    eventTitle: p.title,
    eventDate: p.date,
    venueName: p.venueName,
    venueAddress: p.venueAddress,
    mapUrl: p.mapUrl,
  };
  // Mục Địa điểm: các lễ tổ chức ở nơi khác nhau thì mỗi nơi một bản đồ (lễ chính đứng đầu)
  const venues: { venueName: string; venueAddress: string; mapUrl: string | null; titles: string[] }[] = [];
  for (const e of [p, ...events.list.filter((e) => e !== p)]) {
    const key = (x: { venueName: string; venueAddress: string }) =>
      `${x.venueName}|${x.venueAddress}`.toLowerCase().replace(/\s+/g, " ").trim();
    const same = venues.find((v) => key(v) === key(e));
    if (same) {
      if (!same.titles.includes(e.title)) same.titles.push(e.title);
      same.mapUrl ||= e.mapUrl;
    } else venues.push({ venueName: e.venueName, venueAddress: e.venueAddress, mapUrl: e.mapUrl, titles: [e.title] });
  }
  // Tư gia hai họ: link riêng của một bên (?ben=) chỉ hiện nhà bên đó
  const familyHomes = [
    { show: side !== "bride", label: tx.groomHome, address: data.groomFamilyAddress, mapUrl: data.groomFamilyMapUrl },
    { show: side !== "groom", label: tx.brideHome, address: data.brideFamilyAddress, mapUrl: data.brideFamilyMapUrl },
  ].filter((h) => h.show && (h.address?.trim() || h.mapUrl));
  const { colors, headingFont: hf, nameFont: nf } = template;
  const deep = colors.deep ?? `color-mix(in oklab, ${colors.accent} 55%, black)`;
  const style = {
    "--bg": colors.bg,
    "--surface": colors.surface,
    "--text": colors.text,
    "--muted": colors.muted,
    "--accent": colors.accent,
    "--deep": deep,
    "--env": deep,
    "--panel": colors.panel ?? `color-mix(in oklab, ${colors.accent} 80%, black)`,
    "--fx": template.effectColor ?? colors.accent,
    "--seal": template.seal ?? colors.accent,
    "--paper": template.paper ?? colors.surface,
    "--nf": fontFamilyOf(nf),
  } as CSSProperties;
  // Kiểu thân thiệp: mỗi kiểu một cấu trúc mục khác nhau (bodies.css)
  const body = bodyOf(template);
  const sprig = sprigOf(template);
  // Mục chủ thiệp ẩn khi tự thiết kế (design.ts)
  const hidden = new Set(template.hide ?? []);
  if (body === "vn" && sprig) (style as Record<string, string>)["--vn-sprig"] = `url(${flowerUrl(sprig)})`;
  // Thân "bộ thiệp giấy" và bố cục atelier đặt trên nền vải lanh
  const linen = body === "suite" || (template.layout === "atelier" && body !== "deck");

  const d = vietnamParts(data.eventDate);
  const shortDate = `${String(d.day).padStart(2, "0")} . ${String(d.month).padStart(2, "0")} . ${d.year}`;
  const timeline = readTimeline(data.timeline);
  const photoOpening = template.photoOpening ? PHOTO_OPENINGS[template.photoOpening] : undefined;

  const heroSlot = resolveSectionPhoto(data.sectionPhotos, "hero", data.photos, null);
  const invitationSlot = resolveSectionPhoto(data.sectionPhotos, "invitation", data.photos, null);
  const coupleSlot = resolveSectionPhoto(data.sectionPhotos, "couple", data.photos, null);
  const countdownSlot = resolveSectionPhoto(data.sectionPhotos, "countdown", data.photos, null);
  const giftSlot = resolveSectionPhoto(data.sectionPhotos, "gift", data.photos, null);

  // Ảnh: [0] là ảnh bìa. Xem trước mẫu mà chưa có ảnh thì dùng ô minh họa (null).
  const usePlaceholders = !!placeholders && data.photos.length === 0;
  // Khung xem trước của form: mỗi ảnh mang tên ô của nó để bấm vào là đổi đúng ô (withSlot); thiệp thật thì không
  const tag = (url: string | null | undefined, slot: string) => (preview ? withSlot(url, slot) : (url ?? null));
  const baseHero: (string | null)[] = data.photos.slice(0, 3).map((p) => photoUrl(p.storageKey, "lg"));
  if (heroSlot) {
    const heroUrl = withFit(photoUrl(heroSlot.photo.storageKey, "lg"), heroSlot);
    baseHero[0] = heroUrl;
  }
  // Ảnh phụ đầu thiệp 2, 3 (mẫu polaroid, đôi ảnh, màn mở bằng ảnh): ảnh chọn riêng, không thì ảnh thứ 2, 3 của thư viện
  // Ảnh 4-6 chỉ các bố cục nhiều ảnh dùng (HeroesCollage.tsx): ảnh chọn riêng, không thì ảnh thứ 4-6 của thư viện;
  // thiếu ảnh thì bố cục tự lặp lại các ảnh đã có (fillPhotos), nên ở đây để null
  for (const i of [3, 4, 5]) if (data.photos[i] && baseHero.length >= i) baseHero[i] = photoUrl(data.photos[i].storageKey, "lg");
  for (const [i, key] of [[1, "hero2"], [2, "hero3"], [3, "hero4"], [4, "hero5"], [5, "hero6"]] as const) {
    const chosen = chosenSectionPhoto(data.sectionPhotos, key, data.photos);
    if (chosen) baseHero[i] = withFit(photoUrl(chosen.photo.storageKey, "lg"), chosen);
  }
  const heroImages: (string | null)[] = usePlaceholders
    ? Array(HERO_SLOTS.length).fill(null)
    : Array.from(baseHero, (u, i) => tag(u ?? null, HERO_SLOTS[i]));
  const albumList = resolveSectionPhotoList(data.sectionPhotos, "album", data.photos);
  const gallery: GalleryPhoto[] = usePlaceholders
    ? Array(7).fill(null)
    : albumList.items.map(({ photo: p }) => ({
        sm: photoUrl(p.storageKey, "sm"),
        lg: photoUrl(p.storageKey, "lg"),
        width: p.width,
        height: p.height,
      }));
  // Ảnh chuyển cảnh giữa các mục (ưu tiên ảnh đã chọn riêng cho từng mục nếu có)
  // [0] "invitation" (sau mục Cô dâu & Chú rể), [1] "interlude2" (câu "Hẹn gặp bạn" + ngày cưới, sau album):
  // ảnh chọn riêng, không thì [0] là ảnh bìa và [1] là ảnh thứ 3 của thư viện (thiếu thì không hiện)
  const interlude2 = chosenSectionPhoto(data.sectionPhotos, "interlude2", data.photos);
  const baseInterludes = [
    invitationSlot ? withFit(photoUrl(invitationSlot.photo.storageKey, "lg"), invitationSlot) : null,
    interlude2 ? withFit(photoUrl(interlude2.photo.storageKey, "lg"), interlude2) : data.photos[2] ? photoUrl(data.photos[2].storageKey, "lg") : null,
  ];
  const interludes: (string | null)[] = usePlaceholders
    ? [null, null]
    : baseInterludes[0]
      ? [tag(baseInterludes[0], "invitation"), ...(baseInterludes[1] ? [tag(baseInterludes[1], "interlude2")] : [])]
      : [];
  // Khung chân dung chỉnh trong form lưu ở sectionPhotos.groomPortrait / bridePortrait (chỉ dùng khi còn đúng ảnh đó)
  const portrait = (id: string | null, key: string) => {
    const p = id ? data.photos.find((x) => x.id === id) : undefined;
    if (!p) return null;
    const slot = parseSectionPhotos(data.sectionPhotos)[key];
    const fit = slot && !Array.isArray(slot) && slot.photoId === p.id ? slot : null;
    return tag(withFit(photoUrl(p.storageKey, "lg"), fit), key);
  };
  const portraits = {
    groom: portrait(data.groomPhotoId, "groomPortrait"),
    bride: portrait(data.bridePhotoId, "bridePortrait"),
    show: usePlaceholders || !!(data.groomPhotoId || data.bridePhotoId),
  };
  // Mẫu có hoa thật: hoa văn ngăn cách là cụm hoa thật thay cho hoa văn vẽ
  // Bộ Nghề Việt: hoa văn riêng của cặp đôi, cùng hoa văn với màn mở và bìa
  const ornament = craftOf(template) ? (
    <CraftDivider template={template} seed={{ groom: data.groomName, bride: data.brideName, date: shortDate, salt: template.id }} />
  ) : template.decor ? <DecorDivider decor={template.decor} /> : <Ornament kind={template.ornament} />;

  return (
    <div
      style={style}
      data-reveal={template.reveal}
      data-text={template.textFx}
      className={`inv skin-${template.layout} body-${body} ${linen ? "eu-linen-page" : body === "vn" ? "vn-paper" : body === "journal" ? "md-dots-page" : GRAIN.includes(template.layout) ? "paper-grain" : ""} min-h-full overflow-x-clip bg-[var(--bg)] text-[var(--text)]`}
    >
      <InvLangProvider lang={lang}>
      {langSwitch && !preview && <LangSwitch lang={lang} />}
      <MusicProvider tracks={data.tracks} autoplay={!preview} shuffle={shuffleMusic && !preview}>
      {preview && !previewOpening ? (
        <AlreadyOpen />
      ) : (
        <>
          {!preview && <Interactions glyph={TAP_GLYPH[template.effect]} autoScroll={body !== "deck"} />}
          {openingVideo ? (
            <OpeningVideo
              src={openingVideo.src}
              poster={openingVideo.poster}
              nameFont={nf}
              headingFont={hf}
              groomName={data.groomName}
              brideName={data.brideName}
              dateText={shortDate}
              guestName={guestName}
            />
          ) : photoOpening ? (
            <PhotoOpening
              spec={photoOpening}
              nameFont={nf}
              headingFont={hf}
              groomName={data.groomName}
              brideName={data.brideName}
              dateText={shortDate}
              guestName={guestName}
              photoUrl={heroImages[0] ?? undefined}
            />
          ) : (
            <Opening
              kind={template.opening}
              nameFont={nf}
              headingFont={hf}
              groomName={data.groomName}
              brideName={data.brideName}
              dateText={shortDate}
              guestName={guestName}
              coverUrl={heroImages[0] ?? undefined}
              photoUrls={heroImages.slice(0, 3).filter((u): u is string => !!u)}
              flowers={template.decor?.flowers}
              sealDesign={template.sealDesign}
              sealFinish={template.sealFinish}
              emboss={template.emboss}
              craft={template.craft}
              motifSalt={template.id}
              variant={template.variant}
            />
          )}
        </>
      )}
      <Effects kind={template.effect} flowers={template.decor?.flowers} />
      {template.decor?.frame && <DecorFrame decor={template.decor} />}
      <MusicButton />
      {/* Thanh đọc tiến độ mảnh ở mép trên, chạy theo vị trí cuộn (modern.css, thuần CSS) */}
      {body !== "deck" && <div className="md-progress" aria-hidden />}

      {body === "deck" ? (
        <BodyDeck
          data={data}
          hf={hf}
          nf={nf}
          guestName={guestName}
          shortDate={shortDate}
          cover={heroImages[0]}
          timeline={timeline}
          events={events.list}
          primary={p}
          showSide={!side}
          multiVenue={venues.length > 1}
          familyHomes={familyHomes}
          gallery={gallery}
          album={album}
          albumSeconds={album?.seconds ?? ALBUM_SECONDS_DEFAULT}
          rsvp={rsvp}
          wishForm={wishForm}
          songRequestForm={songRequestForm}
          gift={
            showGiftBox && ((data.groomBankBin && data.groomBankAccount) || (data.brideBankBin && data.brideBankAccount) || data.groomQrKey || data.brideQrKey) ? (
              <GiftContent data={data} hf={hf} />
            ) : null
          }
          showBranding={showBranding}
          tx={tx}
          lang={lang}
        />
      ) : (
      <div className={`mx-auto ${body === "editorial" ? "max-w-2xl" : "max-w-xl"} px-6 pb-14 text-center`}>
        {/* md-hero-out: bìa mờ dần và lùi xa khi khách cuộn qua (modern.css) */}
        <div className="md-hero-out relative">
          {/* floral tự vẽ hoa; cover là ảnh tràn màn hình, không rải hoa lên ảnh */}
          {template.decor && !NO_HERO_DECOR.has(template.layout) && <DecorHero decor={template.decor} />}
          {/* lớp z-[1]: chữ và ảnh của phần mở đầu luôn nằm trên hoa trang trí */}
          <div className="decor-over relative z-[1]">
            <Hero
              template={template}
              groomName={data.groomName}
              brideName={data.brideName}
              shortDate={shortDate}
              images={heroImages}
              ornament={ornament}
              timeText={timeIn(data.eventDate, lang)}
              venueName={data.venueName}
              tx={tx}
              lang={lang}
            />
          </div>
        </div>

        <CoupleSection data={data} hf={hf} nf={nf} portraits={portraits} ornament={ornament} body={body} tx={tx} tagSlots={preview} />

        {interludes.length > 0 && !hidden.has("interlude") && (
          <Interlude
            src={interludes[0]}
            body={body}
            hf={hf}
            nf={nf}
            quote={tx.quote1}
            note={`${data.groomName} & ${data.brideName}`}
          />
        )}

        <CeremonySection data={data} hf={hf} nf={nf} guestName={guestName} body={body} tx={tx} lang={lang} />

        {events.list.length > 1 && (
          <EventsSection
            events={events.list}
            primary={p}
            showSide={!side}
            hf={hf}
            body={body}
            tx={tx}
            lang={lang}
            photos={data.photos}
            sectionPhotos={data.sectionPhotos}
            tagSlots={preview}
          />
        )}

        {/* Đếm ngược */}
        {!hidden.has("countdown") && (
        <Section body={body}>
          <Heading label="Save the date" title={tx.countdownTitle} hf={hf} />
          {countdownSlot && (
            <div className="mx-auto mb-6 max-w-sm overflow-hidden rounded-2xl border border-[var(--accent)]/30 shadow-md">
              <Photo
                src={tag(withFit(photoUrl(countdownSlot.photo.storageKey, "lg"), countdownSlot), "countdown")}
                className="aspect-[16/10] w-full"
              />
            </div>
          )}
          <Countdown target={data.eventDate.toISOString()} nf={hf} />
          <OutlineLink
            className="mt-8"
            href={googleCalendarUrl({
              title: tx.weddingOf(data.groomName, data.brideName),
              start: data.eventDate,
              location: `${data.venueName}, ${data.venueAddress}`,
            })}
          >
            {tx.addToCalendar}
          </OutlineLink>
        </Section>
        )}

        {/* Album ảnh */}
        {gallery.length > 1 && !hidden.has("album") && (
          <section id="inv-album" className={`reveal mt-14 ${body === "cards" ? "" : `inv-sec inv-sec-plain`}`}>
            <Heading label="Our moments" title={tx.albumTitle} hf={hf} />
            {preview && (
              // Chỉ trong khung xem trước của form (PhotoSlotPicker bắt cú bấm): album nhiều ảnh nên đổi qua nút, không chặn vuốt / phóng ảnh
              <div className="mb-3 flex justify-center">
                <button type="button" data-photo-slot-button="album" className="rounded-full bg-rose-600 px-3 py-1 font-sans text-xs font-semibold text-white shadow">
                  Chọn ảnh cho album
                </button>
              </div>
            )}
            <Gallery
              photos={gallery}
              kind={album?.style ?? "auto"}
              seconds={album?.seconds ?? ALBUM_SECONDS_DEFAULT}
              layout={
                // atelier không có kiểu album riêng: chọn theo kiểu thân (tạp chí = lưới báo, giấy = ảnh in rời)
                template.layout === "atelier"
                  ? body === "editorial"
                    ? "magazine"
                    : body === "suite"
                      ? "vintage"
                      : template.layout
                  : template.layout
              }
              captionFont={nf}
            />
          </section>
        )}

        {/* Địa điểm + bản đồ + lịch trình */}
        <Section id="inv-venue" body={body}>
          <Heading label="Wedding venue" title={tx.venueTitle} hf={hf} />
          {venues.length > 1 ? (
            <div className="space-y-8">
              {venues.map((v, i) => (
                <div key={i}>
                  <p className="text-[11px] uppercase tracking-[0.3em] text-[var(--accent)]">{v.titles.join(" · ")}</p>
                  <VenueMap name={v.venueName} address={v.venueAddress} mapUrl={v.mapUrl} hf={hf} tx={tx} />
                </div>
              ))}
            </div>
          ) : (
            <VenueMap name={data.venueName} address={data.venueAddress} mapUrl={data.mapUrl} hf={hf} tx={tx} />
          )}

          {familyHomes.length > 0 && (
            <>
              <Divider />
              <p className={`${hf} mb-5 text-xl`}>{tx.familyHomes}</p>
              <div className={`grid gap-4 text-left ${familyHomes.length > 1 ? "sm:grid-cols-2" : "mx-auto max-w-sm"}`}>
                {familyHomes.map((h) => (
                  <div key={h.label} className="flex flex-col rounded-xl border border-[var(--accent)]/25 p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[var(--accent)]">{h.label}</p>
                    {h.address && <p className="mt-2 flex-1 text-sm text-[var(--muted)]">{h.address}</p>}
                    <OutlineLink
                      className="mt-3 self-start"
                      href={h.mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(h.address ?? "")}`}
                    >
                      {tx.directions}
                    </OutlineLink>
                  </div>
                ))}
              </div>
            </>
          )}

          {timeline.length > 0 && (
            <>
              <Divider />
              <p className={`${hf} mb-6 text-xl`}>{tx.scheduleTitle}</p>
              <ol className="relative mx-auto max-w-xs border-l-2 border-[var(--accent)]/40 text-left">
                {timeline.map((item, i) => (
                  <li key={i} className="relative mb-5 pl-6 last:mb-0">
                    <span className="absolute -left-[7px] top-1.5 h-3 w-3 rounded-full bg-[var(--accent)] ring-4 ring-[var(--surface)]" />
                    {item.time && <div className={`${hf} text-lg font-semibold text-[var(--accent)]`}>{item.time}</div>}
                    <div>{item.title}</div>
                  </li>
                ))}
              </ol>
            </>
          )}
        </Section>

        {/* Dress code */}
        {(data.dressCode || data.dressColors.length > 0) && !hidden.has("dress") && (
          <Section id="inv-dress" body={body}>
            <Heading label="Dress code" title={tx.dressTitle} hf={hf} />
            {data.dressCode && <p className="whitespace-pre-line text-[var(--muted)]">{data.dressCode}</p>}
            {data.dressColors.length > 0 && (
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {data.dressColors.map((c, i) => (
                  <span
                    key={i}
                    className="pop h-12 w-12 rounded-full border-2 border-[var(--surface)] shadow-[0_4px_12px_rgba(0,0,0,0.18)] ring-1 ring-[var(--accent)]/40"
                    style={{ background: c, animationDelay: `${i * 0.12}s` }}
                    title={c}
                  />
                ))}
              </div>
            )}
          </Section>
        )}

        {data.hotelName && data.hotelShown !== false && !hidden.has("hotel") && (
          <Section id="inv-hotel" body={body}>
            <Heading label="Where to stay" title={tx.hotelTitle} hf={hf} />
            <p className={`${hf} text-xl font-semibold`}>{data.hotelName}</p>
            {data.hotelAddress && <p className="mt-1 whitespace-pre-line text-sm text-[var(--muted)]">{data.hotelAddress}</p>}
            <OutlineLink
              className="mt-5"
              href={
                data.hotelUrl ||
                `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${data.hotelName} ${data.hotelAddress ?? ""}`)}`
              }
            >
              {tx.viewHotel}
            </OutlineLink>
          </Section>
        )}

        {interludes.length > 1 && !hidden.has("interlude") && (
          <Interlude src={interludes[1]} body={body} hf={hf} nf={nf} quote={tx.quote2} note={shortDate} />
        )}

        {rsvp && !hidden.has("rsvp") && (
          <Section className="text-left" body={body}>
            <Heading label="RSVP" title={tx.rsvpTitle} hf={hf} />
            {rsvp}
          </Section>
        )}

        {showGiftBox && !hidden.has("gift") && <GiftSection data={data} hf={hf} body={body} tx={tx} tagSlots={preview} />}

        {/* Trạm phát nhạc: danh sách phát + yêu cầu bài hát */}
        {(data.tracks.length > 0 || songRequestForm) && !hidden.has("music") && (
          <Section id="inv-music" body={body}>
            <Heading label="Music station" title={tx.musicTitle} hf={hf} />
            {data.tracks.length > 0 && <StationPlayer headingFont={hf} />}
            {songRequestForm && (
              <div className={`text-left ${data.tracks.length > 0 ? "mt-8 border-t border-[var(--accent)]/20 pt-7" : ""}`}>
                <p className={`${hf} text-center text-xl`}>{tx.songRequestTitle}</p>
                <p className="mb-5 mt-1 text-center text-sm text-[var(--muted)]">
                  {tx.songRequestNote}
                </p>
                {songRequestForm}
              </div>
            )}
          </Section>
        )}

        {/* Sổ lưu bút */}
        {(wishForm || data.wishes.length > 0) && !hidden.has("wishes") && (
          <Section id="inv-wishes" className="text-left" body={body}>
            <Heading label="Guestbook" title={tx.guestbookTitle} hf={hf} />
            {wishForm}
            {data.wishes.length > 0 && (
              <ul className="mt-6 max-h-[28rem] space-y-3 overflow-y-auto pr-1">
                {data.wishes.map((w) => (
                  <li
                    key={w.id}
                    className="rounded-xl border border-[var(--accent)]/25 bg-[color-mix(in_oklab,var(--bg)_60%,transparent)] p-4"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold text-[var(--accent)]">{w.name}</span>
                      <time className="shrink-0 text-xs text-[var(--muted)]">
                        {shortDateIn(w.createdAt, lang)}
                      </time>
                    </div>
                    <p className="mt-1 whitespace-pre-line text-sm">{w.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        )}

        <footer className="reveal mt-16">
          {ornament}
          <p className={`${nf} mt-6 text-4xl text-[var(--accent)]`}>Thank you!</p>
          <p className="mt-3 text-[var(--muted)]">{tx.thanksLine}</p>
          <p className={`${nf} mt-4 text-2xl`}>
            {data.groomName} &amp; {data.brideName}
          </p>
          {/* Màn mở có phim đóng (bộ làm mới): khách đóng thiệp lại được, phim chạy ngược về lúc chưa mở */}
          {photoOpening?.close && !openingVideo && !preview && <CloseInvitation className="mt-8" />}
        </footer>

        {showBranding && (
          <p className="mt-10 text-xs text-[var(--muted)] opacity-70">
            {tx.madeWith}{" "}
            <Link href="/" prefetch={false} className="underline">
              {SITE_NAME}
            </Link>
          </p>
        )}
      </div>
      )}
      </MusicProvider>
      </InvLangProvider>
    </div>
  );
}

/**
 * Mỗi mục có id "inv-*" để trang xem trước trong form cuộn tới đúng mục đang sửa.
 * scroll-mt: chừa chỗ cho thanh điều hướng dính phía trên (trang xem trước mẫu).
 */
function Section({
  children,
  className = "",
  id,
  body,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
  body: Body;
}) {
  // cards: khung bo góc (skins.css tạo kiểu .inv-card theo bố cục); các kiểu khác: bodies.css (.inv-sec-*)
  // vn: mục không khung trên nền giấy, nhánh lá thật ở đầu mục (bodies.css .inv-sec-vn)
  const look =
    body === "cards"
      ? "inv-card mt-12 rounded-2xl bg-[var(--surface)] px-6 py-9 shadow-sm"
      : `inv-sec inv-sec-${body} ${body === "suite" ? "eu-paper eu-card-shadow" : ""}`;
  return (
    <section id={id} className={`${look} reveal scroll-mt-16 ${className}`}>
      {children}
    </section>
  );
}

/** Nhãn nhỏ (tiếng Anh, chữ hoa giãn) + tiêu đề lớn. Kiểu tạp chí/câu chuyện tự đánh số mục bằng CSS counter. */
function Heading({ label, title, hf }: { label: string; title: string; hf: string }) {
  return (
    <div className={`inv-head ${hf} mb-6`}>
      <p className="inv-label text-[10px] uppercase tracking-[0.4em] text-[var(--accent)]">{label}</p>
      <h2 className="inv-title mt-2 text-3xl">{title}</h2>
    </div>
  );
}

function Divider() {
  return (
    <div className="mx-auto my-7 flex items-center justify-center gap-3 text-xs text-[var(--accent)]" aria-hidden>
      <span className="h-px w-14 bg-gradient-to-r from-transparent to-current" />✿
      <span className="h-px w-14 bg-gradient-to-l from-transparent to-current" />
    </div>
  );
}

function VenueMap({
  name,
  address,
  mapUrl,
  hf,
  tx,
}: {
  name: string;
  address: string;
  mapUrl: string | null | undefined;
  hf: string;
  tx: InvText;
}) {
  const where = `${name}, ${address}`;
  return (
    <>
      <p className={`${hf} text-xl font-semibold`}>{name}</p>
      <p className="mt-1 text-sm text-[var(--muted)]">{address}</p>
      <div className="mt-6 overflow-hidden rounded-xl border border-[var(--accent)]/30">
        <iframe
          title={tx.mapTo(name)}
          src={`https://www.google.com/maps?q=${encodeURIComponent(where)}&output=embed`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="block h-64 w-full border-0"
        />
      </div>
      <OutlineLink className="mt-5" href={mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where)}`}>
        {tx.directions}
      </OutlineLink>
    </>
  );
}

function OutlineLink({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-block rounded-full border border-[var(--accent)] px-5 py-2 text-sm text-[var(--accent)] transition hover:bg-[var(--accent)] hover:text-[var(--surface)] ${className}`}
    >
      {children}
    </a>
  );
}

/* ---------------- Ảnh chuyển cảnh giữa các mục ---------------- */

/**
 * Mỗi kiểu thân một cách đặt ảnh: tạp chí = ảnh tràn màn hình, trích dẫn chữ lớn, trượt chậm (parallax);
 * bộ thiệp giấy = tấm ảnh in viền trắng đặt nghiêng; câu chuyện = ảnh trong chương kèm chú thích;
 * khung thẻ = ảnh bo góc, lời phủ lên giữa.
 */
function Interlude({
  src,
  body,
  hf,
  nf,
  quote,
  note,
}: {
  src: string | null;
  body: Body;
  hf: string;
  nf: string;
  quote: string;
  note: string;
}) {
  if (body === "editorial") {
    return (
      <figure className="inv-parallax reveal relative left-1/2 mt-20 h-[78svh] w-screen -translate-x-1/2 overflow-hidden">
        <Photo src={src} className="absolute inset-0 h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
        <figcaption className="absolute inset-x-0 bottom-0 mx-auto max-w-2xl px-6 pb-12 text-left text-white">
          <span className={`${hf} block text-7xl leading-none opacity-60`} aria-hidden>
            “
          </span>
          <p className={`${hf} -mt-6 text-3xl leading-tight sm:text-4xl`}>{quote}</p>
          <p className="mt-4 text-[10px] uppercase tracking-[0.4em] opacity-80">{note}</p>
        </figcaption>
      </figure>
    );
  }
  if (body === "suite") {
    return (
      <figure className="reveal relative mx-auto mt-16 w-[84%] max-w-sm">
        <div className="eu-paper eu-card-shadow relative -rotate-2 p-3 pb-14">
          <Photo src={src} className="aspect-[4/5] w-full" />
          <figcaption className={`${nf} absolute inset-x-0 bottom-3 text-center text-2xl text-[var(--accent)]`}>{note}</figcaption>
        </div>
        <p className={`${hf} mx-auto mt-8 max-w-xs text-lg italic leading-relaxed text-[var(--muted)]`}>{quote}</p>
      </figure>
    );
  }
  /* Thiệp Việt: ảnh in viền trắng lồng khung lệch, lời trích chữ nghiêng và chữ ký chữ thảo */
  if (body === "vn") {
    return (
      <figure className="reveal relative mx-auto mt-16 w-[82%] max-w-sm">
        <div className="relative">
          <span className="absolute inset-0 -translate-x-3 translate-y-3 border border-[var(--accent)]/50" aria-hidden />
          <div className="relative bg-[var(--surface)] p-2.5 shadow-[0_20px_40px_-24px_rgba(0,0,0,0.5)]">
            <Photo src={src} className="aspect-[4/5] w-full" />
          </div>
        </div>
        <figcaption className="mt-8">
          <p className={`${hf} mx-auto max-w-xs text-lg italic leading-relaxed text-[var(--muted)]`}>“{quote}”</p>
          <p className={`${nf} -mx-4 mt-2 text-[1.65rem] leading-snug text-balance text-[var(--accent)]`}>{note}</p>
        </figcaption>
      </figure>
    );
  }
  /* Tạp chí Hàn: ảnh dọc viền trắng mở dần như rèm, trích dẫn serif mảnh căn trái, số trang nhỏ */
  if (body === "seoul") {
    return (
      <figure className="md-interlude-seoul relative mt-20 text-left">
        <div className="md-unveil-scroll bg-[var(--surface)] p-2 shadow-[0_30px_60px_-36px_rgba(0,0,0,0.45)]">
          <Photo src={src} className="aspect-[4/5] w-full" />
        </div>
        <figcaption className="mt-6 grid grid-cols-[auto_1fr] gap-4">
          <span className={`${hf} text-[10px] uppercase tracking-[0.4em] text-[var(--accent)] [writing-mode:vertical-rl]`}>Moment</span>
          <div>
            <p className={`${hf} text-2xl font-light leading-snug`}>{quote}</p>
            <p className="mt-3 text-[10px] uppercase tracking-[0.35em] text-[var(--muted)]">{note}</p>
          </div>
        </figcaption>
      </figure>
    );
  }
  /* Sổ tay: tấm polaroid dán băng keo, chú thích viết tay bên dưới */
  if (body === "journal") {
    return (
      <figure className="md-pop relative mx-auto mt-16 w-[80%] max-w-xs">
        <div className="md-polaroid relative rotate-[-3deg] bg-white p-2.5 pb-12 shadow-[0_18px_30px_-16px_rgba(0,0,0,0.45)]">
          <span className="md-tape md-tape-top" aria-hidden />
          <Photo src={src} className="aspect-[4/5] w-full" />
          <figcaption className={`${nf} absolute inset-x-0 bottom-2 text-center text-2xl text-stone-700`}>{note}</figcaption>
        </div>
        <p className={`${nf} mx-auto mt-6 max-w-xs text-2xl leading-snug text-[var(--accent)]`}>{quote}</p>
      </figure>
    );
  }
  if (body === "story") {
    return (
      <figure className="inv-sec reveal text-left">
        <div className="overflow-hidden rounded-[1.25rem] shadow-[0_24px_50px_-28px_rgba(0,0,0,0.5)]">
          <Photo src={src} className="aspect-[4/3] w-full" />
        </div>
        <figcaption className={`${hf} mt-4 text-lg italic leading-relaxed text-[var(--muted)]`}>
          {quote}
          <span className="mt-1 block text-[10px] not-italic uppercase tracking-[0.35em] text-[var(--accent)]">{note}</span>
        </figcaption>
      </figure>
    );
  }
  return (
    <figure className="reveal relative mt-12 overflow-hidden rounded-2xl shadow-lg">
      <Photo src={src} className="aspect-[4/5] w-full" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
      <figcaption className="absolute inset-x-0 bottom-0 px-7 pb-8 text-white">
        <p className={`${hf} text-2xl leading-snug`}>{quote}</p>
        <p className={`${nf} mt-2 text-2xl opacity-90`}>{note}</p>
      </figcaption>
    </figure>
  );
}

/* ---------------- Cô dâu & chú rể ---------------- */

function CoupleSection({
  data,
  hf,
  nf,
  portraits,
  ornament,
  body,
  tx,
  tagSlots,
}: {
  data: InvitationData;
  hf: string;
  nf: string;
  portraits: { groom: string | null; bride: string | null; show: boolean };
  ornament: ReactNode;
  body: Body;
  tx: InvText;
  /** Khung xem trước của form: gắn tên ô vào ảnh (withSlot) */
  tagSlots?: boolean;
}) {
  const hasFamilies = data.groomFather || data.groomMother || data.brideFather || data.brideMother;
  // Khung ảnh chân dung theo kiểu thân: vòm (thẻ), bầu dục in viền (bộ thiệp giấy), chữ nhật (tạp chí), tròn (câu chuyện)
  const frame: Record<Body, { photo: string; tilt: [string, string] }> = {
    cards: { photo: "aspect-[3/4] rounded-t-full border-4 border-[var(--surface)] shadow-lg", tilt: ["-rotate-2", "rotate-2"] },
    suite: {
      photo: "aspect-[3/4] rounded-[50%] border-[6px] border-[var(--paper)] shadow-[0_0_0_1px_color-mix(in_oklab,var(--accent)_45%,transparent),0_14px_28px_-14px_rgba(40,25,10,0.5)]",
      tilt: ["", ""],
    },
    editorial: { photo: "aspect-[3/4] grayscale-[20%]", tilt: ["", "mt-10"] },
    story: { photo: "aspect-square rounded-full border-4 border-[var(--bg)] shadow-[0_0_0_1px_var(--accent)]", tilt: ["", ""] },
    deck: { photo: "aspect-[3/4] rounded-t-full", tilt: ["", ""] },
    seoul: { photo: "aspect-[3/4] border-[6px] border-[var(--surface)] shadow-[0_20px_40px_-26px_rgba(0,0,0,0.5)]", tilt: ["", "mt-12"] },
    journal: { photo: "aspect-square border-[6px] border-b-[22px] border-white shadow-[0_14px_24px_-14px_rgba(0,0,0,0.5)]", tilt: ["-rotate-3", "rotate-3"] },
    vn: {
      photo:
        "aspect-[3/4] rounded-t-full border-[5px] border-[var(--surface)] shadow-[0_0_0_1px_color-mix(in_oklab,var(--accent)_55%,transparent),0_16px_30px_-16px_rgba(0,0,0,0.45)]",
      tilt: ["", "mt-10"],
    },
  };
  const f = frame[body];
  const editorial = body === "editorial";
  const vn = body === "vn";
  const person = (name: string, role: string, src: string | null, tilt: string) => (
    <div className={`min-w-0 flex-1 ${editorial ? "text-left" : ""}`}>
      {portraits.show && (
        <div className={`${editorial ? "w-full" : "mx-auto w-full max-w-[11rem]"} ${tilt}`}>
          <Photo src={src} className={`w-full ${f.photo}`} />
        </div>
      )}
      {editorial && <p className="mt-4 text-[10px] uppercase tracking-[0.35em] text-[var(--accent)]">{role}</p>}
      <p className={`${body === "suite" ? `${hf} eu-spaced text-lg` : `${nf} text-3xl`} ${editorial ? "mt-1" : "mt-4"} leading-tight`}>{name}</p>
      {!editorial && (
        <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.35em] text-[var(--accent)]">
          {role}
          {vn && tx === INV_TEXT.vi && <span className={`${nf} ml-1.5 text-base normal-case tracking-normal`}>{role === tx.groom ? "Groom" : "Bride"}</span>}
        </p>
      )}
    </div>
  );

  const coupleSlot = resolveSectionPhoto(data.sectionPhotos, "couple", data.photos, null);
  return (
    <Section id="inv-couple" body={body}>
      <Heading label="The groom & bride" title={tx.coupleTitle} hf={hf} />
      {coupleSlot && (
        <div className="mx-auto mb-6 max-w-sm overflow-hidden rounded-2xl border-2 border-[var(--accent)]/35 shadow-md">
          <Photo
            src={(tagSlots ? withSlot : (u: string) => u)(withFit(photoUrl(coupleSlot.photo.storageKey, "lg"), coupleSlot), "couple")}
            className="aspect-[4/3] w-full"
          />
        </div>
      )}
      {data.coupleStory && (
        <p className={`${hf} mx-auto max-w-md whitespace-pre-line text-lg italic leading-relaxed text-[var(--muted)]`}>
          {data.coupleStory}
        </p>
      )}
      <div className={`mt-8 flex gap-3 ${editorial ? "items-start" : "items-center"}`}>
        {person(data.groomName, tx.groom, portraits.groom, f.tilt[0])}
        {editorial ? (
          <span className={`${nf} shrink-0 self-center text-5xl text-[var(--accent)]`} aria-hidden>
            &amp;
          </span>
        ) : (
          <span className={`shrink-0 text-3xl text-[var(--accent)] ${body === "cards" ? "heartbeat" : ""}`} aria-hidden>
            {body === "suite" ? <span className={`${nf} text-4xl`}>&amp;</span> : "♥"}
          </span>
        )}
        {person(data.brideName, tx.bride, portraits.bride, f.tilt[1])}
      </div>

      {/* vn: hai họ nằm trong khối "Thông tin lễ cưới" (CeremonySection) */}
      {hasFamilies && !vn && (
        <>
          <div className="my-8">{ornament}</div>
          <p className="text-[10px] uppercase tracking-[0.4em] text-[var(--accent)]">With the blessing of</p>
          <p className={`${hf} mx-auto mt-2 max-w-xs text-lg italic`}>
            {tx.withBlessing}
          </p>
          <div className="mt-6 grid grid-cols-[1fr_auto_1fr] gap-4 text-sm">
            <Family title={tx.groomFamily} father={data.groomFather} mother={data.groomMother} address={data.groomFamilyAddress} tx={tx} />
            <span className="w-px bg-[var(--accent)]/40" aria-hidden />
            <Family title={tx.brideFamily} father={data.brideFather} mother={data.brideMother} address={data.brideFamilyAddress} tx={tx} />
          </div>
        </>
      )}
    </Section>
  );
}

function Family(props: { title: string; father: string | null; mother: string | null; address: string | null; tx: InvText }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.3em] text-[var(--accent)]">{props.title}</p>
      {props.father && <p>{props.tx.mr} {props.father}</p>}
      {props.mother && <p>{props.tx.mrs} {props.mother}</p>}
      {props.address && <p className="mt-1 text-xs text-[var(--muted)]">{props.address}</p>}
    </div>
  );
}

/* ---------------- Các lễ cưới (khi có nhiều lễ) ---------------- */

function EventsSection({
  events,
  primary,
  showSide,
  hf,
  body,
  tx,
  lang,
  photos,
  sectionPhotos,
  tagSlots,
}: {
  events: WeddingEvent[];
  primary: WeddingEvent;
  /** Link chung cho cả hai họ: ghi rõ lễ nào của nhà trai / nhà gái */
  showSide: boolean;
  hf: string;
  body: Body;
  tx: InvText;
  lang: InvLang;
  photos: InvitationPhoto[];
  sectionPhotos?: unknown;
  tagSlots?: boolean;
}) {
  const sideLabel = { both: tx.bothFamilies, groom: tx.groomFamily, bride: tx.brideFamily };
  return (
    <Section id="inv-events" body={body}>
      <Heading label="Wedding events" title={tx.eventsTitle} hf={hf} />
      <ol className="space-y-4 text-left">
        {events.map((e, i) => {
          const where = `${e.venueName}, ${e.venueAddress}`;
          const weekday = longDateIn(e.date, lang);
          const slotKey = e.photoSlot ?? `event:${i}`;
          const eventSlot = resolveSectionPhoto(sectionPhotos, slotKey, photos, null);
          return (
            <li
              key={i}
              className={`rounded-xl border p-5 ${e === primary ? "border-[var(--accent)]" : "border-[var(--accent)]/25"}`}
            >
              {eventSlot && (
                <div className="mb-4 overflow-hidden rounded-lg border border-[var(--accent)]/20">
                  <Photo
                    src={(tagSlots ? withSlot : (u: string) => u)(withFit(photoUrl(eventSlot.photo.storageKey, "lg"), eventSlot), slotKey)}
                    className="aspect-[16/9] w-full"
                  />
                </div>
              )}
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className={`${hf} text-2xl`}>{e.title}</p>
                {showSide && e.side !== "both" && (
                  <span className="rounded-full bg-[var(--accent)]/12 px-2.5 py-0.5 text-[11px] uppercase tracking-wider text-[var(--accent)]">
                    {sideLabel[e.side]}
                  </span>
                )}
              </div>
              <p className="mt-2 font-semibold">
                {timeIn(e.date, lang)} · <span className="capitalize">{weekday}</span>
              </p>
              {lang === "vi" && <p className="text-xs italic text-[var(--muted)]">Tức {formatLunarDate(e.date)}</p>}
              <p className="mt-3 font-semibold">{e.venueName}</p>
              <p className="text-sm text-[var(--muted)]">{e.venueAddress}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <OutlineLink
                  href={e.mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where)}`}
                >
                  {tx.directions}
                </OutlineLink>
                <OutlineLink href={googleCalendarUrl({ title: e.title, start: e.date, location: where })}>{tx.addToCalendar}</OutlineLink>
              </div>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

/* ---------------- Ngày lễ ---------------- */

function CeremonySection({
  data,
  hf,
  nf,
  guestName,
  body,
  tx,
  lang,
}: {
  data: InvitationData;
  hf: string;
  nf: string;
  guestName?: string;
  body: Body;
  tx: InvText;
  lang: InvLang;
}) {
  const { day, month, year } = vietnamParts(data.eventDate);
  const weekday = weekdayIn(data.eventDate, lang);
  const time = timeIn(data.eventDate, lang);
  const vi = lang === "vi";
  const groomShort = data.groomName.trim().split(/\s+/).slice(-2).join(" ");
  const brideShort = data.brideName.trim().split(/\s+/).slice(-2).join(" ");

  /*
   * Thiệp Việt: "Thông tin lễ cưới" như thiệp in: hai họ hai cột, lời báo tin, tên hai con,
   * lời mời khách, rồi khối ngày THỨ | NGÀY | THÁNG, giờ, âm lịch, nơi tổ chức và lịch tháng có trái tim.
   */
  if (body === "vn") {
    const hasFamilies = data.groomFather || data.groomMother || data.brideFather || data.brideMother;
    const shortDate = `${String(day).padStart(2, "0")} . ${String(month).padStart(2, "0")} . ${year}`;
    return (
      <section id="inv-ceremony" className="inv-sec inv-sec-vn reveal scroll-mt-16">
        <Heading label="Wedding information" title={tx.infoTitle} hf={hf} />
        {hasFamilies && (
          <div className="grid grid-cols-[1fr_auto_1fr] gap-4 text-sm">
            <Family title={tx.groomFamily} father={data.groomFather} mother={data.groomMother} address={data.groomFamilyAddress} tx={tx} />
            <span className="w-px bg-[var(--accent)]/40" aria-hidden />
            <Family title={tx.brideFamily} father={data.brideFather} mother={data.brideMother} address={data.brideFamilyAddress} tx={tx} />
          </div>
        )}
        <p className={`${hf} mx-auto mt-8 max-w-xs text-[11px] font-semibold uppercase leading-loose tracking-[0.3em] text-[var(--muted)]`}>
          {tx.announce1}
          <br />
          {tx.announce2}
        </p>
        <div className={`${nf} mt-4 text-4xl leading-tight`}>
          <p>{data.groomName}</p>
          <p className="my-1 text-2xl text-[var(--accent)]">&amp;</p>
          <p>{data.brideName}</p>
        </div>
        {guestName && (
          <div className="mx-auto mt-8 max-w-xs border-y border-[var(--accent)]/30 py-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.35em] text-[var(--muted)]">{tx.invited}</p>
            <p className={`${nf} mt-1 text-3xl text-[var(--accent)]`}>{guestName}</p>
          </div>
        )}
        <p className={`${hf} mt-9 text-sm font-semibold uppercase tracking-[0.3em] text-[var(--accent)]`}>{data.eventTitle}</p>
        <p className={`${hf} mt-2 text-sm italic text-[var(--muted)]`}>{tx.heldAt}</p>
        <p className={`${hf} mt-2 text-4xl`}>{time}</p>
        <DateRow shortDate={shortDate} hf={hf} className="mt-5" lang={lang} />
        {vi && <p className="mt-4 text-sm italic text-[var(--muted)]">(Tức {formatLunarDate(data.eventDate)})</p>}
        <p className={`${hf} mt-7 text-xs font-semibold uppercase tracking-[0.3em] text-[var(--muted)]`}>{tx.atCaps}</p>
        <p className={`${hf} mt-1 text-xl font-semibold`}>{data.venueName}</p>
        <p className="mt-1 text-sm text-[var(--muted)]">{data.venueAddress}</p>
        {data.message && <p className={`${hf} mx-auto mt-7 max-w-sm whitespace-pre-line text-base italic leading-relaxed`}>{data.message}</p>}
        <div className="vn-calendar">
          <HeartCalendar date={data.eventDate} hf={hf} lang={lang} />
        </div>
      </section>
    );
  }

  /* Tạp chí Hàn: bảng thông tin như trang lịch trình của tạp chí, vạch mảnh, ngày lớn chữ mảnh */
  if (body === "seoul") {
    return (
      <section id="inv-ceremony" className="inv-sec inv-sec-seoul reveal scroll-mt-16 text-left">
        <Heading label="The ceremony" title={data.eventTitle} hf={hf} />
        {guestName && (
          <p className="mb-6 text-[11px] uppercase tracking-[0.3em] text-[var(--muted)]">
            {tx.dear} <span className={`${nf} ml-2 text-2xl normal-case tracking-normal text-[var(--accent)]`}>{guestName}</span>
          </p>
        )}
        <div className="flex items-end gap-4 border-b border-current/25 pb-4">
          <span className={`${hf} text-[6.5rem] font-extralight leading-[0.8]`}>{String(day).padStart(2, "0")}</span>
          <div className="pb-1">
            <p className="text-[10px] uppercase tracking-[0.35em] text-[var(--muted)]">
              {String(month).padStart(2, "0")} / {year}
            </p>
            <p className={`${hf} mt-1 text-xl capitalize`}>{weekday}</p>
          </div>
        </div>
        <dl className="divide-y divide-current/15 text-sm">
          {[
            ["Time", time],
            ...(vi ? [["Lunar", formatLunarDate(data.eventDate)]] : []),
            ["Place", data.venueName],
            ["Address", data.venueAddress],
          ].map(([k, v]) => (
            <div key={k} className="grid grid-cols-[5.5rem_1fr] gap-3 py-3">
              <dt className="text-[10px] uppercase tracking-[0.35em] text-[var(--accent)]">{k}</dt>
              <dd className={k === "Place" ? `${hf} text-lg` : ""}>{v}</dd>
            </div>
          ))}
        </dl>
        {data.message && <p className={`${hf} mt-6 whitespace-pre-line text-lg font-light italic leading-relaxed`}>{data.message}</p>}
        <HeartCalendar date={data.eventDate} hf={hf} lang={lang} />
      </section>
    );
  }

  /* Sổ tay: tờ giấy kẻ ô dán băng keo, chữ viết tay, ngày khoanh tròn */
  if (body === "journal") {
    return (
      <section id="inv-ceremony" className="inv-sec inv-sec-journal md-grid-paper reveal relative scroll-mt-16">
        <span className="md-tape md-tape-top" aria-hidden />
        <Heading label="Save the date" title={data.eventTitle} hf={nf} />
        {guestName && (
          <p className={`${nf} -mt-2 mb-5 text-2xl text-[var(--accent)]`}>{tx.dearFriendName(guestName)}</p>
        )}
        <div className="flex items-center justify-center gap-4">
          <span className="text-xs font-semibold uppercase tracking-[0.25em] capitalize">{weekday}</span>
          <span className={`${hf} md-circled relative px-3 text-6xl leading-none text-[var(--accent)]`}>{String(day).padStart(2, "0")}</span>
          <span className="text-xs font-semibold uppercase tracking-[0.25em]">
            {monthIn(month, lang)}
            <br />
            {year}
          </span>
        </div>
        <p className={`${nf} mt-5 text-4xl`}>{time}</p>
        {vi && <p className="mt-1 text-sm italic text-[var(--muted)]">(Tức {formatLunarDate(data.eventDate)})</p>}
        <div className="md-note mx-auto mt-6 max-w-xs -rotate-1 px-5 py-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]">{tx.hereItIs}</p>
          <p className={`${hf} mt-1 text-lg font-semibold`}>{data.venueName}</p>
          <p className="text-sm text-[var(--muted)]">{data.venueAddress}</p>
        </div>
        {data.message && <p className={`${nf} mt-6 whitespace-pre-line text-2xl leading-snug`}>{data.message}</p>}
        <HeartCalendar date={data.eventDate} hf={hf} lang={lang} />
      </section>
    );
  }

  /* Bộ thiệp giấy: tấm thiệp mời in nổi, chữ hoa giãn cách, ngày kẹp giữa hai vạch dọc */
  if (body === "suite") {
    return (
      <section id="inv-ceremony" className="inv-letterpress eu-paper eu-card-shadow reveal relative mt-14 scroll-mt-16 px-7 py-12">
        <span className="pointer-events-none absolute inset-2.5 border border-[color-mix(in_oklab,var(--accent)_40%,transparent)]" aria-hidden />
        <span className="pointer-events-none absolute inset-4 border border-[color-mix(in_oklab,var(--accent)_18%,transparent)]" aria-hidden />
        {guestName && (
          <div className="mb-7">
            <p className={`${hf} eu-spaced text-[10px] text-[var(--muted)]`}>{tx.invited}</p>
            <p className={`${nf} mt-2 text-3xl text-[var(--accent)]`}>{guestName}</p>
          </div>
        )}
        <p className={`${hf} eu-spaced text-[10px] leading-loose text-[var(--muted)]`}>
          {tx.withFamilies1}
          <br />
          {tx.withFamilies2}
        </p>
        <p className={`${hf} eu-spaced mt-5 text-xl leading-snug`}>{groomShort}</p>
        <p className={`${nf} text-3xl leading-none text-[var(--accent)]`}>&amp;</p>
        <p className={`${hf} eu-spaced text-xl leading-snug`}>{brideShort}</p>
        <p className={`${hf} eu-spaced mt-8 text-sm text-[var(--accent)]`}>{data.eventTitle}</p>
        <div className={`${hf} mx-auto mt-4 grid max-w-xs grid-cols-[1fr_auto_1fr] items-center gap-4`}>
          <span className="eu-spaced border-y border-current/40 py-2 text-[10px] capitalize">{weekday}</span>
          <span className="text-6xl leading-none">{String(day).padStart(2, "0")}</span>
          <span className="eu-spaced border-y border-current/40 py-2 text-[10px]">
            {monthIn(month, lang)}
            <br />
            {year}
          </span>
        </div>
        <p className={`${hf} mt-4 text-2xl`}>{time}</p>
        {vi && <p className="mt-1 text-sm italic text-[var(--muted)]">(Tức {formatLunarDate(data.eventDate)})</p>}
        <p className={`${hf} eu-spaced mt-7 text-sm font-semibold`}>{data.venueName}</p>
        <p className="mt-1 text-sm text-[var(--muted)]">{data.venueAddress}</p>
        {data.message && <p className={`${hf} mt-7 whitespace-pre-line text-base italic leading-relaxed`}>{data.message}</p>}
        <HeartCalendar date={data.eventDate} hf={hf} lang={lang} />
      </section>
    );
  }

  /* Tạp chí: ngày cưới chữ số khổng lồ, thông tin xếp cột bên cạnh, kẻ vạch đậm */
  if (body === "editorial") {
    return (
      <section id="inv-ceremony" className="reveal mt-20 scroll-mt-16 border-y-[3px] border-[var(--text)] py-8 text-left">
        {guestName && (
          <p className="mb-6 text-[11px] uppercase tracking-[0.3em] text-[var(--muted)]">
            {tx.inviteShort} <span className={`${nf} ml-2 text-2xl normal-case tracking-normal text-[var(--accent)]`}>{guestName}</span>
          </p>
        )}
        <p className="text-[10px] uppercase tracking-[0.4em] text-[var(--accent)]">
          {data.eventTitle} · {groomShort} &amp; {brideShort}
        </p>
        <div className="mt-4 grid grid-cols-[auto_1fr] items-end gap-x-5">
          <span className={`${hf} text-[7.5rem] font-light leading-[0.8] sm:text-[9rem]`}>{String(day).padStart(2, "0")}</span>
          <div className="pb-1">
            <p className={`${hf} text-2xl capitalize italic`}>{weekday}</p>
            <p className="mt-1 text-sm uppercase tracking-[0.3em]">
              {monthYearIn(month, year, lang)}
            </p>
            <p className={`${hf} mt-2 text-3xl text-[var(--accent)]`}>{time}</p>
          </div>
        </div>
        <div className="mt-6 grid gap-6 border-t border-[var(--text)]/30 pt-5 sm:grid-cols-2">
          {vi && (
            <div>
              <p className="text-[10px] uppercase tracking-[0.35em] text-[var(--muted)]">Âm lịch</p>
              <p className="mt-1">{formatLunarDate(data.eventDate)}</p>
            </div>
          )}
          <div>
            <p className="text-[10px] uppercase tracking-[0.35em] text-[var(--muted)]">{tx.placeLabel}</p>
            <p className={`${hf} mt-1 text-xl`}>{data.venueName}</p>
            <p className="text-sm text-[var(--muted)]">{data.venueAddress}</p>
          </div>
        </div>
        {data.message && (
          <p className={`${hf} mt-7 whitespace-pre-line border-l-2 border-[var(--accent)] pl-4 text-lg italic leading-relaxed`}>{data.message}</p>
        )}
      </section>
    );
  }

  return (
    <section id="inv-ceremony" className="reveal mt-12 scroll-mt-16 bg-[var(--panel)] p-2.5 text-[#fffaf0] shadow-lg">
      <div className="border border-white/40 px-5 py-10 outline outline-1 -outline-offset-[6px] outline-white/20">
        {guestName && (
          <div className="mb-6">
            <p className="text-[11px] uppercase tracking-[0.35em] opacity-85">{tx.invited}</p>
            <p className={`${nf} mt-2 text-3xl`}>{guestName}</p>
          </div>
        )}
        <p className="text-[11px] uppercase leading-relaxed tracking-[0.3em] opacity-85">
          {tx.joinUs1}
          <br />
          {tx.joinUs2(groomShort, brideShort)}
        </p>
        <div className="mx-auto my-6 flex items-center justify-center gap-3 text-xs" aria-hidden>
          <span className="h-px w-12 bg-gradient-to-r from-transparent to-current" />✿
          <span className="h-px w-12 bg-gradient-to-l from-transparent to-current" />
        </div>
        <h2 className={`${hf} text-3xl uppercase tracking-[0.15em] sm:text-4xl`}>{data.eventTitle}</h2>
        <p className={`${hf} mt-3 text-lg capitalize italic opacity-90`}>{weekday}</p>
        <div className="mt-4 flex items-center justify-center gap-4">
          <span className="w-20 border-y border-white/50 py-1.5 text-xs uppercase tracking-[0.25em]">{vi ? `Tháng ${month}` : monthIn(month, lang)}</span>
          <span className={`${hf} text-7xl leading-none`}>{String(day).padStart(2, "0")}</span>
          <span className="w-20 border-y border-white/50 py-1.5 text-xs uppercase tracking-[0.25em]">{vi ? `Năm ${year}` : year}</span>
        </div>
        <p className={`${hf} mt-4 text-3xl`}>{time}</p>
        {vi && <p className="mt-1 text-sm italic opacity-80">(Tức {formatLunarDate(data.eventDate)})</p>}
        <p className={`${hf} mt-6 text-lg font-semibold uppercase tracking-wider`}>{tx.atVenue(data.venueName)}</p>
        <p className="mt-1 text-sm opacity-85">{data.venueAddress}</p>
        {data.message && <p className="mt-6 whitespace-pre-line text-sm italic leading-relaxed opacity-90">{data.message}</p>}

        <HeartCalendar date={data.eventDate} hf={hf} lang={lang} />
      </div>
    </section>
  );
}


/** Lịch tháng cưới, ngày cưới là trái tim đập */
function HeartCalendar({ date, hf, lang }: { date: Date; hf: string; lang: InvLang }) {
  const { day, month, year } = vietnamParts(date);
  return (
    <div className="mx-auto mt-10 max-w-xs rounded-xl bg-white/10 p-4">
      <p className={`${hf} mb-3 text-xl`}>
        {monthYearIn(month, year, lang)}
      </p>
      <div className="grid grid-cols-7 gap-1 text-sm">
        {weekdaysShort(lang).map((w) => (
          <div key={w} className="py-1 text-[10px] uppercase tracking-wider opacity-70">
            {w}
          </div>
        ))}
        {monthGrid(date).map((n, i) => (
          <div key={i} className="relative flex aspect-square items-center justify-center">
            {n === day ? (
              <>
                <svg viewBox="0 0 24 24" className="heartbeat absolute inset-0 h-full w-full scale-125 text-[var(--accent)]" aria-hidden>
                  <path
                    fill="currentColor"
                    d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                  />
                </svg>
                <span className="relative text-xs font-bold text-white">{n}</span>
              </>
            ) : (
              <span className="opacity-90">{n ?? ""}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Hộp quà ---------------- */

async function GiftSection({ data, hf, body, tx, tagSlots }: { data: InvitationData; hf: string; body: Body; tx: InvText; tagSlots?: boolean }) {
  const box = await GiftContent({ data, hf });
  if (!box) return null;
  const giftSlot = resolveSectionPhoto(data.sectionPhotos, "gift", data.photos, null);
  return (
    <Section id="inv-gift" body={body}>
      <Heading label="Wedding gift" title={tx.giftTitle} hf={hf} />
      {giftSlot && (
        <div className="mx-auto mb-6 max-w-xs overflow-hidden rounded-2xl border border-[var(--accent)]/30 shadow-sm">
          <Photo
            src={(tagSlots ? withSlot : (u: string) => u)(withFit(photoUrl(giftSlot.photo.storageKey, "lg"), giftSlot), "gift")}
            className="aspect-[4/3] w-full"
          />
        </div>
      )}
      {box}
    </Section>
  );
}

/** Hộp quà (QR chuyển khoản); null khi chưa nhập tài khoản nào */
async function GiftContent({ data, hf }: { data: InvitationData; hf: string }) {
  const sec =
    data.sectionPhotos && typeof data.sectionPhotos === "object" && !Array.isArray(data.sectionPhotos)
      ? (data.sectionPhotos as Record<string, { qrKey?: string } | undefined>)
      : {};
  const groomQr = data.groomQrKey || sec.groomQr?.qrKey || null;
  const brideQr = data.brideQrKey || sec.brideQr?.qrKey || null;

  const list = [
    { side: "groom" as const, bin: data.groomBankBin, account: data.groomBankAccount, holder: data.groomBankHolder, qrKey: groomQr },
    { side: "bride" as const, bin: data.brideBankBin, account: data.brideBankAccount, holder: data.brideBankHolder, qrKey: brideQr },
  ].filter((a) => (!!a.bin && !!a.account) || !!a.qrKey);
  if (list.length === 0) return null;

  const accounts: GiftAccount[] = await Promise.all(
    list.map(async (a) => ({
      side: a.side,
      bank: a.bin ? bankName(a.bin) : "",
      account: a.account ?? "",
      holder: a.holder,
      qrImageUrl: a.qrKey ? mediaUrl(a.qrKey) : null,
      qrSvg:
        a.bin && a.account
          ? await QRCode.toString(vietQrPayload(a.bin, a.account, "Mung cuoi"), { type: "svg", margin: 1, width: 180 })
          : "",
    })),
  );

  return <GiftBox accounts={accounts} headingFont={hf} />;
}

/* ---------------- Hoa văn ---------------- */

function Ornament({ kind }: { kind: Template["ornament"] }) {
  const line = (children: ReactNode) => (
    <div className="flex items-center justify-center gap-3 text-[var(--accent)]" aria-hidden>
      <span className="h-px w-14 bg-gradient-to-r from-transparent to-current" />
      {children}
      <span className="h-px w-14 bg-gradient-to-l from-transparent to-current" />
    </div>
  );
  switch (kind) {
    case "none":
      return <div className="mx-auto h-px w-10 bg-[var(--accent)]" aria-hidden />;
    case "line":
      return line(<span className="text-lg">❖</span>);
    case "stars":
      return (
        <div className="tracking-[1em] text-[var(--accent)]" aria-hidden>
          ✦ ✧ ✦
        </div>
      );
    case "double-happiness":
      return line(
        <span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-current text-2xl font-bold">
          囍
        </span>,
      );
    case "deco":
      return line(<span className="text-sm tracking-[0.4em]">◆◇◆</span>);
    case "clouds":
      return (
        <svg viewBox="0 0 200 40" className="mx-auto h-10 w-52 text-[var(--accent)]" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
          <path d="M0 20 H62 M138 20 H200" />
          <path d="M70 26 c-8 0 -8 -12 2 -12 c2 -10 18 -10 20 0 c4 -6 14 -6 16 2 c2 -8 16 -8 18 2 c8 -2 10 8 2 8 Z" />
          <path d="M92 20 c0 -4 6 -4 6 0" />
        </svg>
      );
    case "leaves":
      return (
        <svg viewBox="0 0 200 40" className="mx-auto h-10 w-52 text-[var(--accent)]" aria-hidden>
          <path d="M10 20 H190" stroke="currentColor" strokeWidth="1" />
          {[40, 70, 130, 160].map((x, i) => (
            <ellipse
              key={x}
              cx={x}
              cy={i % 2 ? 26 : 14}
              rx="10"
              ry="3.6"
              fill="currentColor"
              opacity="0.75"
              transform={`rotate(${x < 100 ? -25 : 25} ${x} ${i % 2 ? 26 : 14})`}
            />
          ))}
          <circle cx="100" cy="20" r="5" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="100" cy="20" r="2" fill="currentColor" />
        </svg>
      );
    case "waves":
      return (
        <svg viewBox="0 0 200 24" className="mx-auto h-6 w-52 text-[var(--accent)]" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="M0 12 Q 12.5 2 25 12 T 50 12 T 75 12 T 100 12 T 125 12 T 150 12 T 175 12 T 200 12" />
          <path d="M20 20 Q 32.5 12 45 20 T 70 20 M130 20 Q 142.5 12 155 20 T 180 20" opacity="0.5" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 200 40" className="mx-auto h-10 w-48 text-[var(--accent)]" aria-hidden>
          <path d="M10 20 Q 50 0 100 20 T 190 20" fill="none" stroke="currentColor" strokeWidth="1.2" />
          {[40, 100, 160].map((x) => (
            <g key={x} transform={`translate(${x} 20)`} fill="currentColor">
              {[0, 72, 144, 216, 288].map((r) => (
                <ellipse key={r} rx="3" ry="6" transform={`rotate(${r}) translate(0 -5)`} opacity="0.75" />
              ))}
              <circle r="2.5" fill="#fff" />
            </g>
          ))}
        </svg>
      );
  }
}
