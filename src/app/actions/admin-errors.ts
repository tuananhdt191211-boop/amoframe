"use server";

import { refresh } from "next/cache";
import { logAdminAction, requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";

/**
 * Đánh dấu lỗi đã xử lý ở /admin/errors: xóa dòng gom lỗi. Nếu lỗi còn xảy ra, lần sau nó hiện lại với bộ đếm từ 1,
 * nên dễ thấy bản sửa có hiệu quả hay chưa. `all` xóa mọi dòng đang hiển thị (lọc theo nguồn nếu có).
 */
export async function resolveError(formData: FormData) {
  const actor = await requirePermission("settings:manage");
  const id = String(formData.get("id") ?? "");
  const source = String(formData.get("source") ?? "");
  if (id === "all") {
    const where = source === "server" || source === "client" ? { source } : {};
    const r = await db.errorLog.deleteMany({ where });
    await logAdminAction({ actorId: actor.id, action: "ERROR_RESOLVE", targetType: "ERROR", targetId: "all", note: `${r.count} lỗi${source ? ` (${source})` : ""}` });
  } else if (id) {
    const row = await db.errorLog.findUnique({ where: { id }, select: { message: true } });
    if (!row) return;
    await db.errorLog.delete({ where: { id } });
    await logAdminAction({ actorId: actor.id, action: "ERROR_RESOLVE", targetType: "ERROR", targetId: id, note: row.message.slice(0, 200) });
  }
  refresh();
}
