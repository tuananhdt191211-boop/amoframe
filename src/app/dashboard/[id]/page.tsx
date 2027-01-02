import { InvitationViewer } from "@/components/InvitationViewer";
import Link from "next/link";
import QRCode from "qrcode";
import { getPlanPrices } from "@/lib/plan-prices";
import { deleteSongRequest, toggleSongPlayed } from "@/app/actions/music";
import { deleteWedding, toggleWishHidden, updateWedding } from "@/app/actions/wedding";
import {
  getMyWedding,
  getMyWeddingPhotos,
  getMyWeddingRsvps,
  getMyWeddingSongRequests,
  getMyWeddingWishes,
} from "@/lib/dal";
import { db } from "@/lib/db";
import { eventsFor, readExtraEvents } from "@/lib/events";
import { knownEvents, peopleByEvent, rsvpClosedWhy, weddingEndsAt } from "@/lib/rsvp";
import { dayKey } from "@/lib/booking";
import { getLibraryTracks, getOwnTracks, getPlaylistIds } from "@/lib/music";
import { PLANS, formatVnd, nextPlanFor, upgradePrice, upgradesFrom } from "@/lib/plans";
import { siteUrl } from "@/lib/site";
import { weddingToForm } from "@/lib/wedding-form";
import { WeddingForm } from "../WeddingForm";
import { GuestLink } from "./GuestLink";
import { MediaManager } from "./MediaManager";
import { OpeningVideoField } from "./OpeningVideoField";
import { AccessNotice } from "./AccessNotice";
import { RsvpWindow } from "./RsvpWindow";
import { Icon } from "@/components/MenuIcon";
import { getTr } from "@/lib/site-lang-server";
import { planLabel } from "@/lib/plan-features";
import { moneyIn } from "@/lib/site-lang";
import { formatWeddingDate } from "@/lib/dates";
import { daysUntil } from "@/lib/home";
import { mediaUrl, photoUrl } from "@/lib/media";

export const metadata = { title: "Sửa thiệp · Edit invitation" };

const ATTENDANCE_LABEL = {
  vi: { ATTENDING: "Sẽ tham dự", DECLINED: "Không tham dự", MAYBE: "Chưa chắc" },
  en: { ATTENDING: "Attending", DECLINED: "Not attending", MAYBE: "Not sure" },
} as const;

