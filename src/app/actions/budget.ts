"use server";

import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { tr } from "@/lib/site-lang-server";
import {
  BUDGET_STARTER,
  MAX_ITEMS,
  NOTE_MAX,
  TITLE_MAX,
  cleanAmount,
  isBudgetCategory,
  isDay,
  isIncomeCategory,
  isSide,
  readPayments,
  toBudgetItem,
  type BudgetItemData,
  type BudgetKind,
} from "@/lib/budget";

/**
 * Sổ thu chi đám cưới (/dashboard/budget). Server action là endpoint công khai: mỗi hàm tự kiểm tra đăng nhập
 * và chỉ đụng đến dòng của chính người đó (where có userId). Trả dữ liệu đã làm sạch để giao diện cập nhật ngay.
 */

const SELECT = { id: true, kind: true, category: true, title: true, amount: true, planned: true, payments: true, dueOn: true, side: true, vendor: true, note: true, sortOrder: true } as const;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export type BudgetInput = Omit<BudgetItemData, "id" | "sortOrder"> & { id?: string };
type Result = { item?: BudgetItemData; error?: string };

/** Thêm mới (không có id) hoặc sửa một dòng */
export async function saveBudgetItem(input: BudgetInput): Promise<Result> {
  const user = await requireUser();
  const kind: BudgetKind = input?.kind === "INCOME" ? "INCOME" : "EXPENSE";
  const category = kind === "INCOME" ? (isIncomeCategory(input.category) ? input.category : "other") : isBudgetCategory(input.category) ? input.category : "other";
  const title = text(input.title, TITLE_MAX);
  if (!title) return { error: await tr("Vui lòng nhập tên khoản.", "Please enter a name.") };
  const planned = input.planned === null || input.planned === undefined ? null : cleanAmount(input.planned) || null;
  const data = {
    kind,
    category,
    title,
    amount: cleanAmount(input.amount),
    planned: kind === "EXPENSE" ? planned : null,
    payments: kind === "EXPENSE" ? readPayments(input.payments) : [],
    dueOn: isDay(input.dueOn) ? input.dueOn : null,
    side: isSide(input.side) ? input.side : "both",
    vendor: text(input.vendor, TITLE_MAX) || null,
    note: text(input.note, NOTE_MAX) || null,
  };

  if (input.id) {
    const found = await db.budgetItem.findFirst({ where: { id: input.id, userId: user.id }, select: { id: true } });
    if (!found) return { error: await tr("Không tìm thấy khoản này.", "This entry no longer exists.") };
    const row = await db.budgetItem.update({ where: { id: found.id }, data, select: SELECT });
    return { item: toBudgetItem(row) };
  }

  const count = await db.budgetItem.count({ where: { userId: user.id } });
  if (count >= MAX_ITEMS) return { error: await tr(`Sổ đã đủ ${MAX_ITEMS} dòng.`, `The book is full (${MAX_ITEMS} entries).`) };
  const last = await db.budgetItem.findFirst({ where: { userId: user.id, kind }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
  const row = await db.budgetItem.create({ data: { ...data, userId: user.id, sortOrder: (last?.sortOrder ?? 0) + 1 }, select: SELECT });
  return { item: toBudgetItem(row) };
}

export async function deleteBudgetItem(id: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (typeof id !== "string") return { ok: false };
  const r = await db.budgetItem.deleteMany({ where: { id, userId: user.id } });
  return { ok: r.count > 0 };
}

/** Ngân sách dự kiến của cả đám cưới; 0 / trống = bỏ */
export async function setBudgetTotal(amount: number | null): Promise<{ total: number | null }> {
  const user = await requireUser();
  const total = amount ? cleanAmount(amount) || null : null;
  await db.user.update({ where: { id: user.id }, data: { budgetTotal: total } });
  return { total };
}

/** Số tiền hai bạn đang có sẵn (null = bỏ). Sổ trừ dần các khoản đã trả từ số này. */
export async function setBudgetFunds(amount: number | null): Promise<{ funds: number | null }> {
  const user = await requireUser();
  const funds = amount ? cleanAmount(amount) || null : null;
  await db.user.update({ where: { id: user.id }, data: { budgetFunds: funds } });
  return { funds };
}

/** Sổ còn trống: tạo sẵn các khoản chi thường gặp (chưa có giá) */
export async function seedBudget(lang: "vi" | "en"): Promise<{ items: BudgetItemData[] }> {
  const user = await requireUser();
  const count = await db.budgetItem.count({ where: { userId: user.id } });
  if (count > 0) return { items: [] };
  await db.budgetItem.createMany({
    data: BUDGET_STARTER.map((s, i) => ({ userId: user.id, kind: "EXPENSE", category: s.category, title: lang === "en" ? s.en : s.vi, sortOrder: i + 1 })),
  });
  const rows = await db.budgetItem.findMany({ where: { userId: user.id }, orderBy: { sortOrder: "asc" }, select: SELECT });
  return { items: rows.map(toBudgetItem) };
}
