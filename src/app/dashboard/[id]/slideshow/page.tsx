/* eslint-disable @next/next/no-img-element -- mã QR dạng data URL */
import Link from "next/link";
import QRCode from "qrcode";
import { getMyWedding } from "@/lib/dal";
import { db } from "@/lib/db";
import { getPlanPrices } from "@/lib/plan-prices";
import { PLANS, formatVnd, upgradePrice, upgradesFrom } from "@/lib/plans";
import { planLabel } from "@/lib/plan-features";
import { siteUrl } from "@/lib/site";
import { moneyIn } from "@/lib/site-lang";
import { getTr } from "@/lib/site-lang-server";
import { CopyButton } from "@/templates/CopyButton";
import { Icon } from "@/components/MenuIcon";
import { SlideshowControls } from "./SlideshowControls";
import { SlideshowEditor } from "./SlideshowEditor";
import { formatWeddingDate } from "@/lib/dates";
import { isFxChoice, readSlides } from "@/lib/slideshow-slides";
import "@/app/slideshow/slideshow.css";

export const metadata = { title: "Slideshow tiệc cưới · Reception slideshow" };

export default async function SlideshowAdminPage({ params }: PageProps<"/dashboard/[id]/slideshow">) {
  const { id } = await params;
  const [wedding, t, prices] = await Promise.all([getMyWedding(id), getTr(), getPlanPrices()]);
  const plan = PLANS[wedding.plan];
  const [photoList, tracks, wishes] = await Promise.all([
    db.photo.findMany({
      where: { weddingId: wedding.id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, storageKey: true, width: true, height: true },
    }),
    db.weddingTrack.count({ where: { weddingId: wedding.id } }),
    db.wish.count({ where: { weddingId: wedding.id, hidden: false } }),
  ]);
  const photos = photoList.length;
  const slides = readSlides(wedding.slideshowSlides, new Set(photoList.map((p) => p.id)), plan.maxPhotos);
  const slideCount = slides ? slides.length : photos;
  const link = wedding.slideshowToken ? `${siteUrl()}/slideshow/${wedding.slideshowToken}` : null;
  const qr = link ? await QRCode.toDataURL(link, { margin: 2, width: 480, errorCorrectionLevel: "M" }) : null;
  const upgrade = upgradesFrom(wedding.plan).find((p) => PLANS[p].slideshow) ?? null;

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/dashboard/${wedding.id}`} className="text-sm text-stone-500 hover:text-stone-800">
          <Icon name="arrowLeft" /> {wedding.groomName} &amp; {wedding.brideName}
        </Link>
        <h1 className="mt-2 text-2xl font-normal">{t("Slideshow tiệc cưới", "Reception slideshow")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-stone-600">
          {t(
            "Chiếu ảnh cưới lên màn hình / máy chiếu ở tiệc: màn tên hai bạn, ảnh album chuyển cảnh chậm, nhạc của thiệp, lời chúc khách gửi hiện lên ngay trong tiệc và mã QR để khách quét gửi lời chúc.",
            "Show your wedding photos on the screen or projector at the reception: your names, the album with slow cinematic transitions, your invitation's music, guests' wishes appearing live and a QR code so guests can send theirs.",
          )}
        </p>
      </div>

      {!plan.slideshow ? (
        <section className="card flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-semibold">{t("Slideshow dành cho gói Premium trở lên", "The slideshow comes with Premium and above")}</p>
            {upgrade && (
              <p className="mt-1 text-sm text-stone-600">
                {t(
                  `Nâng cấp ${PLANS[upgrade].label} chỉ ${formatVnd(upgradePrice(prices, wedding.plan, upgrade))}, trả một lần cho cả đám cưới.`,
                  `Upgrade to ${planLabel(upgrade, "en")} for ${moneyIn("en", upgradePrice(prices, wedding.plan, upgrade))}, paid once for the whole wedding.`,
                )}
              </p>
            )}
          </div>
          <Link href={`/dashboard/${wedding.id}/upgrade`} className="btn-primary">
            {t("Nâng cấp", "Upgrade")}
          </Link>
        </section>
      ) : (
        <>
          <section className="card grid gap-6 sm:grid-cols-[1fr_auto]">
            <div className="min-w-0 space-y-4">
              <h2 className="text-lg font-semibold">{t("Link trình chiếu", "Slideshow link")}</h2>
              {link ? (
                <>
                  <input readOnly aria-label={t("Link trình chiếu", "Slideshow link")} value={link} className="field-input font-mono text-xs" />
                  <div className="flex flex-wrap gap-2">
                    <a href={link} target="_blank" rel="noopener noreferrer" className="btn-primary !px-5 !py-2 text-sm">
                      <Icon name="play" /> {t("Mở slideshow", "Open the slideshow")}
                    </a>
                    <CopyButton text={link} label={t("Chép link", "Copy link")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 text-stone-600" />
                    {qr && (
                      <a href={qr} download="slideshow-qr.png" className="rounded-lg border border-current px-4 py-1.5 text-xs text-stone-600 transition hover:opacity-70">
                        <Icon name="download" /> {t("Tải mã QR", "Download QR")}
                      </a>
                    )}
                  </div>
                  <p className="text-xs text-stone-500">
                    {t(
                      "Gửi link (hoặc mã QR) cho người lo máy chiếu ở nhà hàng, không cần đăng nhập. Ai có link đều mở được: lỡ chia sẻ nhầm thì bấm Đổi link mới bên dưới.",
                      "Send the link (or QR code) to whoever runs the projector at the venue; no login needed. Anyone with the link can open it, so if it leaks, press New link below.",
                    )}
                  </p>
                </>
              ) : (
                <p className="text-sm text-stone-600">{t("Bật slideshow để tạo link trình chiếu riêng cho đám cưới của bạn.", "Turn the slideshow on to get a private link for your wedding.")}</p>
              )}
              <SlideshowControls
                weddingId={wedding.id}
                enabled={!!link}
                initial={{ seconds: wedding.slideshowSeconds, wishes: wedding.slideshowWishes, qr: wedding.slideshowQr }}
              />
            </div>
            {qr && <img src={qr} alt={t("Mã QR mở slideshow", "Slideshow QR code")} width={140} height={140} className="h-36 w-36 rounded-xl ring-1 ring-stone-200" />}
          </section>

          <section className="card space-y-3">
            <h2 className="text-lg font-semibold">{t("Nội dung sẽ chiếu", "What will be shown")}</h2>
            <ul className="grid gap-3 sm:grid-cols-3">
              <Stat n={slideCount} label={t("slide (ảnh và trang chữ)", "slides (photos and text pages)")} warn={photos === 0 ? t("Chưa có ảnh: tải ảnh ở trang sửa thiệp", "No photos yet: upload them on the edit page") : null} />
              <Stat n={tracks} label={t("bài nhạc nền", "background tracks")} warn={tracks === 0 ? t("Chưa có nhạc: slideshow chạy không tiếng", "No music: the slideshow will be silent") : null} />
              <Stat n={wishes} label={t("lời chúc (thêm trực tiếp trong tiệc)", "wishes (more arrive live)")} />
            </ul>
            <p className="text-xs text-stone-500">
              {t(
                "Thứ tự và hiệu ứng theo phần Sắp xếp trình chiếu bên dưới. Lời chúc bạn ẩn trong Sổ lưu bút cũng biến mất khỏi màn chiếu.",
                "Order and effects follow Arrange the slideshow below. Wishes you hide in the guestbook disappear from the screen too.",
              )}
            </p>
          </section>

          <SlideshowEditor
            weddingId={wedding.id}
            photos={photoList}
            initialSlides={slides}
            initialFx={isFxChoice(wedding.slideshowFx) ? wedding.slideshowFx : "auto"}
            defaultSeconds={wedding.slideshowSeconds}
            showEn={wedding.lang === "en"}
            intro={{
              kicker: (wedding.lang === "en" && wedding.eventTitleEn) || wedding.eventTitle,
              names: [wedding.groomName, wedding.brideName],
              date: formatWeddingDate(wedding.eventDate, wedding.lang === "en" ? "en" : "vi"),
            }}
          />

          <section className="card space-y-2 text-sm text-stone-700">
            <h2 className="text-lg font-semibold">{t("Mẹo cho ngày cưới", "Tips for the big day")}</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>{t("Mở thử trên chính laptop nối máy chiếu trước giờ tiệc, kiểm tra mạng wifi của nhà hàng.", "Test it on the projector laptop before the party and check the venue's wifi.")}</li>
              <li>{t("Bấm “Bắt đầu trình chiếu” để vào toàn màn hình và phát nhạc. Phím F: toàn màn hình, Space: dừng / chạy, M: tắt nhạc.", "Press “Start the slideshow” to go full screen with music. Keys: F full screen, Space pause / play, M mute.")}</li>
              <li>{t("Tắt chế độ ngủ / tiết kiệm pin của laptop để màn hình không tắt giữa chừng.", "Turn off the laptop's sleep / battery saver so the screen stays on.")}</li>
              <li>{t("Nếu nhà hàng có loa riêng, tắt nhạc slideshow (phím M) để không lẫn tiếng.", "If the venue plays its own music, mute the slideshow (M).")}</li>
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

function Stat({ n, label, warn }: { n: number; label: string; warn?: string | null }) {
  return (
    <li className="rounded-xl bg-stone-50 px-4 py-3">
      <p className="text-2xl font-bold">{n.toLocaleString("vi-VN")}</p>
      <p className="text-xs text-stone-500">{label}</p>
      {warn && <p className="mt-1 text-xs font-semibold text-amber-700">{warn}</p>}
    </li>
  );
}
