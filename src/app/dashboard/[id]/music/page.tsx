import Link from "next/link";
import { Icon } from "@/components/MenuIcon";
import { getMyWedding } from "@/lib/dal";
import { formatWeddingDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { planLabel } from "@/lib/plan-features";
import { getPlanPrices } from "@/lib/plan-prices";
import { PLANS, formatVnd, upgradePrice, upgradesFrom } from "@/lib/plans";
import { moneyIn } from "@/lib/site-lang";
import { getTr } from "@/lib/site-lang-server";
import { MOMENT_KEYS, SONG_MOMENTS, readMusicPlan, suggestPlan } from "@/lib/wedding-songs";
import { SONG_IDS, WEDDING_SONGS } from "@/lib/wedding-songs-data";
import { MusicPlanner } from "./MusicPlanner";

export const metadata = { title: "Nhạc ngày cưới · Wedding day music" };

/** Gợi ý nhạc cho từng phần của đám cưới (gói trả phí). Thiệp dùng thử chỉ xem một bài mẫu mỗi phần, kho bài không gửi xuống trình duyệt. */
export default async function WeddingMusicPage({ params }: PageProps<"/dashboard/[id]/music">) {
  const { id } = await params;
  const [wedding, t, prices] = await Promise.all([getMyWedding(id), getTr(), getPlanPrices()]);
  const allowed = PLANS[wedding.plan].musicIdeas;
  const upgrade = upgradesFrom(wedding.plan).find((p) => PLANS[p].musicIdeas) ?? null;
  const requests = allowed
    ? await db.songRequest.findMany({ where: { weddingId: wedding.id, played: false }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, name: true, song: true } })
    : [];
  const sample = allowed ? null : suggestPlan(WEDDING_SONGS, []);
  const byId = new Map(WEDDING_SONGS.map((s) => [s.id, s]));

  return (
    <div className="space-y-6" data-mo="off">
      <div>
        <Link href={`/dashboard/${wedding.id}`} className="text-sm text-stone-500 hover:text-stone-800">
          <Icon name="arrowLeft" /> {wedding.groomName} &amp; {wedding.brideName}
        </Link>
        <h1 className="mt-2 text-2xl font-normal">{t("Nhạc ngày cưới", "Wedding day music")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-stone-600">
          {t(
            "Chọn gu nhạc, nhận danh sách bài hát cho từng phần của đám cưới, sửa theo ý hai bạn rồi gửi cho MC hoặc ban nhạc.",
            "Pick your taste, get songs for every part of the wedding, change what you like, then send the list to your MC or band.",
          )}
        </p>
      </div>

      {allowed ? (
        <MusicPlanner
          weddingId={wedding.id}
          songs={WEDDING_SONGS}
          initial={readMusicPlan(wedding.musicPlan, SONG_IDS)}
          requests={requests}
          heading={`${t("Nhạc đám cưới", "Wedding music")} ${wedding.groomName} & ${wedding.brideName}\n${formatWeddingDate(wedding.eventDate, t.lang)}`}
          lang={t.lang}
        />
      ) : (
        <>
          <section className="card flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-semibold">{t("Gợi ý nhạc dành cho gói Premium trở lên", "Song ideas come with Premium and above")}</p>
              {upgrade && (
                <p className="mt-1 text-sm text-stone-600">
                  {t(
                    `Nâng cấp ${PLANS[upgrade].label} ${formatVnd(upgradePrice(prices, wedding.plan, upgrade))}, trả một lần cho cả đám cưới.`,
                    `Upgrade to ${planLabel(upgrade, "en")} for ${moneyIn("en", upgradePrice(prices, wedding.plan, upgrade))}, paid once for the whole wedding.`,
                  )}
                </p>
              )}
            </div>
            <Link href={`/dashboard/${wedding.id}/upgrade`} className="btn-primary">
              {t("Nâng cấp", "Upgrade")}
            </Link>
          </section>
          <section className="card">
            <h2 className="text-lg font-semibold">{t("Mỗi phần xem trước một bài", "One sample song for each part")}</h2>
            <ul className="mt-3 divide-y divide-stone-100">
              {MOMENT_KEYS.map((k) => {
                const first = sample?.moments[k][0];
                const song = first && "id" in first ? byId.get(first.id) : null;
                return (
                  <li key={k} className="grid gap-0.5 py-3 sm:grid-cols-[14rem_1fr] sm:gap-4">
                    <span className="text-sm text-stone-500">{SONG_MOMENTS[k][t.lang]}</span>
                    {song && (
                      <span className="min-w-0">
                        <span className="font-medium">{song.title}</span> <span className="text-sm text-stone-500">{song.artist}</span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
