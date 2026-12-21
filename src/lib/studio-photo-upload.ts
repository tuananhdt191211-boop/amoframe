import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { NextResponse } from "next/server";
import { msgIn } from "./site-messages";
import { getSiteLang } from "./site-lang-server";
import { appendDiskChunk, createPresignedUploadUrl, storageMode } from "./storage";
import { STUDIO_LIMITS } from "./studio-tags";
import { VIDEO_CHUNK_BYTES } from "./studio-video";
import { IngestError, STUDIO_IMAGE_TYPES, checkStudioRoom, type IngestAlbum } from "./studio-ingest";

/**
 * Ảnh Studio lớn (> STUDIO_DIRECT_UPLOAD_BYTES, tối đa STUDIO_LIMITS.MAX_FILE_BYTES): không gửi qua thân request
 * (Vercel nhận tối đa ~4,5MB, proxy VM 10MB) mà đẩy thẳng vào một file tạm `up-*` trong thư mục album:
 *   1. start: kiểm tra chủ album, loại ảnh, cỡ, dung lượng; trả vé (JWT ký bằng SESSION_SECRET, sống 2 giờ, ghi khóa file tạm,
 *      cỡ khai báo, album, người tải) + cách đẩy: link PUT ký sẵn (R2/S3) hoặc từng khúc 8MB (ổ đĩa).
 *   2. chunk (chỉ ổ đĩa): ghi từng khúc vào file tạm, không vượt cỡ đã khai báo.
 *   3. finish: đọc file tạm, đưa vào ingestStudioPhoto (như ảnh nhỏ), luôn xóa file tạm. DELETE để bỏ giữa chừng.
 * File tạm chưa được tính vào dung lượng; chỉ ảnh đã xử lý xong mới cộng vào storageBytes.
 */

const TTL = "2h";
const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("Thiếu biến môi trường SESSION_SECRET");
  return new TextEncoder().encode(`studio-photo:${s}`);
};

export type PhotoTicket = { key: string; size: number; mime: string; name: string; albumId: string; userId: string };

export async function startPhotoUpload(album: IngestAlbum, userId: string, input: { name?: unknown; type?: unknown; size?: unknown }) {
  const mime = String(input.type ?? "");
  const ext = STUDIO_IMAGE_TYPES[mime];
  if (!ext) throw new IngestError("Chỉ hỗ trợ ảnh JPG, PNG, WebP, AVIF");
  const size = Math.trunc(Number(input.size));
  if (!Number.isFinite(size) || size <= 0) throw new IngestError("Không đọc được ảnh (file hỏng hoặc không phải ảnh)");
  checkStudioRoom(album, size);
  const name = String(input.name ?? "").slice(0, 200);
  const key = `studio/${album.profileId}/${album.id}/up-${crypto.randomUUID().replace(/-/g, "")}.${ext}`;
  const ticket = await new SignJWT({ key, size, mime, name, albumId: album.id, userId } satisfies PhotoTicket)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(TTL)
    .sign(secret());
  if (storageMode() === "s3") {
    const signed = createPresignedUploadUrl(key, 2 * 3600)!;
    return { ticket, mode: "presigned" as const, uploadUrl: signed.uploadUrl, contentType: signed.contentType };
  }
  return { ticket, mode: "chunks" as const, chunkUrl: `/api/studio/albums/${album.id}/media/chunk`, chunkSize: VIDEO_CHUNK_BYTES };
}

/** Vé hợp lệ, đúng album và đúng người đang đăng nhập; không thì ném lỗi */
export async function readTicket(token: unknown, albumId: string, userId: string): Promise<PhotoTicket> {
  try {
    const { payload } = await jwtVerify(String(token ?? ""), secret(), { algorithms: ["HS256"] });
    const t = payload as unknown as PhotoTicket;
    if (t.albumId !== albumId || t.userId !== userId || typeof t.key !== "string" || !t.key.startsWith(`studio/`) || !t.key.includes(`/${albumId}/up-`)) throw new Error("mismatch");
    return t;
  } catch {
    throw new IngestError("Phiên tải ảnh đã hết hạn, chọn lại ảnh", 400);
  }
}

/** Kho ổ đĩa: ghi một khúc ?offset=N; trả { size } = số byte đã có (offset lệch thì chỉ báo lại để gửi đúng chỗ) */
export async function receivePhotoChunk(request: Request, t: PhotoTicket) {
  if (storageMode() !== "disk") throw new IngestError("Yêu cầu không hợp lệ");
  const offset = Number(new URL(request.url).searchParams.get("offset"));
  if (!Number.isSafeInteger(offset) || offset < 0) throw new IngestError("Yêu cầu không hợp lệ");
  const data = new Uint8Array(await request.arrayBuffer());
  if (!data.length || data.length > VIDEO_CHUNK_BYTES) throw new IngestError("Yêu cầu không hợp lệ");
  if (offset + data.length > Math.min(t.size, STUDIO_LIMITS.MAX_FILE_BYTES)) throw new IngestError("Yêu cầu không hợp lệ");
  const size = await appendDiskChunk(t.key, offset, data);
  return NextResponse.json({ size }, { headers: { "Cache-Control": "no-store" } });
}

/** Lỗi của các route tải ảnh: câu đã dịch theo ngôn ngữ giao diện */
export async function photoErrorResponse(e: unknown, where: string) {
  const lang = await getSiteLang();
  if (e instanceof IngestError) return NextResponse.json({ error: msgIn(lang, e.message) }, { status: e.status });
  console.error(`${where}:`, e);
  return NextResponse.json({ error: msgIn(lang, "Tải lên thất bại") }, { status: 500 });
}
