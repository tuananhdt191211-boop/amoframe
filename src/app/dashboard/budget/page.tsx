import type { Metadata } from "next";
import { display } from "@/components/site/Brand";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { isSide, toBudgetItem } from "@/lib/budget";
import { BOOK_PARAM, GIFTS_BOOK, GIFT_SELECT, toGift } from "@/lib/gifts";
import { getTr } from "@/lib/site-lang-server";
import { BudgetBook } from "./BudgetBook";

export const metadata: Metadata = { title: "Thu chi & tiền mừng cưới · Wedding budget & gifts", robots: { index: false } };

/**
 * Sổ thu chi + sổ tiền mừng của tài khoản (không gắn với từng thiệp), hai tab trong một trang; `?so=tien-mung` mở thẳng sổ tiền mừng.
 * Tên gợi ý khi ghi phong bì lấy từ danh sách khách mời của các thiệp.
 */
export default async function BudgetPage({ searchParams }: PageProps<"/dashboard/budget">) {
  const [user, t, sp] = await Promise.all([requireUser(), getTr(), searchParams]);
  const [rows, me, gifts, guests] = await Promise.all([
    db.budgetItem.findMany({
      where: { userId: user.id },
      orderBy: [{ kind: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, kind: true, category: true, title: true, amount: true, planned: true, payments: true, dueOn: true, side: true, vendor: true, note: true, sortOrder: true },
    }),
    db.user.findUnique({ where: { id: user.id }, select: { budgetTotal: true, budgetFunds: true } }),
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
      <p className="ui-eyebrow">{t("Kế hoạch cưới", "Wedding planning")}</p>
      <h1 className={`${display.className} mt-3 text-3xl sm:text-4xl`}>{t("Thu chi & tiền mừng", "Budget & gifts")}</h1>
      <p className="mt-2 max-w-2xl text-sm text-stone-500">
        {t(
          "Mọi khoản chi, khoản thu và tiền mừng cưới ở một chỗ: đã cọc bao nhiêu, còn phải trả bao nhiêu, ai mừng tiền, vàng hay quà, sau cùng dư hay thiếu.",
          "Every cost, every income and every wedding gift in one place: deposits, what's still due, who gave money, gold or presents, and whether you end up over or under.",
        )}
      </p>
      <BudgetBook
        initialItems={rows.map(toBudgetItem)}
        initialTotal={me?.budgetTotal ?? null}
        initialFunds={me?.budgetFunds ?? null}
        giftBook={{ initial: gifts.map(toGift), suggestions }}
        initialBook={sp[BOOK_PARAM] === GIFTS_BOOK ? "gifts" : "budget"}
        lang={t.lang}
      />
    </div>
  );
}
