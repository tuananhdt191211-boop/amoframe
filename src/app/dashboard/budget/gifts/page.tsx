import type { Metadata } from "next";
import Link from "next/link";
import { display } from "@/components/site/Brand";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { isSide } from "@/lib/budget";
import { GIFT_SELECT, toGift } from "@/lib/gifts";
import { getTr } from "@/lib/site-lang-server";
import { GiftBook } from "./GiftBook";

export const metadata: Metadata = { title: "Sổ tiền mừng cưới · Wedding gift book", robots: { index: false } };

/** Sổ tiền mừng của tài khoản: ghi nhanh từng phong bì, thống kê, đánh dấu đã đi lại. Gợi ý tên lấy từ danh sách khách mời của các thiệp. */
export default async function GiftBookPage() {
  const [user, t] = await Promise.all([requireUser(), getTr()]);
  const [rows, guests] = await Promise.all([
    db.giftEntry.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, select: GIFT_SELECT }),
    db.guest.findMany({ where: { wedding: { ownerId: user.id } }, select: { name: true, side: true, group: true }, orderBy: { createdAt: "asc" }, take: 3000 }),
  ]);
  const seen = new Set<string>();
  const suggestions = guests
    .filter((g) => {
      const k = g.name.trim().toLowerCase();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map((g) => ({ name: g.name.trim(), side: isSide(g.side) ? g.side : ("both" as const), group: g.group?.trim() || null }));

  return (
    <div>
      <Link href="/dashboard/budget" className="text-xs font-semibold text-stone-500 hover:text-stone-900">
        ‹ {t("Thu chi đám cưới", "Wedding budget")}
      </Link>
      <h1 className={`${display.className} mt-3 text-3xl sm:text-4xl`}>{t("Sổ tiền mừng cưới", "Wedding gift book")}</h1>
      <p className="mt-2 max-w-2xl text-sm text-stone-500">
        {t(
          "Ghi ai mừng bao nhiêu khi mở phong bì: xem thống kê theo nhà trai, nhà gái, quan hệ, và nhớ để sau này đi lại. Tổng tiền mừng tự cộng vào khoản thu của sổ thu chi.",
          "Note who gave what as you open the envelopes: stats by side and relationship, and a reminder to return the favour later. The total is added to your budget's income.",
        )}
      </p>
      <GiftBook initial={rows.map(toGift)} suggestions={suggestions} lang={t.lang} />
    </div>
  );
}
