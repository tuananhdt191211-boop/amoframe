import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { isAlbumStyle } from "@/lib/album";
import { getPublicWedding } from "@/lib/public-data";
import { PLANS } from "@/lib/plans";
import { mediaUrl } from "@/lib/media";
import { formatWeddingDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { MAIN_EVENT_ID, eventsFor, isSide, sideFromParam } from "@/lib/events";
import { GUEST_TOKEN_PARAM, GUEST_TOKEN_RE } from "@/lib/guests";
import { inviteShareImage } from "@/lib/share-invite";
import { rsvpClosedWhy, rsvpClosesAt } from "@/lib/rsvp";
import { getTemplate } from "@/templates";
import { applyDesign, parseDesign } from "@/templates/design";
import { Invitation } from "@/templates/Invitation";
import { eventTitleIn, longDateIn, pickLang, timeIn } from "@/templates/i18n";
import { GuestBeacon } from "./GuestBeacon";
import { RsvpForm } from "./RsvpForm";
import { SongRequestForm } from "./SongRequestForm";
import { WishForm } from "./WishForm";
import { InvitationLocked } from "./InvitationLocked";
import { isExpired } from "@/lib/wedding-access";

// Mỗi thiệp có slug riêng nên không prerender được; dữ liệu đã được cache trong getPublicWedding nên render vẫn nhanh.
export const instant = false;

/** ?ben=nha-trai | nha-gai: link mời riêng cho khách một bên (khi hai họ tổ chức lễ khác ngày, khác nơi) */
const sideOf = (v: string | string[] | undefined) => sideFromParam(Array.isArray(v) ? v[0] : v);
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Khách trong danh sách khách mời (?k=): tên và bên lấy từ danh sách, nên sửa tên sau khi gửi link vẫn đúng */
async function listedGuest(weddingId: string, token: string | undefined) {
  if (!token || !GUEST_TOKEN_RE.test(token)) return null;
  return db.guest.findFirst({ where: { token, weddingId }, select: { name: true, side: true, token: true } });
}

export async function generateMetadata({ params, searchParams }: PageProps<"/invite/[slug]">): Promise<Metadata> {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const wedding = await getPublicWedding(slug);
  if (!wedding) return {};
  // Ảnh xem trước khi gửi link (Zalo, Facebook) ghi đúng lễ của bên khách
  const { primary } = eventsFor(wedding, sideOf(query.ben));
  if (pickLang(wedding.lang, first(query.lang)) === "en") {
    const title = `${wedding.groomName} & ${wedding.brideName} — Wedding invitation`;
    const when = primary.date.toLocaleDateString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "numeric", month: "long", year: "numeric" });
    const description = `You are warmly invited to our ${eventTitleIn(primary.title, "en", wedding.eventTitleEn).toLowerCase()} on ${when} at ${primary.venueName}.`;
    return { title, description, openGraph: { title, description, locale: "en_US", images: [inviteShareImage(wedding, { side: sideOf(query.ben), lang: "en" })] }, robots: { index: false } };
  }
  const title = `Thiệp cưới ${wedding.groomName} & ${wedding.brideName}`;
  const description = `Trân trọng kính mời bạn đến dự ${primary.title.toLowerCase()} vào ${formatWeddingDate(primary.date)} tại ${primary.venueName}.`;
  return { title, description, openGraph: { title, description, images: [inviteShareImage(wedding, { side: sideOf(query.ben), lang: "vi" })] }, robots: { index: false } };
}

export default async function PublicInvitationPage({ params, searchParams }: PageProps<"/invite/[slug]">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const wedding = await getPublicWedding(slug);
  if (!wedding) notFound();
  // Hết hạn dùng thử / hết thời gian hiển thị của gói: khách chỉ thấy trang tạm khóa (đọc giờ hiện tại)
  await io();
  if (isExpired(wedding)) return <InvitationLocked weddingId={wedding.id} lang={pickLang(wedding.lang, first(query.lang))} />;

  // Link mời riêng: /invite/{slug}?khach=Anh%20Nam (&k=mã khách khi gửi từ danh sách khách mời)
  const listed = await listedGuest(wedding.id, first(query[GUEST_TOKEN_PARAM]));
  const guestName = listed?.name ?? (first(query.khach)?.trim().slice(0, 60) || undefined);
  const listedSide = listed && isSide(listed.side) && listed.side !== "both" ? listed.side : undefined;
  const side = sideOf(query.ben) ?? listedSide;
  const plan = PLANS[wedding.plan];
  // Ngôn ngữ: theo cài đặt của thiệp; thiệp song ngữ cho khách chọn (?lang=en, nút VI / EN)
  const lang = pickLang(wedding.lang, first(query.lang));
  // Sau ngày cưới thì hoặc khi chủ thiệp đã chốt danh sách thì đóng form xác nhận tham dự (giờ hiện tại đã đọc qua io() ở trên)
  const closed = rsvpClosedWhy(wedding);
  const allEvents = eventsFor(wedding).list;
  // Thiệp nhiều lễ: khách chọn dự lễ nào trong các lễ được mời; chỉ được mời một lễ thì ghi nhận luôn lễ đó
  const rsvpEvents =
    allEvents.length > 1
      ? eventsFor(wedding, side).list.map((e) => ({
          id: e.id,
          title: eventTitleIn(e.title, lang, e.id === MAIN_EVENT_ID ? wedding.eventTitleEn : undefined),
          when: `${timeIn(e.date, lang)} · ${longDateIn(e.date, lang)}`,
        }))
      : [];

  return (
    <>
      {listed && <GuestBeacon token={listed.token} />}
      <Invitation
        template={plan.customDesign ? applyDesign(getTemplate(wedding.templateId), parseDesign(wedding.design)) : getTemplate(wedding.templateId)}
        data={wedding}
        side={side}
        lang={lang}
        langSwitch={wedding.lang === "both"}
        guestName={guestName}
        showBranding={plan.branding}
        showGiftBox={plan.giftBox}
        openingVideo={
          plan.videoOpening && wedding.openingVideoKey
            ? { src: mediaUrl(wedding.openingVideoKey), poster: wedding.openingVideoPosterKey ? mediaUrl(wedding.openingVideoPosterKey) : undefined }
            : undefined
        }
        rsvp={<RsvpForm slug={wedding.slug} guestName={guestName} guestToken={listed?.token} closed={closed} events={rsvpEvents} replyBy={wedding.rsvpUntil && !closed ? longDateIn(rsvpClosesAt(wedding), lang) : undefined} />}
        wishForm={<WishForm slug={wedding.slug} guestName={guestName} />}
        songRequestForm={wedding.songRequests ? <SongRequestForm slug={wedding.slug} guestName={guestName} /> : undefined}
        shuffleMusic={wedding.musicShuffle}
        album={{ style: isAlbumStyle(wedding.albumStyle) ? wedding.albumStyle : "auto", seconds: wedding.albumSeconds }}
      />
    </>
  );
}
