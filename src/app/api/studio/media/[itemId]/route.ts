import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/dal";
import { getFile } from "@/lib/storage";
import { ACCESS_ALBUM_SELECT, albumAccess } from "@/lib/studio-access";
import { canDownloadOriginal } from "@/lib/studio-payments";
import { recordDownload } from "@/lib/studio-stats";

const ORIGINAL_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
};

/**
 * Phát ảnh Studio (thumb | preview | before | original) sau khi kiểm tra quyền xem album (albumAccess).
 * Bản gốc: chủ album, album cho tải miễn phí, hoặc trình duyệt đã trả tiền mở khóa.
 * Album PRIVATE / PASSCODE và mọi bản gốc trả Cache-Control: private, no-store.
 */
export async function GET(request: Request, context: RouteContext<"/api/studio/media/[itemId]">) {
  const { itemId } = await context.params;
  const search = new URL(request.url).searchParams;
  const variant = search.get("variant") ?? "thumb";

  const item = await db.studioMedia.findUnique({
    where: { id: itemId },
    select: {
      id: true,
      thumbKey: true,
      previewKey: true,
      originalKey: true,
      beforeKey: true,
      fileName: true,
      hiddenAt: true,
      album: { select: { ...ACCESS_ALBUM_SELECT, allowDownload: true } },
    },
  });
  if (!item) return new Response("Not Found", { status: 404 });

  // Ảnh công khai đang hiện thì ai xem cũng được: khỏi đọc tài khoản cho từng ảnh (lưới album gọi hàng trăm lần).
  // Bản gốc và lượt "Lưu cả album" (dl=1) vẫn cần biết người xem.
  const open = item.album.visibility === "PUBLIC" && item.album.profile.isPublic && !item.hiddenAt && variant !== "original" && search.get("dl") !== "1";
  const user = open ? null : await getCurrentUser();
  const { canView, canManage } = await albumAccess(item.album, user);
  // Ảnh chủ album đã ẩn (ảnh lỗi): chỉ chủ và admin (studio:edit_any) còn xem được
  if (!canView || (item.hiddenAt && !canManage)) {
    return new Response(item.album.visibility === "PASSCODE" ? "Forbidden" : "Not Found", {
      status: item.album.visibility === "PASSCODE" ? 403 : 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  let storageKey = item.thumbKey;
  let contentType = "image/webp";
  let downloadHeader: string | null = null;

  if (variant === "preview") {
    storageKey = item.previewKey;
  } else if (variant === "before") {
    // Bản trước khi chỉnh (so sánh trước / sau): cùng quyền xem với bản xem
    if (!item.beforeKey) return new Response("Not Found", { status: 404 });
    storageKey = item.beforeKey;
  } else if (variant === "original") {
    if (!item.originalKey) return new Response("Không có bản gốc", { status: 404 });
    if (!(await canDownloadOriginal(item.album))) {
      return new Response("Không được phép tải bản gốc", { status: 403, headers: { "Cache-Control": "private, no-store" } });
    }
    storageKey = item.originalKey;
    const ext = storageKey.split(".").pop()?.toLowerCase() ?? "jpg";
    contentType = ORIGINAL_TYPES[ext] ?? "application/octet-stream";
    const base = (item.fileName ?? `studio-${item.id}`).replace(/\.[^.]+$/, "").replace(/[^\w.-]+/g, "_").slice(0, 80) || `studio-${item.id}`;
    downloadHeader = `attachment; filename="${base}.${ext}"`;
  }

  const fileBuffer = await getFile(storageKey);
  if (!fileBuffer) return new Response("Not Found", { status: 404 });
  // Thống kê album: khách tải bản gốc, hoặc "Lưu cả album" tải bản xem (dl=1). Không tính chủ album và admin.
  if (!canManage && (variant === "original" || search.get("dl") === "1")) await recordDownload(item.album.id, item.id);

  const headers = new Headers({
    "Content-Type": contentType,
    "Content-Length": String(fileBuffer.length),
    "X-Content-Type-Options": "nosniff",
  });
  const isPublic = item.album.visibility === "PUBLIC" && item.album.profile.isPublic;
  headers.set("Cache-Control", isPublic && variant !== "original" ? "public, max-age=3600, stale-while-revalidate=86400" : "private, no-store");
  if (downloadHeader) headers.set("Content-Disposition", downloadHeader);

  return new Response(new Uint8Array(fileBuffer), { status: 200, headers });
}
