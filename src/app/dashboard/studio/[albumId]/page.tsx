/* eslint-disable @next/next/no-img-element -- ảnh Studio phát qua route có kiểm tra quyền, đã đổi cỡ sẵn */
import Link from "next/link";
import { db } from "@/lib/db";
import { notFound } from "next/navigation";
import { deleteStudioAlbum } from "@/app/actions/studio";
import { AlbumSettingsForm } from "@/components/studio/StudioForms";
import { StudioUploader } from "@/components/studio/StudioUploader";
import { paymentAccount } from "@/lib/payments";
import { getMyAlbumPicks, getMyStudioAlbum } from "@/lib/studio-dal";
import { CopyButton } from "@/templates/CopyButton";
import { activeDomainOf, customAlbumUrl } from "@/lib/custom-domain";
import { driveConfig } from "@/lib/google-drive";
import { siteUrl } from "@/lib/site";
import { cameraOf, readOrder, readSections, readShifts, shotAt } from "@/lib/album-order";
import { formatBytes, mediaVersion, storageLimitOf, studioMediaUrl } from "@/lib/studio-tags";
import QRCode from "qrcode";
import { fileLines, lightroomFilter, pickTagLabel, retouchList } from "@/lib/proofing";
import { PickGuestActions } from "./PickActions";
import { VideoManager } from "./VideoManager";
import { QualityCheck } from "./QualityCheck";
import { judge, shotOrder, unpackQc } from "@/lib/photo-qc";
import { readSavedLooks } from "@/lib/photo-edit";
import { Icon } from "@/components/MenuIcon";
import { getTr } from "@/lib/site-lang-server";
import { daysLeft, lastOpenDay } from "@/lib/studio-expiry";
import { deliveryMessage } from "@/lib/delivery-message";
import { formatDay } from "@/lib/booking";
import { requireUser } from "@/lib/dal";
import { albumStats } from "@/lib/studio-stats";
import { AlbumStatsSection } from "./AlbumStats";
import { InviteForm } from "../reviews/ReviewForms";
import { AlbumGrid } from "./AlbumGrid";

export const metadata = { title: "Quản lý album Studio" };

/** Hạn bàn giao cạnh tiêu đề: còn mấy ngày / đã khóa (bấm tới ô đổi hạn) */
function ExpiryChip({ expiresAt, t }: { expiresAt: Date; t: Awaited<ReturnType<typeof getTr>> }) {
  const left = daysLeft(expiresAt) ?? 0;
  const day = formatDay(lastOpenDay(expiresAt), t.lang);
  const tone = left === 0 ? "bg-red-50 text-red-700 ring-red-200" : left <= 7 ? "bg-amber-50 text-amber-800 ring-amber-200" : "bg-stone-50 text-stone-700 ring-stone-200";
  return (
    <a href="#cai-dat" className={`mt-2 ml-0 inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold ring-1 sm:ml-2 ${tone}`}>
      <Icon name="clock" />
      {left === 0 ? t(`Đã hết hạn ${day}, khách không mở được · Gia hạn`, `Expired ${day}, clients can't open it · Extend`) : t(`Mở cho khách tới hết ${day} (còn ${left} ngày)`, `Open to clients until ${day} (${left} days left)`)}
    </a>
  );
}

