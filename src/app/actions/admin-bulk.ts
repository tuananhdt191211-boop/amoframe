"use server";

import { cancelOrder, moderatePhoto, resolveReports } from "@/app/actions/admin";
import { moderateAdminComment } from "@/app/actions/admin-comments";
import type { CommentKind } from "@/lib/admin-audit";
import { moderateBlogPost } from "@/app/actions/blog";
import { adminDismissFeedReports, adminSetFeedHidden } from "@/app/actions/community";
import { moderateVendor } from "@/app/actions/vendors";
import { requirePermission } from "@/lib/dal";
import type { AdminPermission } from "@/lib/permissions";

/*
 * Thao tác hàng loạt của khu quản trị (BulkForm): kiểm tra quyền một lần, rồi gọi lần lượt đúng action đơn lẻ
 * cho từng mục, nên quyền, nhật ký, bộ đếm và cache giống hệt khi bấm từng mục. Tối đa MAX mục một lần.
 */
const MAX = 200;

async function each(perm: AdminPermission, ids: string[], fn: (id: string) => Promise<unknown>) {
  await requirePermission(perm);
  const list = [...new Set((Array.isArray(ids) ? ids : []).map(String))].slice(0, MAX);
  for (const id of list) await fn(id);
}

export async function bulkModeratePhotos(approve: boolean, ids: string[]) {
  await each("media:moderate", ids, (id) => moderatePhoto(id, approve));
}

export async function bulkResolvePhotoReports(remove: boolean, ids: string[]) {
  await each("media:moderate", ids, (id) => resolveReports(id, remove));
}

export async function bulkModerateBlog(decision: "approve" | "reject", ids: string[], note = "") {
  await each("blog:moderate", ids, (id) => moderateBlogPost(id, decision, note));
}

export async function bulkFeedReports(hide: boolean, ids: string[]) {
  await each("community:moderate", ids, (id) => (hide ? adminSetFeedHidden(id, true) : adminDismissFeedReports(id)));
}

export async function bulkModerateVendors(action: "approve" | "reject", ids: string[], note = "") {
  await each("vendor:moderate", ids, (id) => moderateVendor(id, action, note));
}

export async function bulkCancelOrders(ids: string[]) {
  await each("order:confirm", ids, (id) => cancelOrder(id));
}

/** ids dạng "studio:<id>" | "blog:<id>" | "feed:<id>" (một danh sách trộn cả ba nguồn) */
export async function bulkModerateComments(action: "hide" | "show" | "delete", ids: string[]) {
  const list = [...new Set((Array.isArray(ids) ? ids : []).map(String))].slice(0, MAX);
  for (const key of list) {
    const [kind, id] = key.split(":");
    if ((kind === "studio" || kind === "blog" || kind === "feed") && id) await moderateAdminComment(kind as CommentKind, id, action);
  }
}
