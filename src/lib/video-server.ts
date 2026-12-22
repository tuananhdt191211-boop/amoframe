import "server-only";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { db } from "./db";
import { msgIn } from "./site-messages";
import { getSiteLang } from "./site-lang-server";
import { STUDIO_LIMITS, storageLimitOf } from "./studio-tags";
import { VIDEO_CHUNK_BYTES, uploadVideoExt } from "./studio-video";
import { appendDiskChunk, createPresignedDownloadUrl, createPresignedUploadUrl, diskFileRange, storageMode } from "./storage";

/**
 * Phần dùng chung của video tải lên (Studio: src/lib/studio-video-upload.ts, Cộng đồng: src/lib/feed-video.ts):
 * kiểm tra file, giữ chỗ dung lượng Studio, link đẩy file, nhận từng khúc (kho ổ đĩa), ảnh bìa, phát có tua.
 * Quyền (ai được tải / xem video nào) do từng nơi tự kiểm tra trước khi gọi vào đây.
 */

export class VideoUploadError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const TOO_BIG = "Video quá lớn (tối đa 1GB). Hãy xuất bản nhẹ hơn, VD 1080p H.264.";

/** Đuôi + kích thước hợp lệ của file sắp tải lên */
export function checkVideoFile(fileName: unknown, type: unknown, size: unknown) {
  const ext = uploadVideoExt(String(fileName ?? ""), String(type ?? ""));
  if (!ext) throw new VideoUploadError("Chỉ nhận video MP4, MOV hoặc WebM");
  const n = Math.trunc(Number(size));
  if (!Number.isFinite(n) || n <= 0) throw new VideoUploadError("File video không hợp lệ");
  if (n > STUDIO_LIMITS.MAX_VIDEO_BYTES) throw new VideoUploadError(TOO_BIG);
  return { ext, size: n };
}

export const tooBigError = () => new VideoUploadError(TOO_BIG);

/** Số dương trong khoảng cho phép (thời lượng, kích thước khung hình do trình duyệt đọc), không thì null */
export const metaNum = (v: unknown, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 && n <= max ? n : null;
};

/** Giữ chỗ dung lượng Studio: chỉ cộng khi còn đủ (một câu lệnh, an toàn khi tải song song) */
export async function reserveStudioBytes(profileId: string, size: number) {
  const p = await db.creatorProfile.findUnique({ where: { id: profileId }, select: { storageLimitGb: true, studioPlan: true, studioPlanUntil: true } });
  if (!p) throw new VideoUploadError("Không tìm thấy Studio");
  const room = storageLimitOf(p) - BigInt(size);
  const r = await db.creatorProfile.updateMany({ where: { id: profileId, storageBytes: { lte: room } }, data: { storageBytes: { increment: BigInt(size) } } });
  if (r.count !== 1) throw new VideoUploadError("Studio đã gần hết dung lượng. Xóa bớt ảnh / video cũ, hoặc mở gói dung lượng lớn hơn trong Studio.");
}

/** Cộng / trừ dung lượng Studio, không xuống dưới 0 */
export async function addStudioBytes(profileId: string, delta: number) {
  if (!delta) return;
  if (delta > 0) {
    await db.creatorProfile.updateMany({ where: { id: profileId }, data: { storageBytes: { increment: BigInt(delta) } } });
    return;
  }
  await db.$transaction(async (tx) => {
    const p = await tx.creatorProfile.findUnique({ where: { id: profileId }, select: { storageBytes: true } });
    if (!p) return;
    const next = p.storageBytes + BigInt(delta);
    await tx.creatorProfile.update({ where: { id: profileId }, data: { storageBytes: next > BigInt(0) ? next : BigInt(0) } });
  });
}

/** Cách trình duyệt đẩy file: link PUT ký sẵn (R2/S3) hoặc từng khúc qua `chunkUrl` (ổ đĩa) */
export function uploadTarget(id: string, storageKey: string, chunkUrl: string) {
  if (storageMode() === "s3") {
    // Link PUT sống 2 giờ (chỉ cần còn hạn lúc bắt đầu gửi; 1GB qua mạng chậm vẫn kịp)
    const signed = createPresignedUploadUrl(storageKey, 2 * 3600)!;
    return { id, mode: "presigned" as const, uploadUrl: signed.uploadUrl, contentType: signed.contentType };
  }
  return { id, mode: "chunks" as const, chunkUrl, chunkSize: VIDEO_CHUNK_BYTES };
}

