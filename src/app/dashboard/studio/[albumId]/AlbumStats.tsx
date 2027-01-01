/* eslint-disable @next/next/no-img-element -- ảnh Studio phát qua route có kiểm tra quyền, đã đổi cỡ sẵn */
import { Icon } from "@/components/MenuIcon";
import type { AlbumStats } from "@/lib/studio-stats";
import { studioMediaUrl } from "@/lib/studio-tags";
import type { SiteLang } from "@/lib/site-lang";

/** Phần "Thống kê" của trang quản lý album: xem, khách, tải, tim, chọn; lượt xem 14 ngày; ảnh được quan tâm nhất */
export function AlbumStatsSection({ stats, lang }: { stats: AlbumStats; lang: SiteLang }) {
  const t = (vi: string, en: string) => (lang === "en" ? en : vi);
  const num = (n: number) => n.toLocaleString(lang === "en" ? "en-US" : "vi-VN");
  const max = Math.max(1, ...stats.daily.map(([, n]) => n));
  const tiles: [string, number, string][] = [
    [t("Lượt xem", "Views"), stats.views, t("mỗi khách tính 1 lần/ngày", "once per visitor a day")],
    [t("Người xem", "Visitors"), stats.visitors, t("trình duyệt khác nhau, 60 ngày", "distinct browsers, 60 days")],
    [t("Lượt tải ảnh", "Downloads"), stats.downloads, t(`${num(stats.downloaders)} người đã tải`, `by ${num(stats.downloaders)} people`)],
    [t("Lượt thả tim", "Likes"), stats.likes, ""],
    [t("Ảnh khách chọn", "Picked photos"), stats.picks, ""],
  ];
  const short = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

  return (
    <section id="thong-ke" className="mt-10 scroll-mt-24">
      <h2 className="text-xl font-bold">{t("Thống kê album", "Album stats")}</h2>
      {stats.views === 0 && stats.downloads === 0 ? (
        <p className="card mt-4 text-center text-sm text-stone-500">
          {t(
            "Chưa có khách nào mở album. Gửi link cho khách: lần đầu có người mở, bạn sẽ nhận được thông báo.",
            "Nobody has opened this album yet. Send the link: you get a notification the first time someone opens it.",
          )}
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {tiles.map(([label, n, hint]) => (
              <div key={label} className="card !p-4">
                <p className="text-xs text-stone-500">{label}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-stone-900">{num(n)}</p>
                {hint && <p className="mt-0.5 text-[11px] text-stone-400">{hint}</p>}
              </div>
            ))}
          </div>

          <div className="card">
            <p className="text-sm font-semibold text-stone-800">{t("Lượt xem 14 ngày qua", "Views, last 14 days")}</p>
            <div className="mt-4 flex h-28 items-end gap-1" role="img" aria-label={t("Biểu đồ lượt xem theo ngày", "Daily views chart")}>
              {stats.daily.map(([d, n]) => (
                <div key={d} className="group flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${short(d)}: ${n}`}>
                  <span className="text-[10px] tabular-nums text-stone-500 opacity-0 transition group-hover:opacity-100">{n}</span>
                  <span className={`w-full rounded-t ${n ? "bg-rose-400" : "bg-stone-200"}`} style={{ height: `${Math.max(3, (n / max) * 100)}%` }} />
                </div>
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-stone-400">
              <span>{short(stats.daily[0][0])}</span>
              <span>{t("Hôm nay", "Today")}</span>
            </div>
          </div>

          {stats.top.length > 0 && (
            <div className="card">
              <p className="text-sm font-semibold text-stone-800">{t("Ảnh được khách quan tâm nhất", "Most loved photos")}</p>
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {stats.top.map((m) => (
                  <li key={m.id} className="overflow-hidden rounded-xl bg-stone-50 ring-1 ring-stone-200/70">
                    <img src={studioMediaUrl(m.id, "thumb")} alt={m.fileName ?? ""} loading="lazy" className="aspect-square w-full object-cover" />
                    <p className="flex flex-wrap gap-x-2 px-2 py-1.5 text-[11px] text-stone-600">
                      <span><Icon name="heart" className="fill-current" /> {num(m.likes)}</span>
                      <span>
                        <Icon name="eye" /> {num(m.views)}
                      </span>
                      <span>
                        <Icon name="download" /> {num(m.downloads)}
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