export default async function StudioAlbumAdminPage({ params, searchParams }: PageProps<"/dashboard/studio/[albumId]">) {
  const [{ albumId }, { chinh }, t, user] = await Promise.all([params, searchParams, getTr(), requireUser()]);
  const album = await getMyStudioAlbum(albumId);
  if (!album) notFound();
  // Admin (studio:edit_any) mở album của Studio khác: quay về trang quản trị, bỏ phần chỉ chủ Studio dùng được
  const mine = album.profile.userId === user.id;
  const [guests, account, paidOrders, videos, ownHost, drive, stats, reviewCount, printOrders, printProducts] = await Promise.all([
    getMyAlbumPicks(album.id),
    paymentAccount(),
    db.studioOrder.aggregate({ where: { albumId: album.id, status: "PAID" }, _count: { _all: true }, _sum: { amount: true } }),
    db.studioAlbumVideo.findMany({ where: { albumId: album.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, provider: true, title: true, url: true, sizeBytes: true, durationSec: true, ready: true, posterKey: true } }),
    activeDomainOf(album.profileId),
    driveConfig(),
    albumStats(album.id),
    db.studioReview.count({ where: { albumId: album.id, submittedAt: { not: null } } }),
    db.studioPrintOrder.groupBy({ by: ["status"], where: { albumId: album.id }, _count: { _all: true } }),
    db.studioPrintProduct.count({ where: { profileId: album.profileId, active: true } }),
  ]);
  const printCount = printOrders.reduce((n, g) => n + g._count._all, 0);
  const printNew = printOrders.find((g) => g.status === "NEW")?._count._all ?? 0;

  const path = `/studio/${album.profile.username}/${album.slug}`;
  // Có tên miền riêng đã xác minh thì gửi khách link trên tên miền đó
  const link = ownHost ? customAlbumUrl(ownHost, album.profile.username, album.slug) : `${siteUrl()}${path}`;
  const qrPng = await QRCode.toDataURL(link, { margin: 2, width: 720, errorCorrectionLevel: "M" });
  const message = deliveryMessage(
    {
      title: album.title,
      link,
      client: album.client?.name ?? null,
      count: album.items.filter((m) => !m.hiddenAt).length,
      visibility: album.visibility,
      lastDay: album.expiresAt && album.visibility === "PASSCODE" ? lastOpenDay(album.expiresAt) : null,
      allowProofing: album.allowProofing,
      pickLimit: album.pickLimit,
      allowDownload: album.allowDownload,
      prints: album.allowPrints && printProducts > 0,
    },
    album.profile.displayName,
    t.lang,
  );
  const usedBytes = album.items.reduce((n, m) => n + m.sizeBytes, 0);
  const pickedIds = new Set(guests.flatMap((g) => g.picks.map((p) => p.media.id)));
  // Tóm tắt bộ lọc ảnh cạnh tiêu đề (cùng cách tính với khung lọc, từ số đo đã lưu)
  const qc = qcSummary(album.items);

  return (
    <>
      <Link href={mine ? "/dashboard/studio" : `/admin/studio/${album.profileId}`} className="text-sm font-semibold text-stone-500 hover:text-stone-900">
        <Icon name="arrowLeft" /> {mine ? "Creator Studio" : album.profile.displayName}
      </Link>
      {!mine && (
        <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {t(
            `Bạn đang quản lý album của Studio ${album.profile.displayName} bằng quyền quản trị. Thay đổi có hiệu lực ngay với khách của họ.`,
            `You are managing an album of ${album.profile.displayName} as an admin. Changes apply to their clients right away.`,
          )}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-normal">{album.title}</h1>
          <p className="mt-1 text-sm text-stone-500">
            {album.items.length} {t("ảnh", "photos")} · {formatBytes(usedBytes)}
          </p>
          {(qc.errors > 0 || qc.groups > 0) && (
            <a href="#loc-anh" className="mt-2 inline-flex flex-wrap items-center gap-x-2 rounded-md bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100">
              <Icon name="warning" />
              {qc.errors > 0 && <span>{qc.errors} {t("ảnh lỗi", "flagged photos")}</span>}
              {qc.errors > 0 && qc.groups > 0 && <span>·</span>}
              {qc.groups > 0 && <span>{qc.groups} {t("nhóm ảnh giống nhau", "look-alike groups")}</span>}
              <span aria-hidden><Icon name="arrowRight" /></span>
            </a>
          )}
          {album.expiresAt && album.visibility === "PASSCODE" && <ExpiryChip expiresAt={album.expiresAt} t={t} />}
        </div>
        <div className="flex flex-wrap gap-2">
          {album.items.length > 1 && (
            <Link href={`/dashboard/studio/${album.id}/collage`} className="btn-primary">
              <Icon name="collage" className="mr-1.5" /> {t("Ghép ảnh", "Make collages")}
            </Link>
          )}
          <Link href={path} className="btn-secondary">
            {t("Xem album", "View album")} <Icon name="arrowRight" />
          </Link>
        </div>
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_1.1fr]">
        <section id="cai-dat" className="card scroll-mt-24 space-y-4">
          <h2 className="text-lg font-bold">{t("Quyền xem & trả ảnh", "Access & delivery")}</h2>
          {/* Link + mã QR gửi khách: link và nút chép một hàng, QR kèm lời dẫn ở hàng dưới (không chen nhau trên điện thoại) */}
          <div className="space-y-3 rounded-2xl bg-stone-50 p-4 ring-1 ring-stone-200/70">
            <div>
              <span className="field-label">{t("Link gửi khách", "Client link")}</span>
              <div className="flex items-center gap-2">
                <input readOnly value={link} aria-label={t("Link gửi khách", "Client link")} className="field-input min-w-0 flex-1 bg-white font-mono text-xs" />
                <CopyButton text={link} label={t("Chép link", "Copy link")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 shrink-0 whitespace-nowrap bg-white text-stone-700" />
              </div>
            </div>
            <div className="flex items-center gap-4">
              <img src={qrPng} alt={t("Mã QR mở album", "Album QR code")} width={96} height={96} className="size-24 shrink-0 rounded-xl bg-white p-1 ring-1 ring-stone-200" />
              <div className="min-w-0">
                <p className="text-xs leading-relaxed text-stone-500">
                  {t("In mã QR lên thiệp cảm ơn, bàn tiệc hay gửi kèm tin nhắn: khách quét là mở album.", "Print the QR on thank-you cards or party tables, or send it in a message: scanning opens the album.")}
                </p>
                <a href={qrPng} download={`qr-${album.slug}.png`} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-1.5 text-xs font-semibold text-stone-700 transition hover:border-stone-400">
                  <Icon name="download" /> {t("Tải mã QR", "Download QR")}
                </a>
              </div>
            </div>
          </div>
          {album.visibility !== "PRIVATE" && album.items.length > 0 && (
            <details className="rounded-2xl bg-stone-50 p-4 text-sm ring-1 ring-stone-200/70">
              <summary className="cursor-pointer font-semibold">
                <Icon name="comment" /> {t("Tin nhắn giao album, soạn sẵn", "Ready-made delivery message")}
              </summary>
              <p className="mt-3 whitespace-pre-line break-words rounded-xl bg-white p-3 text-stone-700 ring-1 ring-stone-200/70">{message}</p>
              <CopyButton text={message} label={t("Chép tin nhắn", "Copy message")} copiedLabel={t("Đã chép", "Copied")} className="bg-white text-stone-700" />
              {album.visibility === "PASSCODE" && <p className="mt-2 text-xs text-stone-500">{t("Mã PIN được lưu dạng mã hóa nên bạn tự điền vào chỗ trống.", "The PIN is stored encrypted, so fill it in yourself.")}</p>}
            </details>
          )}
          <AlbumSettingsForm
            album={{
              id: album.id,
              visibility: album.visibility,
              hasPasscode: !!album.passcodeHash,
              watermarkPreview: album.watermarkPreview,
              allowDownload: album.allowDownload,
              allowProofing: album.allowProofing,
              allowPrints: album.allowPrints,
              pickLimit: album.pickLimit,
              unlockPriceVnd: album.unlockPriceVnd,
              expiresOn: album.expiresAt ? lastOpenDay(album.expiresAt) : "",
            }}
            paymentReady={!!account}
          />
          {mine && album.allowPrints && printProducts === 0 && (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
              {t("Đã bật đặt in nhưng bảng giá in còn trống nên khách chưa thấy nút đặt in.", "Prints are on, but your print price list is empty, so clients don't see the order button yet.")}{" "}
              <Link href="/dashboard/studio/prints?tab=gia" className="font-semibold underline">
                {t("Lập bảng giá in", "Set up print prices")}
              </Link>
            </p>
          )}
          {mine && printCount > 0 && (
            <Link href={`/dashboard/studio/prints?album=${album.id}`} className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-sm ring-1 ring-stone-200 hover:ring-stone-300">
              <span>
                <Icon name="printer" /> {printCount} {t("đơn in ảnh từ album này", "print orders from this album")}
              </span>
              {printNew > 0 && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">{printNew} {t("mới", "new")}</span>}
            </Link>
          )}
          {paidOrders._count._all > 0 && (
            <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {paidOrders._count._all} {t("lượt mua mở khóa", "unlock purchases")} · {(paidOrders._sum.amount ?? 0).toLocaleString("vi-VN")}đ
            </p>
          )}
        </section>
        <StudioUploader
          albumId={album.id} albumTitle={album.title} role={album.profile.role} drive={{ link: drive.link, picker: drive.picker }}
          have={album.items.flatMap((m) => (m.fileName ? [{ id: m.id, name: m.fileName, at: shotAt(m.metadata) }] : []))}
          room={Number(storageLimitOf(album.profile) - album.profile.storageBytes)}
        />
      </div>

      {album.items.length > 0 && (
        <QualityCheck
          albumId={album.id}
          items={album.items.map((m) => ({ id: m.id, fileName: m.fileName, hidden: !!m.hiddenAt, qcFlags: m.qcFlags, qc: m.qcMetrics, picked: pickedIds.has(m.id) }))}
        />
      )}

      <AlbumStatsSection stats={stats} lang={t.lang} />

      {mine && (
        <section id="danh-gia" className="card mt-10 scroll-mt-24 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold">
              <Icon name="star" /> {t("Mời khách đánh giá", "Ask for a review")}
            </h2>
            <Link href="/dashboard/studio/reviews" className="text-sm font-semibold text-rose-600 hover:underline">
              {reviewCount > 0 ? t(`${reviewCount} đánh giá từ album này`, `${reviewCount} reviews from this album`) : t("Tất cả đánh giá", "All reviews")} <Icon name="arrowRight" />
            </Link>
          </div>
          <p className="text-sm text-stone-500">
            {t("Giao ảnh xong, tạo link gửi khách: khách chấm sao, viết cảm nhận, đánh giá hiện trên trang Studio của bạn.", "After delivery, send your client a link: they rate and write a few words, and the review shows on your Studio page.")}
          </p>
          <InviteForm albums={[]} base={siteUrl()} albumId={album.id} />
        </section>
      )}

      <VideoManager albumId={album.id} videos={videos} />

      {(album.allowProofing || guests.length > 0) && (
        <section id="anh-khach-chon" className="mt-10 scroll-mt-24">
          <h2 className="text-xl font-bold">{t("Ảnh khách đã chọn", "Client picks")}</h2>
          {guests.length === 0 ? (
            <p className="card mt-4 text-center text-sm text-stone-500">
              {t("Chưa có khách nào chọn ảnh. Gửi link album cho khách để họ bấm ✓ chọn ảnh.", "No picks yet. Send the album link so clients can tap ✓ on their favorites.")}
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {guests.map((g, gi) => {
                const name = g.guestName ?? `${t("Khách", "Client")} ${gi + 1}`;
                const rows = g.picks.map((p) => ({ fileName: p.media.fileName, fallback: p.media.id, note: p.note, tags: p.tags }));
                const requests = g.picks.filter((p) => p.note || p.tags.length).length;
                return (
                  <div key={g.visitorId} className="card">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">
                          {name} · {g.picks.length}
                          {album.pickLimit ? `/${album.pickLimit}` : ""} {t("ảnh", "photos")}
                          {requests > 0 && (
                            <span className="font-normal text-amber-700">
                              {" "}
                              · {requests} {t("ảnh có yêu cầu chỉnh", "with retouch requests")}
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-xs">
                          {g.submittedAt ? (
                            <span className="font-semibold text-emerald-700">
                              <Icon name="check" /> {t("Đã chốt lúc", "Sent at")} {g.submittedAt.toLocaleString(t("vi-VN", "en-US"), { timeZone: "Asia/Ho_Chi_Minh" })} ·{" "}
                              {t("khách không sửa được nữa", "locked for the client")}
                            </span>
                          ) : (
                            <span className="text-amber-700">
                              {t("Đang chọn, chưa bấm gửi · cập nhật", "Still picking, not sent · updated")}{" "}
                              {g.updatedAt.toLocaleString(t("vi-VN", "en-US"), { timeZone: "Asia/Ho_Chi_Minh" })}
                            </span>
                          )}
                        </p>
                      </div>
                      <PickGuestActions albumId={album.id} visitorId={g.visitorId} submitted={!!g.submittedAt} name={name} />
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <CopyButton text={lightroomFilter(rows)} label={t("Chép cho Lightroom / Capture One", "Copy for Lightroom / Capture One")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 text-stone-700" />
                      <CopyButton text={fileLines(rows)} label={t("Chép mỗi dòng 1 file", "Copy one file per line")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 text-stone-600" />
                      <CopyButton text={retouchList(rows)} label={t("Chép kèm yêu cầu chỉnh", "Copy with retouch notes")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 text-stone-600" />
                    </div>
                    <details className="mt-2 text-xs text-stone-500">
                      <summary className="cursor-pointer">{t("Lọc ảnh khách chọn trong Lightroom thế nào?", "How do I filter the picks in Lightroom?")}</summary>
                      <p className="mt-1">
                        {t("Bấm “Chép cho Lightroom”, mở Library, nhấn", "Tap “Copy for Lightroom”, open Library, press")} <b>\</b>{" "}
                        {t("để hiện Library Filter › Text ›", "to show Library Filter › Text ›")} <b>Filename</b> <Icon name="next" /> <b>Contains</b>,{" "}
                        {t(
                          "dán vào ô tìm. Tên đã bỏ đuôi nên khớp cả file RAW (CR3, NEF, ARW) lẫn JPG. Capture One: Filter › File Name, dán tương tự.",
                          "and paste into the search box. Extensions are dropped so both RAW (CR3, NEF, ARW) and JPG match. Capture One: Filter › File Name, paste the same way.",
                        )}
                      </p>
                    </details>
                    <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-8">
                      {g.picks.map((p) => (
                        <li key={p.media.id} title={p.note ?? undefined}>
                          <img src={studioMediaUrl(p.media.id)} alt="" loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
                          <p className="mt-1 truncate text-[11px] text-stone-600">{p.media.fileName ?? p.media.id}</p>
                          {p.tags.length > 0 && <p className="line-clamp-2 text-[11px] font-semibold text-amber-800">{p.tags.map((k) => pickTagLabel(k, t.lang)).join(" · ")}</p>}
                          {p.note && <p className="line-clamp-2 text-[11px] text-amber-800"><Icon name="edit" /> {p.note}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <AlbumGrid
        albumId={album.id}
        order={readOrder(album.photoOrder)}
        sections={readSections(album.sections)}
        shifts={readShifts(album.cameraShifts)}
        looks={readSavedLooks(album.profile.editPresets)}
        hasLogo={album.watermarkPreview && !!album.profile.watermarkKey}
        open={typeof chinh === "string" ? chinh : undefined}
        photos={album.items.map((m) => ({
          id: m.id,
          edit: m.edit,
          baseV: mediaVersion(m.editBaseKey ?? m.originalKey ?? m.previewKey),
          v: mediaVersion(m.previewKey),
          width: m.width,
          height: m.height,
          caption: m.caption,
          fileName: m.fileName,
          likeCount: m.likeCount,
          hidden: !!m.hiddenAt,
          flags: m.qcFlags,
          original: !!m.originalKey,
          onFeed: m.showOnFeed,
          before: !!m.beforeKey,
          picked: pickedIds.has(m.id),
          cover: m.isCover,
          sectionId: m.sectionId,
          at: shotAt(m.metadata),
          camera: cameraOf(m.metadata),
        }))}
      />

      <details className="mt-12 rounded-2xl border border-red-200 bg-red-50/40 p-4 text-sm">
        <summary className="cursor-pointer font-semibold text-red-700">{t("Xóa album này", "Delete this album")}</summary>
        <p className="mt-2 text-stone-600">{t(
            `Toàn bộ ${album.items.length} ảnh (cả bản gốc) sẽ bị xóa vĩnh viễn, link gửi khách không còn mở được.`,
            `All ${album.items.length} photos (originals included) will be deleted for good, and the client link will stop working.`,
          )}
        </p>
        <form action={deleteStudioAlbum.bind(null, album.id)} className="mt-3">
          <button className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700">{t("Xóa vĩnh viễn", "Delete for good")}</button>
        </form>
      </details>
    </>
  );
}

/** Số ảnh lỗi (trừ trùng) và số nhóm ảnh giống nhau còn chưa chọn (chưa có tấm nào bị ẩn) */
function qcSummary(items: { id: string; fileName: string | null; qcFlags: string[]; qcMetrics: unknown; hiddenAt: Date | null }[]) {
  const rows = shotOrder(items).flatMap((m) => {
    const q = unpackQc(m.qcMetrics);
    return q ? [{ id: m.id, m: q.m, eyesClosed: q.eyesClosed }] : [];
  });
  const res = judge(rows);
  const hidden = new Set(items.filter((m) => m.hiddenAt).map((m) => m.id));
  const errors = items.filter((m) => !m.hiddenAt && (res.flags.get(m.id) ?? m.qcFlags).some((f) => f !== "dup")).length;
  const groups = res.groups.filter((g) => !g.ids.some((id) => hidden.has(id))).length;
  return { errors, groups };
}
