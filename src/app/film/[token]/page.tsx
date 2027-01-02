/* eslint-disable @next/next/no-img-element -- ảnh đại diện Studio phát qua route riêng */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/components/MenuIcon";
import { T } from "@/components/T";
import { FilmReview, RefreshOnReturn } from "@/components/studio/FilmReview";
import { zaloLink } from "@/components/studio/StudioServer";
import { getCurrentUser } from "@/lib/dal";
import { filmPosterUrl, filmSpan, filmTag, filmVideoUrl, unsentNotes } from "@/lib/film-rules";
import { filmByToken } from "@/lib/film-server";
import { getTr } from "@/lib/site-lang-server";
import { readVisitorId } from "@/lib/studio-access";
import { studioProfileImageUrl } from "@/lib/studio-tags";

// Mỗi phim một khóa riêng, luôn đọc góp ý mới nhất
export const instant = false;

export const metadata: Metadata = {
  title: "Xem và góp ý phim cưới",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function Film({ params, searchParams }: PageProps<"/film/[token]">) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const film = await filmByToken(token);
  if (!film) notFound();
  const [viewer, vid, t] = await Promise.all([getCurrentUser(), readVisitorId(), getTr()]);
  const p = film.profile;
  const avatar = studioProfileImageUrl(p.id, "avatar", p.avatarKey);
  const latest = film.versions[0];
  const v = film.versions.find((x) => String(x.number) === sp.ban) ?? latest;
  const isLatest = v === latest;
  const before = isLatest ? film.versions[1] : undefined;
  const fixed = before?.notes.filter((n) => n.doneAt).length ?? 0;

  return (
    <>
      <header className="flex items-center gap-3">
        {avatar ? (
          <img src={avatar} alt="" className="size-11 rounded-full object-cover ring-1 ring-stone-200" />
        ) : (
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-rose-100 text-lg font-bold text-rose-700">{p.displayName.slice(0, 1)}</span>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-normal text-stone-900 sm:text-2xl">{film.title}</h1>
          <p className="truncate text-sm text-stone-600">{p.displayName}</p>
        </div>
        {p.contactZalo && (
          <a href={zaloLink(p.contactZalo)} target="_blank" rel="noopener noreferrer" className="btn-secondary shrink-0 !px-4 !py-2 text-sm">
            Zalo
          </a>
        )}
      </header>

      {viewer?.id === p.userId && (
        <p className="mt-4 rounded-xl bg-stone-100 px-4 py-3 text-sm text-stone-700">
          {t("Đây là trang khách nhìn thấy.", "This is what your client sees.")}{" "}
          <Link href={`/dashboard/studio/films/${film.id}`} className="font-semibold text-rose-600 hover:underline">
            {t("Về trang quản lý phim", "Manage this film")}
          </Link>
        </p>
      )}

      {film.versions.length > 1 && (
        <nav className="mt-4 flex gap-1.5 overflow-x-auto pb-1 text-sm" aria-label={t("Các bản dựng", "Cuts")}>
          {film.versions.map((x) => (
            <Link
              key={x.id}
              href={x === latest ? `/film/${token}` : `/film/${token}?ban=${x.number}`}
              scroll={false}
              aria-current={x === v ? "page" : undefined}
              className={`shrink-0 rounded-lg px-3.5 py-2 font-semibold ring-1 ${x === v ? "bg-stone-900 text-white ring-stone-900" : "bg-white text-stone-600 ring-stone-200"}`}
            >
              {t(`Bản ${x.number}`, `Cut ${x.number}`)}
              {x === latest && ` · ${t("mới nhất", "latest")}`}
            </Link>
          ))}
        </nav>
      )}

      {film.approvedAt && isLatest && (
        <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
          <Icon name="checkCircle" />{" "}
          {t(`${film.approvedName} đã duyệt bản này. Studio sẽ xuất phim hoàn chỉnh cho bạn. Muốn sửa thêm, nhắn studio mở lại góp ý.`, `${film.approvedName} approved this cut. The studio will export the final film. To change anything else, ask the studio to reopen it.`)}
        </p>
      )}
      {!isLatest && <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">{t("Bạn đang xem bản cũ. Góp ý mới ghi ở bản mới nhất.", "You are watching an older cut. New notes go on the latest one.")}</p>}

      <div className="mt-4">
        {!v ? (
          <p className="rounded-2xl bg-stone-50 px-5 py-12 text-center text-stone-600 ring-1 ring-stone-200">{t("Studio đang chuẩn bị bản dựng đầu tiên. Bạn mở lại link này sau nhé.", "The studio is preparing the first cut. Please open this link again later.")}</p>
        ) : (
          <FilmReview
            key={v.id}
            src={v.storageKey && filmVideoUrl(v.id, token)}
            poster={v.posterKey && filmPosterUrl(v.id, token)}
            duration={v.durationSec}
            ratio={v.width && v.height ? v.width / v.height : null}
            notes={v.notes.map((n) => ({ id: n.id, startSec: n.startSec, endSec: n.endSec, tag: n.tag, body: n.body, name: n.name, reply: n.reply, done: !!n.doneAt, mine: !!vid && n.visitorId === vid }))}
            mode={{ kind: "guest", token, versionId: v.id, open: isLatest && !film.approvedAt, unsent: unsentNotes(v.sentAt, v.notes), sent: !!v.sentAt }}
          >
            {v.message && (
              <p className="whitespace-pre-line rounded-2xl bg-stone-50 px-4 py-3 text-sm text-stone-800 ring-1 ring-stone-200">
                <b>{t("Studio nhắn:", "From the studio:")}</b> {v.message}
              </p>
            )}
            {before && before.notes.length > 0 && (
              <details className="rounded-2xl bg-white ring-1 ring-stone-200">
                <summary className="cursor-pointer px-4 py-3 font-semibold">
                  {t(`Góp ý bản ${before.number}: studio đã sửa ${fixed}/${before.notes.length}`, `Notes on cut ${before.number}: ${fixed}/${before.notes.length} fixed`)}
                </summary>
                <ul className="divide-y divide-stone-100 border-t border-stone-100 px-4 text-sm">
                  {before.notes.map((n) => {
                    const tag = filmTag(n.tag);
                    return (
                      <li key={n.id} className="py-3">
                        <p>
                          <b className="tabular-nums">{filmSpan(n)}</b> {tag && <span className="text-stone-600">{t(tag.vi, tag.en)}</span>}{" "}
                          {n.doneAt && (
                            <span className="font-semibold text-emerald-700">
                              <Icon name="check" /> {t("Đã sửa", "Fixed")}
                            </span>
                          )}
                        </p>
                        {n.body && <p className="mt-0.5 whitespace-pre-line break-words text-stone-700">{n.body}</p>}
                        {n.reply && (
                          <p className="mt-1 whitespace-pre-line break-words text-stone-600">
                            <b>Studio:</b> {n.reply}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}
          </FilmReview>
        )}
      </div>
      <RefreshOnReturn />
    </>
  );
}

export default function FilmPage(props: PageProps<"/film/[token]">) {
  return (
    <div className="br-theme relative isolate min-h-screen">
      <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-5 sm:pt-8">
        <Suspense fallback={<div className="h-[60vh] animate-pulse rounded-2xl bg-stone-100" />}>
          <Film {...props} />
        </Suspense>
        <p className="mt-12 text-center text-xs text-stone-500">
          <T vi="Gửi qua Amoframe. Chỉ người có link này xem được phim." en="Sent via Amoframe. Only people with this link can watch the film." />
        </p>
      </main>
    </div>
  );
}
