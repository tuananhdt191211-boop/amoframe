import Link from "next/link";
import type { Plan } from "@/generated/prisma/enums";
import { PLANS, type PlanPrices, formatVnd, upgradePrice, upgradesFrom } from "@/lib/plans";
import { timeOf } from "@/lib/booking";
import { planLabel } from "@/lib/plan-features";
import { daysLeft, onlineUntil } from "@/lib/wedding-access";
import type { SiteLang } from "@/lib/site-lang";

const dateIn = (d: Date, lang: SiteLang) =>
  d.toLocaleDateString(lang === "en" ? "en-GB" : "vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "numeric", month: lang === "en" ? "short" : "2-digit", year: "numeric" });

/**
 * Thời hạn hiển thị của thiệp (src/lib/wedding-access.ts): dùng thử còn mấy ngày / đã khóa,
 * gói có hạn sau ngày cưới thì báo ngày hết hạn. Gói vĩnh viễn không hiện gì.
 */
export function AccessNotice({
  wedding,
  prices,
  lang,
}: {
  wedding: { id: string; plan: Plan; createdAt: Date; eventDate: Date };
  prices: PlanPrices;
  lang: SiteLang;
}) {
  const until = onlineUntil(wedding);
  if (!until) return null;
  const left = daysLeft(wedding) ?? 0;
  const en = lang === "en";
  const t = (vi: string, e: string) => (en ? e : vi);
  const next = upgradesFrom(wedding.plan)[0];
  const trial = PLANS[wedding.plan].trialDays != null;
  const locked = left === 0;

  let title: string;
  let body: string;
  if (trial && locked) {
    title = t(`Thiệp đang tạm khóa: đã hết ${PLANS[wedding.plan].trialDays} ngày dùng thử`, "Your invitation is paused: the free trial has ended");
    body = t(
      "Khách mở link sẽ thấy trang báo tạm khóa. Nâng cấp là thiệp mở lại ngay, mọi nội dung vẫn được giữ nguyên.",
      "Guests who open the link see a 'paused' page. Upgrade and it reopens at once, with everything kept.",
    );
  } else if (trial) {
    title = t(`Dùng thử miễn phí: còn ${left} ngày`, `Free trial: ${left} day${left === 1 ? "" : "s"} left`);
    body = t(
      `Khách xem được thiệp đến ${timeOf(until)} ngày ${dateIn(until, lang)}. Sau đó link tạm khóa cho tới khi bạn nâng cấp.`,
      `Guests can view your invitation until ${timeOf(until)} on ${dateIn(until, lang)} (Vietnam time). After that the link is paused until you upgrade.`,
    );
  } else if (locked) {
    title = t("Thiệp đã hết thời gian hiển thị", "Your invitation is no longer online");
    body = t(
      `Gói ${planLabel(wedding.plan, lang)} giữ thiệp đến ${dateIn(until, lang)}. Nâng cấp để lưu giữ thiệp và album vĩnh viễn.`,
      `The ${planLabel(wedding.plan, lang)} plan kept it online until ${dateIn(until, lang)}. Upgrade to keep it forever.`,
    );
  } else {
    title = t(`Thiệp hiển thị đến ${dateIn(until, lang)}`, `Online until ${dateIn(until, lang)}`);
    body = t(
      `Gói ${planLabel(wedding.plan, lang)} giữ thiệp 1 năm sau ngày cưới. Gói cao hơn lưu giữ thiệp và album vĩnh viễn.`,
      `The ${planLabel(wedding.plan, lang)} plan keeps it online for a year after the wedding. A higher plan keeps it forever.`,
    );
  }

  const urgent = locked || (trial && left <= 2);
  return (
    <section
      className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-5 py-4 ${
        urgent ? "border-rose-300 bg-rose-50" : "border-stone-200 bg-white"
      }`}
    >
      <div className="min-w-0">
        <p className={`font-semibold ${urgent ? "text-rose-700" : "text-stone-900"}`}>{title}</p>
        <p className="mt-0.5 text-sm text-stone-600">{body}</p>
      </div>
      {next && (
        <Link
          href={`/dashboard/${wedding.id}/upgrade`}
          className="shrink-0 rounded-full bg-rose-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-rose-700"
        >
          {t("Nâng cấp", "Upgrade")} {planLabel(next, lang)} · {formatVnd(upgradePrice(prices, wedding.plan, next))}
        </Link>
      )}
    </section>
  );
}
