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
    <div className="space-y-8">
      {/* Phần đầu: ảnh bìa (ảnh đầu album) phủ tối, tên hai bạn chữ có chân, ngày cưới, đếm ngược */}
      <header className={`br-noir relative flex min-h-[15rem] flex-col justify-end rounded-[1.25rem] px-6 pb-7 pt-20 sm:min-h-[16rem] sm:px-8 ${photos[0] ? "br-has-photo" : ""}`}>
        {photos[0] && (
          // eslint-disable-next-line @next/next/no-img-element -- ảnh thiệp đã nén sẵn (webp) qua /media
          <img src={photoUrl(photos[0].storageKey, "lg")} alt="" className="br-cover absolute inset-0 -z-10 h-full w-full object-cover object-[50%_22%]" />
        )}
        <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/50 to-black/15" aria-hidden />
        <span className="absolute left-6 top-6 rounded-full border border-white/25 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.18em] text-white/90 backdrop-blur-sm sm:left-8">
          {t("Gói", "Plan")} {planLabel(wedding.plan, L)}
        </span>
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <h1 className="text-balance break-words text-[2rem] font-normal leading-[1.08] text-white [text-shadow:0_2px_24px_rgb(0_0_0/0.35)] sm:text-[2.8rem]">
              {wedding.groomName} <span className="italic text-rose-200">&amp;</span> {wedding.brideName}
            </h1>
            <p className="mt-2.5 text-sm text-white/75 first-letter:uppercase">
              {formatWeddingDate(wedding.eventDate, L)}
              {days > 0 && <span className="text-white/55"> · {t(`còn ${days} ngày`, `${days} day${days === 1 ? "" : "s"} to go`)}</span>}
            </p>
          </div>
          <Link
            href={`/invite/${wedding.slug}`}
            target="_blank"
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-stone-900 transition hover:-translate-y-px hover:bg-rose-50"
          >
            {t("Xem thiệp", "View invitation")} <span className="br-arrow" aria-hidden>↗</span>
          </Link>
        </div>
      </header>

      <AccessNotice wedding={wedding} prices={prices} lang={L} />

      <section className="card grid gap-6 sm:grid-cols-[1fr_auto]">
        <div>
          <h2 className="text-lg font-semibold">{t("Gửi thiệp", "Send the invitation")}</h2>
          <p className="mb-4 mt-1 text-sm text-stone-500">
            {t("Gửi link chung qua Zalo/Facebook, hoặc tạo link ghi riêng tên từng khách", "Share one link on Zalo/Facebook, or make a link with each guest's name")}
            {sides.length > 0 ? t(" và link riêng cho khách nhà trai / nhà gái", " and separate links for the groom's / bride's guests") : ""}.
          </p>
          <Link
            href={`/dashboard/${wedding.id}/guests`}
            className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 px-4 py-3 transition hover:bg-rose-50"
          >
            <span>
              <span className="block font-semibold text-stone-900"><Icon name="users" /> {t("Danh sách khách mời", "Guest list")}{guestCount ? ` (${guestCount})` : ""}</span>
              <span className="block text-sm text-stone-600">
                {t(
                  "Dán cả danh sách tên, gửi link riêng cho từng người, xem ai đã mở thiệp và ai sẽ đến.",
                  "Paste your whole list, send each guest a personal link, see who opened it and who is coming.",
                )}
              </span>
            </span>
            <span className="shrink-0 text-rose-600">→</span>
          </Link>
          <p className="mb-2 text-sm font-semibold text-stone-700">{t("Hoặc tạo nhanh một link", "Or make a quick link")}</p>
          <GuestLink baseUrl={inviteUrl} sides={sides} />
        </div>
        <div className="text-center">
          <div
            className="mx-auto w-40 [&_svg]:h-auto [&_svg]:w-full"
            // SVG do thư viện qrcode sinh từ link thiệp
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
          <p className="mt-2 text-xs text-stone-500">{t("Mã QR để in lên thiệp giấy", "QR code for printed invitations")}</p>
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
        <span className="shrink-0 text-rose-600">→</span>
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
                    {r.played && "✓ "}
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