/** Lỗi của route handler video: câu đã dịch theo ngôn ngữ giao diện */
export async function videoErrorResponse(e: unknown, where: string) {
  const status = e instanceof VideoUploadError ? e.status : 500;
  if (!(e instanceof VideoUploadError)) console.error(`${where}:`, e);
  return NextResponse.json({ error: msgIn(await getSiteLang(), e instanceof VideoUploadError ? e.message : "Chưa tải được video, thử lại sau") }, { status });
}

/**
 * Kho ổ đĩa: ghi một khúc (≤ VIDEO_CHUNK_BYTES, dưới giới hạn body 10MB của proxy). PUT ?offset=N.
 * Trả { size } = số byte đã có; offset lệch thì không ghi, chỉ báo size để gửi tiếp đúng chỗ.
 */
export async function receiveVideoChunk(request: Request, v: { storageKey: string; sizeBytes: number; ready: boolean }) {
  if (storageMode() !== "disk" || v.ready) throw new VideoUploadError("Yêu cầu không hợp lệ");
  const offset = Number(new URL(request.url).searchParams.get("offset"));
  if (!Number.isSafeInteger(offset) || offset < 0) throw new VideoUploadError("Yêu cầu không hợp lệ");
  const data = new Uint8Array(await request.arrayBuffer());
  if (!data.length || data.length > VIDEO_CHUNK_BYTES) throw new VideoUploadError("Yêu cầu không hợp lệ");
  // Không cho vượt dung lượng đã giữ chỗ (khai báo lúc bắt đầu) hay 1GB
  if (offset + data.length > Math.min(v.sizeBytes, STUDIO_LIMITS.MAX_VIDEO_BYTES)) throw new VideoUploadError("File video không hợp lệ");
  const size = await appendDiskChunk(v.storageKey, offset, data);
  return NextResponse.json({ size }, { headers: { "Cache-Control": "no-store" } });
}

const MAX_POSTER_BYTES = 4 * 1024 * 1024;

/** Ảnh bìa (khung hình trình duyệt chụp): nén lại WebP ≤ 1280px */
export async function readPoster(request: Request) {
  const input = Buffer.from(await request.arrayBuffer());
  if (!input.length || input.length > MAX_POSTER_BYTES) throw new VideoUploadError("Yêu cầu không hợp lệ");
  try {
    return await sharp(input, { failOn: "error" }).resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
  } catch {
    throw new VideoUploadError("Yêu cầu không hợp lệ");
  }
}

/** mov (H.264 từ máy ảnh / iPhone) báo là mp4 để Chrome chịu phát */
const PLAY_TYPES: Record<string, string> = { mp4: "video/mp4", mov: "video/mp4", webm: "video/webm" };

/**
 * Phát một video đã qua kiểm tra quyền. R2/S3: chuyển hướng sang link GET ký sẵn 4 giờ, trình phát tua (Range)
 * thẳng với R2, máy chủ không gánh băng thông. Ổ đĩa: tự trả từng đoạn theo header Range.
 */
export async function serveVideo(request: Request, storageKey: string, publicCache: boolean) {
  const ext = storageKey.split(".").pop() ?? "mp4";
  const type = PLAY_TYPES[ext] ?? "video/mp4";

  if (storageMode() === "s3") {
    const url = createPresignedDownloadUrl(storageKey, 4 * 3600, type);
    if (!url) return new Response("Not Found", { status: 404 });
    // Trình duyệt nhớ chuyển hướng 30 phút (link ký còn hạn 4 giờ); không qua cache dùng chung
    return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "private, max-age=1800", "Referrer-Policy": "no-referrer" } });
  }

  const m = request.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  let range: { start: number; end: number } | null = null;
  if (m && (m[1] || m[2])) {
    // "bytes=-500" = 500 byte cuối; tính sau khi biết kích thước
    range = m[1] ? { start: Number(m[1]), end: m[2] ? Number(m[2]) : Number.MAX_SAFE_INTEGER } : { start: -Number(m[2]), end: Number.MAX_SAFE_INTEGER };
  }
  let file = await diskFileRange(storageKey, range && range.start >= 0 ? range : null);
  if (file && range && range.start < 0) file = await diskFileRange(storageKey, { start: Math.max(0, file.size + range.start), end: file.size - 1 });
  if (!file) return new Response("Not Found", { status: 404 });
  if (!file.stream) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${file.size}` } });
  const headers = new Headers({
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    "Content-Length": String(file.end - file.start + 1),
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": publicCache ? "public, max-age=3600" : "private, no-store",
  });
  if (range) headers.set("Content-Range", `bytes ${file.start}-${file.end}/${file.size}`);
  return new Response(file.stream, { status: range ? 206 : 200, headers });
}
