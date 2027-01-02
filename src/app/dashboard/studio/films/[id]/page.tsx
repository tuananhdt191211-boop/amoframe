import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/MenuIcon";
import { FilmReview, RefreshOnReturn } from "@/components/studio/FilmReview";
import { dayKey, formatDay } from "@/lib/booking";
import { myContractProfile } from "@/lib/contracts-server";
import { db } from "@/lib/db";
import { FILM_STATUS, filmPath, filmPosterUrl, filmStatus, filmVideoUrl } from "@/lib/film-rules";
import { siteUrl } from "@/lib/site";
import { getTr } from "@/lib/site-lang-server";
import { formatBytes } from "@/lib/studio-tags";
import { formatDuration } from "@/lib/studio-video";
import { CopyButton } from "@/templates/CopyButton";
import { CutButtons, CutUpload, ExportNotes, FilmSettings, ReopenButton } from "../FilmForms";

export const metadata: Metadata = { title: "Duyệt phim" };

export default async function FilmManagePage({ params, searchParams }: PageProps<"/dashboard/studio/films/[id]">) {
  const [{ id }, sp, profile, t] = await Promise.all([params, searchParams, myContractProfile(), getTr()]);
  const film = await db.studioFilm.findFirst({
    where: { id, profileId: profile.id },
    include: { versions: { orderBy: { number: "desc" }, include: { notes: { orderBy: [{ startSec: "asc" }, { createdAt: "asc" }] } } } },
  });
  if (!film) notFound();
  const ready = film.versions.filter((v) => v.ready);
  const latest = ready[0];
  const v = ready.find((x) => String(x.number) === sp.ban) ?? latest;
  const st = FILM_STATUS[filmStatus(film, latest)];
  const link = `${siteUrl()}${filmPath(film.token)}`;
  const message =
    latest && latest.number > 1
      ? t(`Studio đã sửa xong bản ${latest.number} của “${film.title}”. Anh chị xem lại và ghi chú tại đúng đoạn cần sửa ở link này nhé: ${link}`, `Cut ${latest.number} of “${film.title}” is ready. Please watch and leave notes at the exact moment here: ${link}`)
      : t(`Phim “${film.title}” đã có bản dựng. Anh chị mở link, xem và bấm “Ghi chú” tại đoạn muốn sửa giúp studio nhé: ${link}`, `The first cut of “${film.title}” is ready. Open the link, watch, and tap “Add note” wherever you want a change: ${link}`);
  const next = (film.versions[0]?.number ?? 0) + 1;
  const unfinished = film.versions.find((x) => !x.ready);

  return (
    <div className="space-y-5">
      <div>
        <Link href="/dashboard/studio/films" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
          <Icon name="arrowLeft" /> {t("Duyệt phim", "Film review")}
        </Link>
        <h1 className="mt-2 break-words text-3xl font-normal">{film.title}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-stone-600">
          <span className={`rounded-md px-2.5 py-1 text-xs font-semibold ${st.chip}`}>{t(st.vi, st.en)}</span>
          {film.approvedAt ? (
            <span>
              {film.approvedName}, {formatDay(dayKey(film.approvedAt), t.lang)} · <ReopenButton filmId={film.id} />
            </span>
          ) : (
            latest?.sentAt && (
              <span>
                {latest.sentName}, {formatDay(dayKey(latest.sentAt), t.lang)}
              </span>
            )
          )}
        </p>
      </div>

      {latest && (
        <div className="flex flex-wrap items-center gap-2">
          <CopyButton text={message} label={t("Chép tin nhắn kèm link gửi khách", "Copy message with client link")} copiedLabel={t("Đã chép, dán vào Zalo", "Copied, paste it in Zalo")} className="!mt-0 !rounded-lg !border-brand bg-brand !px-5 !py-2.5 !text-sm font-semibold text-white" />
          <CopyButton text={link} label={t("Chỉ chép link", "Copy link only")} copiedLabel={t("Đã chép", "Copied")} className="!mt-0 !rounded-lg !border-stone-300 !px-4 !py-2.5 !text-sm font-semibold text-stone-700" />
          <Link href={filmPath(film.token)} className="px-2 py-2 text-sm font-semibold text-stone-600 hover:text-stone-900">
            {t("Xem như khách", "View as client")} <Icon name="arrowRight" />
          </Link>
        </div>
      )}

      {ready.length > 1 && (
        <nav className="flex gap-1.5 overflow-x-auto pb-1 text-sm" aria-label={t("Các bản dựng", "Cuts")}>
          {ready.map((x) => (
            <Link key={x.id} href={x === latest ? `/dashboard/studio/films/${film.id}` : `?ban=${x.number}`} scroll={false} aria-current={x === v ? "page" : undefined} className={`shrink-0 rounded-lg px-3.5 py-2 font-semibold ring-1 ${x === v ? "bg-stone-900 text-white ring-stone-900" : "bg-white text-stone-600 ring-stone-200"}`}>
              {t(`Bản ${x.number}`, `Cut ${x.number}`)}
              {x.notes.length > 0 && ` · ${x.notes.length} ${t("góp ý", "notes")}`}
            </Link>
          ))}
        </nav>
      )}

      {v && (
        <FilmReview
          key={v.id}
          src={v.storageKey && filmVideoUrl(v.id, film.token)}
          poster={v.posterKey && filmPosterUrl(v.id, film.token)}
          duration={v.durationSec}
          ratio={v.width && v.height ? v.width / v.height : null}
          notes={v.notes.map((n) => ({ id: n.id, startSec: n.startSec, endSec: n.endSec, tag: n.tag, body: n.body, name: n.name, reply: n.reply, done: !!n.doneAt, mine: false }))}
          mode={{ kind: "studio" }}
        >
          {v.notes.length > 0 && <ExportNotes fileName={`gop-y-ban-${v.number}.srt`} notes={v.notes.map((n) => ({ startSec: n.startSec, endSec: n.endSec, name: n.name, body: n.body, tag: n.tag }))} />}
        </FilmReview>
      )}

      <section className="space-y-3">
        <h2 className="text-xl font-bold">{ready.length ? t(`Đăng bản ${next}`, `Upload cut ${next}`) : t("Đăng bản dựng đầu tiên", "Upload the first cut")}</h2>
        {/* Bản tải dở: khung tải vẫn nằm đây để tiến độ không mất khi trang nạp lại giữa chừng */}
        <CutUpload filmId={film.id} next={unfinished ? unfinished.number : next} />
      </section>

      {film.versions.length > 0 && (
        <section>
          <h2 className="text-xl font-bold">{t("Các bản đã đăng", "Uploaded cuts")}</h2>
          <ul className="mt-3 divide-y divide-stone-100 rounded-2xl bg-white px-4 ring-1 ring-stone-200">
            {film.versions.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-4 py-3">
                <span className="min-w-0">
                  <b>{t(`Bản ${x.number}`, `Cut ${x.number}`)}</b>{" "}
                  <span className={`text-sm ${x.ready ? "text-stone-600" : "text-amber-700"}`}>
                    {x.ready
                      ? [formatDay(dayKey(x.createdAt), t.lang), formatDuration(x.durationSec), x.storageKey ? formatBytes(x.sizeBytes) : t("đã xóa file", "file deleted")].filter(Boolean).join(" · ")
                      : t("Đang tải, hoặc tải dở. Nếu đã dừng thì xóa bản này rồi tải lại.", "Uploading, or not finished. If it stopped, delete this cut and upload again.")}
                  </span>
                </span>
                <CutButtons id={x.id} number={x.number} canPurge={x.ready && x !== latest && !!x.storageKey} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <FilmSettings filmId={film.id} title={film.title} />
      <RefreshOnReturn />
    </div>
  );
}
