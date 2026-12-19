import Link from "next/link";
import { getMyWeddings } from "@/lib/dal";
import { formatWeddingDate } from "@/lib/dates";
import { planLabel } from "@/lib/plan-features";
import { getTr } from "@/lib/site-lang-server";
import { getTemplate } from "@/templates";
import { Icon } from "@/components/MenuIcon";

export const metadata = { title: "Thiệp của tôi · My invitations" };

export default async function DashboardPage() {
  const [weddings, t] = await Promise.all([getMyWeddings(), getTr()]);

  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("Thiệp của tôi", "My invitations")}</h1>
        <Link href="/dashboard/new" className="btn-primary">
          + {t("Tạo thiệp mới", "New invitation")}
        </Link>
      </div>

      {weddings.length === 0 ? (
        <div className="card mt-8 text-center">
          <p className="text-4xl"><Icon name="invite" /></p>
          <p className="mt-3 text-stone-600">{t("Bạn chưa có thiệp nào. Tạo thiệp đầu tiên chỉ mất vài phút.", "No invitations yet. Your first one takes only a few minutes.")}</p>
        </div>
      ) : (
        <ul className="ui-reveal-grid mt-8 grid gap-4 sm:grid-cols-2">
          {weddings.map((w) => (
            <li key={w.id}>
              <Link href={`/dashboard/${w.id}`} className="card block transition hover:shadow-md">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-semibold">
                    {w.groomName} &amp; {w.brideName}
                  </h2>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                      w.plan === "FREE" ? "bg-stone-100 text-stone-600" : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {planLabel(w.plan, t.lang)}
                  </span>
                </div>
                <p className="mt-1 text-sm capitalize text-stone-600">{formatWeddingDate(w.eventDate, t.lang)}</p>
                <p className="mt-3 text-xs text-stone-500">
                  {t("Mẫu", "Template")} {getTemplate(w.templateId).name} · {w._count.rsvps} {t("phản hồi", "RSVPs")} · {w._count.photos} {t("ảnh", "photos")}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
