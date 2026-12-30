import { playfair } from "@/templates/fonts";
import { CREATE_HREF } from "@/lib/auth-redirect";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { getMomentStats, getMoments, type MomentSort } from "@/lib/moments";
import { photoUrl } from "@/lib/media";
import { SiteFooter, SiteHeader } from "@/components/site/Brand";
import { SITE_NAME } from "@/lib/site";
import { getTemplate } from "@/templates";
import { MomentCard } from "./MomentCard";
import { Icon } from "@/components/MenuIcon";
import { T } from "@/components/T";

// Đọc ?sap= & ?trang= theo từng request; dữ liệu đã được cache trong getMoments
export const instant = false;

const pageOf = (v: string | string[] | undefined) => {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 && n < 1000 ? n : 1;
};

export async function generateMetadata({ searchParams }: PageProps<"/moments">): Promise<Metadata> {
  // Mỗi trang phân trang là một địa chỉ riêng; cách sắp xếp thì gom về bản mặc định
  const page = pageOf((await searchParams).trang);
  return pageMeta(page > 1 ? `/moments?trang=${page}` : "/moments", {
    title: `Khoảnh khắc cưới: ảnh cưới đẹp từ các cặp đôi${page > 1 ? ` (trang ${page})` : ""}`,
    description: "Những bức ảnh cưới đẹp do chính các cặp đôi chia sẻ. Tìm ý tưởng chụp ảnh, trang phục và trang trí cho đám cưới của bạn.",
  });
}

export default async function MomentsPage({ searchParams }: PageProps<"/moments">) {
  const sp = await searchParams;
  const sort: MomentSort = sp.sap === "noi-bat" ? "noi-bat" : "moi";
  const page = pageOf(sp.trang);
  const [{ items, hasMore }, stats] = await Promise.all([getMoments(sort, page), getMomentStats()]);
  const link = (s: MomentSort, p = 1) => `/moments?${new URLSearchParams({ ...(s !== "moi" && { sap: s }), ...(p > 1 && { trang: String(p) }) })}`;

  return (
    <div className="br-theme relative isolate flex min-h-screen flex-col">
      <SiteHeader active="khoanh-khac" />

      <section className="app-hero mx-auto max-w-6xl px-5 pb-6 pt-12 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.35em] text-brand">
          <T vi={`Cộng đồng ${SITE_NAME}`} en={`${SITE_NAME} community`} />
        </p>
        <h1 className={`${playfair.className} mt-3 text-4xl font-bold sm:text-5xl`}>
          <T vi="Khoảnh khắc cưới" en="Wedding moments" />
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-stone-600">
          <T
            vi="Những bức ảnh cưới đẹp được chính các cặp đôi chia sẻ. Thả tim khoảnh khắc bạn thích và tìm cảm hứng cho ngày trọng đại của mình."
            en="Beautiful wedding photos shared by the couples themselves. Like the moments you love and find ideas for your big day."
          />
        </p>
        {stats.photos > 0 && (
          <p className="mt-4 text-sm text-stone-500">
            {stats.photos.toLocaleString("vi-VN")} <T vi="khoảnh khắc" en="moments" /> · {stats.couples.toLocaleString("vi-VN")}{" "}
            <T vi="cặp đôi" en="couples" />
          </p>
        )}
        <div className="mt-6 inline-flex rounded-full bg-white p-1 text-sm shadow-sm ring-1 ring-stone-200">
          {(
            [
              ["moi", <T key="m" vi="Mới nhất" en="Newest" />],
              ["noi-bat", <T key="n" vi="Nổi bật tuần" en="Trending" />],
            ] as const
          ).map(([s, label]) => (
            <Link
              key={s}
              href={link(s)}
              className={`rounded-full px-5 py-1.5 font-semibold transition ${sort === s ? "bg-brand text-white" : "text-stone-600 hover:text-stone-900"}`}
            >
              {label}
            </Link>
          ))}
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-3 pb-16 sm:px-5">
        {items.length > 0 ? (
          <div className="ui-reveal-grid columns-2 gap-3 sm:columns-3 lg:columns-4">
            {items.map((m) => {
              const t = getTemplate(m.wedding.templateId);
              return (
                <MomentCard
                  key={m.id}
                  id={m.id}
                  sm={photoUrl(m.storageKey, "sm")}
                  lg={photoUrl(m.storageKey, "lg")}
                  width={m.width}
                  height={m.height}
                  likes={m.likeCount}
                  couple={`${m.wedding.groomName} & ${m.wedding.brideName}`}
                  templateId={t.id}
                  templateName={t.name}
                />
              );
            })}
          </div>
        ) : (
          <div className="mx-auto max-w-md rounded-3xl bg-white p-10 text-center shadow-sm">
            <p className="text-4xl"><Icon name="camera" /></p>
            <p className="mt-3 font-semibold">{page > 1 ? <T vi="Hết ảnh rồi" en="No more photos" /> : <T vi="Chưa có khoảnh khắc nào" en="No moments yet" />}</p>
            <p className="mt-1 text-sm text-stone-600">
              <T
                vi={
                  <>
                    Tạo thiệp, tải ảnh cưới lên và bấm “<Icon name="domain" /> Chia sẻ” để khoảnh khắc của hai bạn xuất hiện ở đây.
                  </>
                }
                en={
                  <>
                    Create an invitation, upload your wedding photos and tap “<Icon name="domain" /> Share” to show your moments here.
                  </>
                }
              />
            </p>
            <Link href={CREATE_HREF} className="btn-primary mt-5">
              <T vi="Tạo thiệp miễn phí" en="Create a free invitation" />
            </Link>
          </div>
        )}

        {(page > 1 || hasMore) && (
          <div className="mt-10 flex justify-center gap-3">
            {page > 1 && (
              <Link href={link(sort, page - 1)} className="btn-secondary">
                ← <T vi="Trang trước" en="Previous page" />
              </Link>
            )}
            {hasMore && (
              <Link href={link(sort, page + 1)} className="btn-secondary">
                <T vi="Xem thêm" en="See more" /> →
              </Link>
            )}
          </div>
        )}

        <section className="mt-16 rounded-3xl bg-white p-8 text-center shadow-sm">
          <h2 className="text-xl font-bold">
            <T vi="Chia sẻ khoảnh khắc của hai bạn" en="Share your moments" />
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-stone-600">
            <T
              vi="Ảnh chỉ xuất hiện khi chính cặp đôi chọn chia sẻ và được kiểm duyệt. Bạn có thể gỡ ảnh bất cứ lúc nào trong trang quản lý thiệp."
              en="Photos appear only when the couple chooses to share them and they pass review. You can remove them any time from your invitation dashboard."
            />
          </p>
          <Link href={CREATE_HREF} className="btn-primary mt-5">
            <T vi="Bắt đầu ngay" en="Get started" />
          </Link>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
