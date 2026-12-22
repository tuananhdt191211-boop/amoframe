"use server";

import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { tr } from "@/lib/site-lang-server";
import {
  MAX_TASKS,
  NOTE_MAX,
  PLAN_SUGGESTIONS,
  SUGGESTION_BY_KEY,
  TITLE_MAX,
  isDay,
  isPlanPhase,
  isPlanWho,
  suggestedDue,
  toPlanTask,
  todayVN,
  type PlanPhase,
  type PlanTaskData,
  type PlanWho,
} from "@/lib/wedding-plan";

/**
 * Kế hoạch cưới (/dashboard/plan). Server action là endpoint công khai: mỗi hàm tự kiểm tra đăng nhập và chỉ đụng
 * đến việc của chính người đó (where có userId). Trả dữ liệu đã làm sạch để giao diện cập nhật ngay.
 */

const SELECT = { id: true, phase: true, title: true, done: true, dueOn: true, customDue: true, who: true, note: true, key: true, sortOrder: true } as const;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function nextOrder(userId: string) {
  const last = await db.planTask.findFirst({ where: { userId }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
  return (last?.sortOrder ?? 0) + 1;
}

async function listOf(userId: string) {
  const rows = await db.planTask.findMany({ where: { userId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: SELECT });
  return rows.map(toPlanTask);
}

export type PlanTaskInput = { id?: string; phase: PlanPhase; title: string; dueOn: string | null; who: PlanWho; note: string | null };
type Result = { task?: PlanTaskData; error?: string };

/** Thêm mới (không có id) hoặc sửa một việc */
export async function savePlanTask(input: PlanTaskInput): Promise<Result> {
  const user = await requireUser();
  const title = text(input?.title, TITLE_MAX);
  if (!title) return { error: await tr("Vui lòng nhập tên việc.", "Please enter a task.") };
  const data = {
    phase: isPlanPhase(input.phase) ? input.phase : "m2",
    title,
    dueOn: isDay(input.dueOn) ? input.dueOn : null,
    who: isPlanWho(input.who) ? input.who : "both",
    note: text(input.note, NOTE_MAX) || null,
  };

  if (input.id) {
    const found = await db.planTask.findFirst({ where: { id: input.id, userId: user.id }, select: { id: true, dueOn: true, customDue: true } });
    if (!found) return { error: await tr("Không tìm thấy việc này.", "This task no longer exists.") };
    // Tự đổi hạn thì từ nay hạn này không dời theo ngày cưới nữa
    const customDue = found.customDue || data.dueOn !== found.dueOn;
    const row = await db.planTask.update({ where: { id: found.id }, data: { ...data, customDue }, select: SELECT });
    return { task: toPlanTask(row) };
  }

  const count = await db.planTask.count({ where: { userId: user.id } });
  if (count >= MAX_TASKS) return { error: await tr(`Kế hoạch đã đủ ${MAX_TASKS} việc.`, `The plan is full (${MAX_TASKS} tasks).`) };
  const row = await db.planTask.create({ data: { ...data, customDue: !!data.dueOn, userId: user.id, sortOrder: await nextOrder(user.id) }, select: SELECT });
  return { task: toPlanTask(row) };
}

export async function togglePlanTask(id: string, done: boolean): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (typeof id !== "string") return { ok: false };
  const r = await db.planTask.updateMany({ where: { id, userId: user.id }, data: { done: !!done, doneAt: done ? new Date() : null } });
  return { ok: r.count > 0 };
}

export async function deletePlanTask(id: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (typeof id !== "string") return { ok: false };
  const r = await db.planTask.deleteMany({ where: { id, userId: user.id } });
  return { ok: r.count > 0 };
}

/** Khôi phục việc vừa xóa (nút Hoàn tác) */
export async function restorePlanTask(t: PlanTaskData): Promise<Result> {
  const user = await requireUser();
  const title = text(t?.title, TITLE_MAX);
  if (!title) return {};
  const count = await db.planTask.count({ where: { userId: user.id } });
  if (count >= MAX_TASKS) return {};
  const row = await db.planTask.create({
    data: {
      userId: user.id,
      phase: isPlanPhase(t.phase) ? t.phase : "m2",
      title,
      done: !!t.done,
      doneAt: t.done ? new Date() : null,
      dueOn: isDay(t.dueOn) ? t.dueOn : null,
      customDue: !!t.customDue,
      who: isPlanWho(t.who) ? t.who : "both",
      note: text(t.note, NOTE_MAX) || null,
      key: typeof t.key === "string" && SUGGESTION_BY_KEY.has(t.key) ? t.key : null,
      sortOrder: Number.isInteger(t.sortOrder) ? t.sortOrder : await nextOrder(user.id),
    },
    select: SELECT,
  });
  return { task: toPlanTask(row) };
}

/**
 * Thêm các việc gợi ý (theo khóa) với hạn tính từ ngày cưới. Bỏ qua việc đã có (cùng khóa).
 * `keys` rỗng = thêm cả bộ gợi ý (lập kế hoạch lần đầu).
 */
export async function addSuggestions(keys: string[], weddingOn: string | null, lang: "vi" | "en"): Promise<{ tasks: PlanTaskData[]; error?: string }> {
  const user = await requireUser();
  const want = Array.isArray(keys) && keys.length ? PLAN_SUGGESTIONS.filter((x) => keys.includes(x.key)) : PLAN_SUGGESTIONS;
  const have = new Set((await db.planTask.findMany({ where: { userId: user.id, key: { not: null } }, select: { key: true } })).map((r) => r.key));
  const count = await db.planTask.count({ where: { userId: user.id } });
  const add = want.filter((x) => !have.has(x.key)).slice(0, Math.max(0, MAX_TASKS - count));
  if (add.length) {
    const today = todayVN();
    const on = isDay(weddingOn) ? weddingOn : null;
    let order = await nextOrder(user.id);
    await db.planTask.createMany({
      data: add.map((x) => ({
        userId: user.id,
        key: x.key,
        phase: x.phase,
        title: lang === "en" ? x.title.en : x.title.vi,
        who: x.who,
        dueOn: suggestedDue(on, x.offset, today),
        sortOrder: order++,
      })),
    });
  }
  return { tasks: await listOf(user.id) };
}

/**
 * Đặt ngày cưới cho kế hoạch (null = dùng ngày của thiệp). Hạn của các việc gợi ý chưa xong và chưa tự đặt hạn
 * được tính lại theo ngày mới.
 */
export async function setPlanDate(day: string | null, effective: string | null): Promise<{ tasks: PlanTaskData[]; planDate: string | null }> {
  const user = await requireUser();
  const planDate = isDay(day) ? day : null;
  await db.user.update({ where: { id: user.id }, data: { planDate } });
  const on = planDate ?? (isDay(effective) ? effective : null);
  if (on) {
    const today = todayVN();
    const rows = await db.planTask.findMany({ where: { userId: user.id, done: false, customDue: false, key: { not: null } }, select: { id: true, key: true } });
    await db.$transaction(
      rows.flatMap((r) => {
        const sug = r.key ? SUGGESTION_BY_KEY.get(r.key) : undefined;
        return sug ? [db.planTask.update({ where: { id: r.id }, data: { dueOn: suggestedDue(on, sug.offset, today) } })] : [];
      }),
    );
  }
  return { tasks: await listOf(user.id), planDate };
}