export default async function EditWeddingPage({ params }: PageProps<"/dashboard/[id]">) {
  const { id } = await params;
  const [wedding, rsvps, wishes, photos, songRequests, library, t, prices] = await Promise.all([
    getMyWedding(id),
    getMyWeddingRsvps(id),
    getMyWeddingWishes(id),
    getMyWeddingPhotos(id),
    getMyWeddingSongRequests(id),
    getLibraryTracks(),
    getTr(),
    getPlanPrices(),
  ]);
  const L = t.lang;
  const num = (n: number) => n.toLocaleString(L === "en" ? "en-US" : "vi-VN");
  // Sau getMyWedding (đã kiểm tra quyền sở hữu)
  const [ownTracks, playlistIds, guestCount] = await Promise.all([
    getOwnTracks(wedding.id, wedding.ownerId),
    getPlaylistIds(wedding.id),
    db.guest.count({ where: { weddingId: wedding.id } }),
  ]);
  const plan = PLANS[wedding.plan];
  const next = upgradesFrom(wedding.plan)[0] ?? null;
  const photoPlan = nextPlanFor(wedding.plan, "maxPhotos");
  const videoPlan = upgradesFrom(wedding.plan).find((p) => PLANS[p].videoOpening) ?? null;
  const attending = rsvps.filter((r) => r.attendance === "ATTENDING");
  const totalGuests = attending.reduce((sum, r) => sum + r.guestCount, 0);
  // Thiệp nhiều lễ: số người theo từng lễ, để chốt bàn từng nơi
  const events = eventsFor(wedding).list;
  const byEvent = events.length > 1 ? peopleByEvent(events, rsvps) : null;
  const goingTo = (r: { events: string[] }) => knownEvents(events, r.events).map((e) => e.title).join(", ");
  const inviteUrl = `${siteUrl()}/invite/${wedding.slug}`;
  const days = daysUntil(wedding.eventDate);
  const qrSvg = await QRCode.toString(inviteUrl, { type: "svg", margin: 1, width: 160 });
  // Bên nào có lễ riêng thì cho tạo link mời riêng cho khách bên đó
  const sides = (["groom", "bride"] as const).filter((s) =>
    [wedding.eventSide, ...readExtraEvents(wedding.extraEvents).map((e) => e.side)].includes(s),
  );

  return (
    <div className="-mt-5 space-y-5 sm:mt-0 sm:space-y-7">
      <header className="relative isolate overflow-hidden rounded-[20px] bg-[#540e22] p-5 text-white shadow-sm sm:p-8">
        {photos[0] && (
          // eslint-disable-next-line @next/next/no-img-element -- ảnh đã nén sẵn qua /media
          <img src={photoUrl(photos[0].storageKey, "lg")} alt="" className="absolute inset-y-0 right-0 -z-20 h-full w-full object-cover object-[center_32%] sm:w-2/3" />
        )}
        <span aria-hidden className="absolute inset-0 -z-10" style={{ background: photos[0]
          ? "linear-gradient(90deg,#410b1e 0%,#460d21da 34%,#40091b55 100%),linear-gradient(0deg,#26041499,transparent)"
          : "radial-gradient(ellipse at top right,#a4364d,#70162c 54%,#45091e)" }} />
        <svg aria-hidden viewBox="0 0 190 190" fill="none" stroke="currentColor" className={`pointer-events-none absolute -right-7 -top-8 -z-10 w-48 text-[#ffdfaa] sm:w-72 ${photos[0] ? "opacity-15" : "opacity-35"}`}>
          <circle cx="75" cy="81" r="51" /><circle cx="75" cy="81" r="55" />
          <circle cx="138" cy="100" r="51" /><circle cx="138" cy="100" r="55" />
          <path d="M52 33 38 21l4-10 15-5 9 6-3 17M38 21l28-9m-17 6 8 13 1-16" />
        </svg>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ffdfa8]/40 bg-black/10 px-3 py-1 text-xs font-medium text-[#ffebcb]">
          <Icon name={wedding.plan === "FREE" ? "invite" : "crown"} /> {t("Gói", "Plan")} {planLabel(wedding.plan, L)}
        </span>
        <h1 className="mt-5 max-w-3xl text-[clamp(1.55rem,6.7vw,2.75rem)] leading-tight text-white [overflow-wrap:anywhere]" style={{ fontFamily: 'Georgia, "Times New Roman", serif', fontSizeAdjust: "none", fontWeight: 400 }}>
          {wedding.groomName} <i className="text-[#ffd9a3]">&amp;</i> {wedding.brideName}
        </h1>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-white/90">
          <Icon name="calendar" /> <span className="first-letter:uppercase">{formatWeddingDate(wedding.eventDate, L)}</span>
          {days > 0 && <span>· {t(`còn ${days} ngày`, `${days} day${days === 1 ? "" : "s"} to go`)}</span>}
        </p>
        <InvitationViewer
          src={`/invite/${wedding.slug}`}
          title={t("Xem thiệp", "View invitation")}
          back={t("Quay lại", "Back")}
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#fff9ee] px-5 text-sm font-semibold text-[#6c1027] transition hover:bg-white"
        >
          <Icon name="eye" className="text-lg" /> {t("Xem thiệp", "View invitation")}
        </InvitationViewer>
      </header>

      <AccessNotice wedding={wedding} prices={prices} lang={L} />

      <section className="grid gap-5 rounded-[20px] border border-stone-200 bg-white p-4 shadow-xs sm:p-6 md:grid-cols-[minmax(0,1fr)_12rem] md:gap-8">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold">{t("Gửi thiệp", "Send invitation")}</h2>
          <Link href={`/dashboard/${wedding.id}/guests`} className="my-4 flex items-center gap-3 rounded-xl bg-rose-50 p-3 transition hover:bg-rose-100">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-lg text-rose-700"><Icon name="users" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{t("Danh sách khách mời", "Guest list")} ({guestCount})</span>
              <span className="mt-0.5 block text-xs leading-5 text-stone-600">{t("Gửi hàng loạt, xem phản hồi", "Send in bulk and track replies")}</span>
            </span>
            <Icon name="next" className="text-rose-700" />
          </Link>
          <GuestLink baseUrl={inviteUrl} sides={sides} />
        </div>
        <div className="flex items-center gap-4 border-t border-stone-200 pt-4 md:flex-col md:justify-center md:border-l md:border-t-0 md:pl-6 md:pt-0 md:text-center">
          <div className="w-24 shrink-0 md:w-36 [&_svg]:h-auto [&_svg]:w-full"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
          <div>
            <p className="text-sm font-semibold">{t("Mã QR thiệp chung", "Invitation QR code")}</p>
            <p className="mt-1 text-xs leading-5 text-stone-500">{t("In trên thiệp giấy để khách quét và xem.", "Print on invitations for guests to scan.")}</p>
          </div>
        </div>
      </section>

      <Link
        href={`/dashboard/${wedding.id}/slideshow`}
        className="card flex items-center justify-between gap-4 transition hover:bg-stone-50"
      >
        <span>
          <span className="block text-lg font-semibold"><Icon name="video" /> {t("Slideshow tiệc cưới", "Reception slideshow")}</span>
          <span className="mt-1 block text-sm text-stone-500">
            {PLANS[wedding.plan].slideshow
              ? wedding.slideshowToken
                ? t("Đang bật: lấy link chiếu lên máy chiếu ở tiệc, lời chúc của khách hiện trực tiếp.", "On: get the link for the venue's projector; guests' wishes appear live.")
                : t("Chiếu ảnh cưới, nhạc và lời chúc trực tiếp lên màn hình ở tiệc. Bấm để bật.", "Show your photos, music and live wishes on the screen at the reception. Tap to turn on.")
              : t("Chiếu ảnh cưới và lời chúc trực tiếp lên màn hình tiệc (gói Premium trở lên).", "Show your photos and live wishes on the reception screen (Premium and above).")}
          </span>
        </span>
        <span className="shrink-0 text-rose-600"><Icon name="arrowRight" /></span>
      </Link>

      <Link
        href={`/dashboard/${wedding.id}/music`}
        className="card flex items-center justify-between gap-4 transition hover:bg-stone-50"
      >
        <span>
          <span className="block text-lg font-semibold"><Icon name="music" /> {t("Nhạc ngày cưới", "Wedding day music")}</span>
          <span className="mt-1 block text-sm text-stone-500">
            {plan.musicIdeas
              ? t("Gợi ý bài hát cho từng phần, từ lễ gia tiên đến lúc tiễn khách, rồi gửi danh sách cho MC.", "Song ideas for every part, from the family ceremony to the farewell, ready to send to your MC.")
              : t("Gợi ý bài hát cho từng phần của đám cưới (gói Premium trở lên).", "Song ideas for every part of the wedding (Premium and above).")}
          </span>
        </span>
        <span className="shrink-0 text-rose-600"><Icon name="arrowRight" /></span>
      </Link>

      {next && (
        <div className="card flex flex-wrap items-center justify-between gap-4 border-amber-200 bg-amber-50">
          <div>
            <p className="font-semibold">
              {t(`Nâng cấp ${PLANS[next].label} chỉ`, `Upgrade to ${planLabel(next, "en")} for only`)} {moneyIn(L, upgradePrice(prices, wedding.plan, next))}
            </p>
            <p className="text-sm text-stone-600">
              {wedding.plan === "FREE"
                ? t(
                    `Mở khóa mẫu Premium, hộp quà mừng QR, album ${PLANS.PREMIUM.maxPhotos} ảnh, slide chiếu tiệc cưới, bỏ dòng thương hiệu.`,
                    `Unlock Premium templates, the QR gift box, a ${PLANS.PREMIUM.maxPhotos}-photo album, the reception slideshow, no branding line.`,
                  )
                : t(
                    `Album ${num(PLANS.VIP.maxPhotos)} ảnh, ${PLANS.VIP.maxTracks} bài nhạc và hỗ trợ chỉnh thiệp 1-1.`,
                    `A ${num(PLANS.VIP.maxPhotos)}-photo album, ${PLANS.VIP.maxTracks} tracks and 1-on-1 help with your invitation.`,
                  )}
            </p>
          </div>
          <Link href={`/dashboard/${wedding.id}/upgrade`} className="btn-primary">
            {t("Nâng cấp", "Upgrade")}
          </Link>
        </div>
      )}

      <section className="card">
        <h2 className="text-lg font-semibold">{t("Ảnh cưới", "Wedding photos")}</h2>
        <p className="mb-6 mt-1 text-sm text-stone-500">
          {t(
            "Ảnh dùng cho ảnh bìa, phong bì và album trên thiệp. Ảnh được tự động nén để thiệp tải nhanh.",
            "Used for the cover, the envelope and the album. Photos are compressed automatically so the invitation loads fast.",
          )}
        </p>
        <MediaManager
          weddingId={wedding.id}
          photos={photos}
          maxPhotos={plan.maxPhotos}
          groomPhotoId={wedding.groomPhotoId}
          bridePhotoId={wedding.bridePhotoId}
          upgradeHint={
            photoPlan
              ? t(
                  `Nâng cấp ${PLANS[photoPlan].label} ${formatVnd(upgradePrice(prices, wedding.plan, photoPlan))} để tải tới ${num(PLANS[photoPlan].maxPhotos)} ảnh.`,
                  `Upgrade to ${planLabel(photoPlan, "en")} for ${moneyIn("en", upgradePrice(prices, wedding.plan, photoPlan))} to upload up to ${num(PLANS[photoPlan].maxPhotos)} photos.`,
                )
              : undefined
          }
        />
      </section>

      <section className="card" id="video-mo-thiep">
        <h2 className="text-lg font-semibold">{t("Video mở thiệp", "Opening video")}</h2>
        <p className="mb-6 mt-1 text-sm text-stone-500">
          {t("Thay màn mở đầu của mẫu bằng chính video của hai bạn.", "Replace the template's opening with your own video.")}
        </p>
        <OpeningVideoField
          weddingId={wedding.id}
          videoUrl={wedding.openingVideoKey ? mediaUrl(wedding.openingVideoKey) : null}
          posterUrl={wedding.openingVideoPosterKey ? mediaUrl(wedding.openingVideoPosterKey) : null}
          allowed={plan.videoOpening}
          upgrade={
            videoPlan
              ? {
                  text: t(
                    `Nâng cấp ${PLANS[videoPlan].label} ${formatVnd(upgradePrice(prices, wedding.plan, videoPlan))} để dùng video mở thiệp.`,
                    `Upgrade to ${planLabel(videoPlan, "en")} for ${moneyIn("en", upgradePrice(prices, wedding.plan, videoPlan))} to use an opening video.`,
                  ),
                  href: `/dashboard/${wedding.id}/upgrade`,
                }
              : undefined
          }
        />
      </section>

      <section className="card">
        <h2 className="mb-6 text-lg font-semibold">{t("Thông tin thiệp, nhạc & quà mừng", "Details, music & gifts")}</h2>
        <WeddingForm
          action={updateWedding.bind(null, wedding.id)}
          plan={wedding.plan}
          prices={prices}
          submitLabel={t("Lưu thay đổi", "Save changes")}
          defaults={weddingToForm(wedding, playlistIds)}
          weddingId={wedding.id}
          photos={photos}
          sectionPhotos={wedding.sectionPhotos}
          groomPhotoId={wedding.groomPhotoId}
          bridePhotoId={wedding.bridePhotoId}
          library={library}
          ownTracks={ownTracks}
          draftKey={`wedding-draft:${wedding.ownerId}:${wedding.id}`}
        />
      </section>

      <section className="card">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold"><Icon name="music" /> {t("Yêu cầu bài hát", "Song requests")} ({songRequests.length})</h2>
          {songRequests.length > 0 && (
            <p className="text-sm text-stone-600">
              {t("Chưa phát:", "Not played:")} <b>{songRequests.filter((r) => !r.played).length}</b>
            </p>
          )}
        </div>
        {!wedding.songRequests && (
          <p className="mb-3 text-sm text-stone-500">{t("Đang tắt nhận yêu cầu (bật lại ở bước Nhạc trong form trên).", "Requests are off (turn them on in the Music step of the form above).")}</p>
        )}
        {songRequests.length === 0 ? (
          <p className="text-sm text-stone-500">{t("Chưa có yêu cầu nào. Khách gửi ở mục Trạm phát nhạc trên thiệp.", "No requests yet. Guests send them from the music station on the invitation.")}</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {songRequests.map((r) => (
              <li key={r.id} className={`flex items-start justify-between gap-4 py-3 ${r.played ? "opacity-50" : ""}`}>
                <div className="min-w-0">
                  <p className="font-medium">
                    {r.played && <Icon name="check" />}
                    {r.song}
                  </p>
                  <p className="text-sm text-stone-600">
                    {r.name}
                    {r.message && <span className="text-stone-500"> · “{r.message}”</span>}
                  </p>
                </div>
                <div className="flex shrink-0 gap-3 text-sm">
                  <form action={toggleSongPlayed.bind(null, wedding.id, r.id)}>
                    <button className="text-stone-600 hover:text-stone-900">{r.played ? t("Chưa phát", "Mark unplayed") : t("Đã phát", "Mark played")}</button>
                  </form>
                  <form action={deleteSongRequest.bind(null, wedding.id, r.id)}>
                    <button className="text-red-600 hover:underline">{t("Xóa", "Delete")}</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card scroll-mt-24" id="xac-nhan">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">{t("Khách xác nhận", "RSVPs")} ({rsvps.length})</h2>
          <p className="text-sm text-stone-600">
            {attending.length} {t("phản hồi sẽ tham dự · tổng", "attending · total")} <b>{totalGuests}</b> {t("khách", "guests")}
          </p>
        </div>
        <div className="mb-4 border-b border-stone-100 pb-4">
          <RsvpWindow weddingId={wedding.id} until={wedding.rsvpUntil ? dayKey(wedding.rsvpUntil) : null} closed={rsvpClosedWhy(wedding)} lastDay={dayKey(weddingEndsAt(wedding))} today={dayKey(new Date())} />
        </div>
        {byEvent && attending.length > 0 && (
          <ul className="mb-4 grid gap-2 sm:grid-cols-2">
            {byEvent.events.map(({ event, people }) => (
              <li key={event.id} className="flex items-baseline justify-between gap-3 rounded-xl bg-rose-50/70 px-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="block break-words font-semibold text-stone-900">{event.title}</span>
                  <span className="block text-xs text-stone-500">{formatWeddingDate(event.date, L)}</span>
                </span>
                <span className="shrink-0">
                  <b>{people}</b> {t("người", people === 1 ? "person" : "people")}
                </span>
              </li>
            ))}
            {byEvent.unknown > 0 && (
              <li className="px-1 text-xs text-stone-500 sm:col-span-2">
                {t(`Còn ${byEvent.unknown} người sẽ đến nhưng chưa rõ dự lễ nào.`, `${byEvent.unknown} more coming, events not specified.`)}
              </li>
            )}
          </ul>
        )}
        {rsvps.length === 0 ? (
          <p className="text-sm text-stone-500">{t("Chưa có khách nào phản hồi.", "No replies yet.")}</p>
        ) : (
          <>
          {/* Điện thoại: mỗi khách một dòng thẻ, bảng 5 cột quá hẹp (chữ rớt từng từ) */}
          <ul className="divide-y divide-stone-100 text-sm sm:hidden">
            {rsvps.map((r) => (
              <li key={r.id} className="py-2.5">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 break-words font-medium">{r.name}{r.times > 1 && <span className="ml-1.5 text-xs font-normal text-stone-400">{t(`đã sửa ${r.times - 1} lần`, `edited ${r.times - 1}×`)}</span>}</p>
                  <span className="shrink-0 text-xs font-semibold text-stone-600">
                    {ATTENDANCE_LABEL[L][r.attendance]} · {r.guestCount} {t("người", r.guestCount === 1 ? "person" : "people")}
                  </span>
                </div>
                {byEvent && goingTo(r) && <p className="text-xs text-stone-500">{t("Dự", "Joining")} {goingTo(r)}</p>}
                {r.phone && <p className="text-xs text-stone-500">{r.phone}</p>}
                {r.note && <p className="mt-0.5 whitespace-pre-line break-words text-stone-600">{r.note}</p>}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full text-left text-sm">
              <thead className="text-stone-500">
                <tr>
                  <th className="py-2 pr-4">{t("Tên", "Name")}</th>
                  <th className="py-2 pr-4">{t("Trả lời", "Reply")}</th>
                  <th className="py-2 pr-4">{t("Số người", "Guests")}</th>
                  {byEvent && <th className="py-2 pr-4">{t("Dự lễ", "Events")}</th>}
                  <th className="py-2 pr-4">{t("SĐT", "Phone")}</th>
                  <th className="py-2">{t("Ghi chú", "Note")}</th>
                </tr>
              </thead>
              <tbody>
                {rsvps.map((r) => (
                  <tr key={r.id} className="border-t border-stone-100">
                    <td className="py-2 pr-4 font-medium">{r.name}{r.times > 1 && <span className="ml-1.5 text-xs font-normal text-stone-400">{t(`đã sửa ${r.times - 1} lần`, `edited ${r.times - 1}×`)}</span>}</td>
                    <td className="py-2 pr-4">{ATTENDANCE_LABEL[L][r.attendance]}</td>
                    <td className="py-2 pr-4">{r.guestCount}</td>
                    {byEvent && <td className="py-2 pr-4">{goingTo(r) || "–"}</td>}
                    <td className="py-2 pr-4">{r.phone ?? "–"}</td>
                    <td className="py-2 text-stone-600">{r.note ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      <section className="card scroll-mt-24" id="loi-chuc">
        <h2 className="mb-4 text-lg font-semibold">{t("Sổ lưu bút", "Guestbook")} ({wishes.length})</h2>
        {wishes.length === 0 ? (
          <p className="text-sm text-stone-500">{t("Chưa có lời chúc nào.", "No wishes yet.")}</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {wishes.map((w) => (
              <li key={w.id} className={`flex items-start justify-between gap-4 py-3 ${w.hidden ? "opacity-50" : ""}`}>
                <div>
                  <p className="font-medium">{w.name}</p>
                  <p className="whitespace-pre-line text-sm text-stone-600">{w.message}</p>
                </div>
                <form action={toggleWishHidden.bind(null, wedding.id, w.id)}>
                  <button className="shrink-0 text-sm text-stone-500 hover:text-stone-900">
                    {w.hidden ? t("Hiện lại", "Show") : t("Ẩn", "Hide")}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form action={deleteWedding.bind(null, wedding.id)} className="text-right">
        <button className="text-sm text-red-600 hover:underline">{t("Xóa thiệp này", "Delete this invitation")}</button>
      </form>
    </div>
  );
}
