/* eslint-disable @next/next/no-img-element -- ảnh bìa phát qua route có kiểm tra quyền */
import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/MenuIcon";
import { dayKey, formatDay } from "@/lib/booking";
import { myContractProfile } from "@/lib/contracts-server";
import { db } from "@/lib/db";
import { FILM_STATUS, filmPosterUrl, filmStatus } from "@/lib/film-rules";
import { getTr } from "@/lib/site-lang-server";
import { NewFilmForm } from "./FilmForms";

export const metadata: Metadata = { title: "Duyệt phim" };

export default async function FilmsPage() {
  const [profile, t] = await Promise.all([myContractProfile(), getTr()]);
  const films = await db.studioFilm.findMany({
    where: { profileId: profile.id },
    orderBy: { updatedAt: "desc" },
    include: { versions: { where: { ready: true }, orderBy: { number: "desc" }, take: 1, select: { id: true, number: true, sentAt: true, posterKey: true, notes: { select: { doneAt: true } } } } },
  });
  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/studio" className="text-sm font-semibold text-stone-500 hover:text-stone-900">
          <Icon name="arrowLeft" /> Creator Studio
        </Link>
        <h1 className="mt-2 text-3xl font-normal">{t("Duyệt phim", "Film review")}</h1>
        <p className="mt-1 max-w-2xl text-stone-600">
          {t(
            "Đăng bản dựng phóng sự, gửi khách một link. Khách xem trên điện thoại và ghi chú ngay tại đoạn muốn sửa; bạn sửa theo danh sách rồi đăng bản mới vào cùng link đó.",
            "Upload a cut and send your client one link. They watch on their phone and leave notes at the exact moment; you work through the list and upload the next cut to the same link.",
          )}
        </p>
      </div>
      <NewFilmForm />
      {films.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {films.map((f) => {
            const v = f.versions[0];
            const st = FILM_STATUS[filmStatus(f, v)];
            const todo = v?.notes.filter((n) => !n.doneAt).length ?? 0;
            return (
              <li key={f.id}>
                <Link href={`/dashboard/studio/films/${f.id}`} className="block overflow-hidden rounded-2xl bg-white ring-1 ring-stone-200 transition hover:ring-stone-400">
                  <span className="grid aspect-video place-items-center bg-stone-900 text-2xl text-white/60">
                    {v?.posterKey ? <img src={filmPosterUrl(v.id, f.token)} alt="" loading="lazy" className="h-full w-full object-contain" /> : <Icon name="video" />}
                  </span>
                  <span className="block p-4">
                    <span className="block truncate font-semibold">{f.title}</span>
                    <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-stone-600">
                      <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${st.chip}`}>{t(st.vi, st.en)}</span>
                      {v && <span>{t(`Bản ${v.number}`, `Cut ${v.number}`)}</span>}
                      {todo > 0 && !f.approvedAt && <span>{t(`${todo} chỗ cần sửa`, `${todo} to fix`)}</span>}
                    </span>
                    <span className="mt-1 block text-xs text-stone-500">{formatDay(dayKey(f.updatedAt), t.lang)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
