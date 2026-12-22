import type { Metadata } from "next";
import { display } from "@/components/site/Brand";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { isBudgetCategory, isSide, toBudgetItem } from "@/lib/budget";
import { budgetCategoryOf } from "@/lib/wedding-plan";
import { BOOK_PARAM, GIFTS_BOOK, GIFT_SELECT, toGift } from "@/lib/gifts";
import { getTr } from "@/lib/site-lang-server";
import { BudgetBook } from "./BudgetBook";

export const metadata: Metadata = { title: "Thu chi & tiền mừng cưới · Wedding budget & gifts", robots: { index: false } };

/**
 * Sổ thu chi + sổ tiền mừng của tài khoản (không gắn với từng thiệp), hai tab trong một trang; `?so=tien-mung` mở thẳng sổ tiền mừng.
 * Tên gợi ý khi ghi phong bì lấy từ danh sách khách mời của các thiệp.
 * Nối với Kế hoạch cưới: mỗi hạng mục chi hiện việc kế hoạch tương ứng (TASK_BUDGET); `?them=<hạng mục>&ten=…`
 * (hoặc `?them=chi`) mở sẵn ô thêm khoản chi.
 */
export default async function BudgetPage({ searchParams }: PageProps<"/dashboard/budget">) {
  const [user, t, sp] = await Promise.all([requireUser(), getTr(), searchParams]);
  const [rows, me, gifts, guests, tasks] = await Promise.all([
    db.budgetItem.findMany({
      where: { userId: user.id },
      orderBy: [{ kind: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, kind: true, category: true, title: true, amount: true, planned: true, payments: true, dueOn: true, side: true, vendor: true, note: true, sortOrder: true },
    }),
    db.user.findUnique({ where: { id: user.id }, select: { budgetTotal: true, budgetFunds: true } }),
    db.giftEntry.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, select: GIFT_SELECT }),
    db.guest.findMany({ where: { wedding: { ownerId: user.id } }, select: { name: true, side: true, group: true }, orderBy: { createdAt: "asc" }, take: 3000 }),
    db.planTask.findMany({ where: { userId: user.id }, orderBy: { sortOrder: "asc" }, select: { key: true, title: true, done: true, dueOn: true } }),
  ]);
  const planTasks: Record<string, { title: string; done: boolean; dueOn: string | null }[]> = {};
  for (const x of tasks) {
    const cat = budgetCategoryOf(x.key);
    if (cat) (planTasks[cat] ??= []).push({ title: x.title, done: x.done, dueOn: x.dueOn });
  }
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const them = one(sp.them);
  const initialNew = them ? { category: isBudgetCategory(them) ? them : "venue", title: (one(sp.ten) ?? "").slice(0, 120) } : null;
  const items = rows.map(toBudgetItem);
  const done = tasks.filter((x) => x.done).length;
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
        initialItems={items}
        initialTotal={me?.budgetTotal ?? null}
        initialFunds={me?.budgetFunds ?? null}
        giftBook={{ initial: gifts.map(toGift), suggestions }}
        initialBook={sp[BOOK_PARAM] === GIFTS_BOOK ? "gifts" : "budget"}
        initialNew={initialNew}
        planSub={tasks.length ? t(`${done}/${tasks.length} việc xong`, `${done}/${tasks.length} done`) : t("Danh sách gợi ý", "Ready-made list")}
        planTasks={planTasks}
        lang={t.lang}
      />
    </div>
  );
}
