import "server-only";
import { createHash, createHmac } from "node:crypto";
import { access, constants, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { AVATAR_KEY_RE } from "./avatar";
import { BLOG_KEY_RE } from "./blog";
import { FEED_KEY_RE } from "./community";
import { CLAIM_KEY_RE, VENDOR_KEY_RE } from "./vendors";
import { GAME_SPRITE_KEY_RE } from "./game-sprites-shared";

/**
 * Kho lưu file (ảnh cưới, nhạc nền, ảnh Creator Studio). Hai nơi lưu, cùng một API:
 *  - S3-compatible (Cloudflare R2, AWS S3, Backblaze B2…) khi có biến S3_BUCKET. BẮT BUỘC trên Vercel/serverless:
 *    ổ đĩa ở đó chỉ đọc và bị xóa mỗi lần deploy.
 *  - Ổ đĩa server tại STORAGE_DIR (mặc định ./storage) khi không cấu hình S3: chạy local, máy chủ Oracle.
 * Bucket để riêng tư: file chỉ phát qua /media và /api/studio/** (có kiểm tra quyền), không bao giờ qua link bucket.
 *
 * Khóa (key) thiệp cưới: "{weddingId}/{tên-file}.(webp|mp3|m4a)"
 * Khóa (key) Studio:     "studio/{profileId}/{albumId?}/{tên-file}.(webp|jpg|jpeg|png|avif)"
 * Khóa (key) Blog:       "blog/{userId}/{tên}-(lg|sm).webp" (công khai, phát qua /media)
 * File Studio không bao giờ phát qua /media (luôn 403), chỉ qua /api/studio/** có kiểm tra quyền.
 */
const ROOT = path.resolve(/* turbopackIgnore: true */ process.env.STORAGE_DIR ?? "storage");
const QR_KEY_RE = /^qr\/[A-Za-z0-9_-]+\/[a-z0-9]+\.(png|webp|jpg)$/;
const WEDDING_KEY_RE = /^[a-z0-9]+\/[a-z0-9-]+\.(webp|mp3|m4a|ogg|wav)$/;
const USER_MUSIC_KEY_RE = /^u[A-Za-z0-9_-]+\/music-[a-z0-9]+\.(mp3|m4a|ogg|wav)$/;
const STUDIO_KEY_RE = /^studio\/[a-z0-9]+(?:\/[a-z0-9]+)?\/[a-z0-9-]+\.(webp|jpg|jpeg|png|avif)$/;

export function isValidKey(key: string) {
  return WEDDING_KEY_RE.test(key) || QR_KEY_RE.test(key) || USER_MUSIC_KEY_RE.test(key) || STUDIO_KEY_RE.test(key) || BLOG_KEY_RE.test(key) || FEED_KEY_RE.test(key) || VENDOR_KEY_RE.test(key) || CLAIM_KEY_RE.test(key) || AVATAR_KEY_RE.test(key) || GAME_SPRITE_KEY_RE.test(key);
}

function checkKey(key: string) {
  if (!isValidKey(key)) throw new Error(`Khóa file không hợp lệ: ${key}`);
  return key;
}

const CONTENT_TYPES: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  avif: "image/avif",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  wav: "audio/wav",
};

/* ───────────── S3-compatible ───────────── */

const BUCKET = process.env.S3_BUCKET?.trim().replace(/^["']|["']$/g, "");
/** Tiền tố trong bucket (tùy chọn), để dùng chung bucket với việc khác */
const PREFIX = (process.env.S3_PREFIX ?? "").replace(/^\/+|\/+$/g, "");

let client: S3Client | null = null;
function s3() {
  client ??= new S3Client({
    region: process.env.S3_REGION || "auto",
    // R2: https://<account-id>.r2.cloudflarestorage.com ; AWS S3: bỏ trống
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    credentials:
      process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
        ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY }
        : undefined,
  });
  return client;
}

const objectKey = (key: string) => (PREFIX ? `${PREFIX}/${key}` : key);

/** Lỗi từ kho S3 đổi thành thông báo có mã lỗi (InvalidAccessKeyId, NoSuchBucket…) để biết sai cấu hình chỗ nào */
export class StorageError extends Error {}
function storageError(e: unknown): never {
  const err = e as { name?: string; Code?: string; code?: string; $metadata?: { httpStatusCode?: number } };
  const code = err.Code ?? err.name ?? err.code ?? "Unknown";
  const status = err.$metadata?.httpStatusCode;
  console.error("storage S3:", e);
  throw new StorageError(`Kho file S3 lỗi: ${code}${status ? ` (HTTP ${status})` : ""}`);
}

/** Đang chạy serverless mà chưa cấu hình S3: báo lỗi rõ ràng thay vì lỗi EROFS khó hiểu */
function assertWritableDisk() {
  if (!BUCKET && process.env.VERCEL) {
    throw new StorageError("Chưa cấu hình kho file: trên Vercel phải đặt S3_BUCKET, S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY");
  }
}

/* ───────────── API chung ───────────── */

export async function putFile(key: string, data: Buffer) {
  checkKey(key);
  if (BUCKET) {
    const ext = key.split(".").pop() ?? "";
    await s3()
      .send(new PutObjectCommand({ Bucket: BUCKET, Key: objectKey(key), Body: data, ContentType: CONTENT_TYPES[ext] ?? "application/octet-stream" }))
      .catch(storageError);
    return;
  }
  assertWritableDisk();
  const file = path.join(/* turbopackIgnore: true */ ROOT, key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
}

export async function getFile(key: string): Promise<Buffer | null> {
  if (!isValidKey(key)) return null;
  if (BUCKET) {
    try {
      const res = await s3().send(new GetObjectCommand({ Bucket: BUCKET, Key: objectKey(key) }));
      if (!res.Body) return null;
      return Buffer.from(await res.Body.transformToByteArray());
    } catch (e) {
      if (e instanceof NoSuchKey || (e as { name?: string }).name === "NoSuchKey") return null;
      storageError(e);
    }
  }
  try {
    return await readFile(path.join(/* turbopackIgnore: true */ ROOT, key));
  } catch {
    return null;
  }
}

export async function deleteFile(key: string) {
  checkKey(key);
  if (BUCKET) {
    await s3().send(new DeleteObjectCommand({ Bucket: BUCKET, Key: objectKey(key) }));
    return;
  }
  await rm(path.join(/* turbopackIgnore: true */ ROOT, key), { force: true });
}

/** Xóa mọi file có tiền tố `dir/` (một thư mục trên ổ đĩa) */
async function deletePrefix(dir: string) {
  if (BUCKET) {
    let token: string | undefined;
    do {
      const list = await s3().send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: objectKey(`${dir}/`), ContinuationToken: token }));
      const keys = (list.Contents ?? []).flatMap((o) => (o.Key ? [{ Key: o.Key }] : []));
      if (keys.length) await s3().send(new DeleteObjectsCommand({ Bucket: BUCKET, Delete: { Objects: keys, Quiet: true } }));
      token = list.IsTruncated ? list.NextContinuationToken : undefined;
    } while (token);
    return;
  }
  await rm(path.join(/* turbopackIgnore: true */ ROOT, dir), { recursive: true, force: true });
}

/** Xóa toàn bộ file của một đám cưới (khi xóa thiệp) */
export async function deleteFolder(weddingId: string) {
  if (!/^[a-z0-9]+$/.test(weddingId)) throw new Error("weddingId không hợp lệ");
  await deletePrefix(weddingId);
}

/** Xóa toàn bộ file của một album Studio (hoặc toàn bộ Studio nếu bỏ trống albumId) */
export async function deleteStudioFolder(profileId: string, albumId?: string) {
  if (!/^[a-z0-9]+$/.test(profileId)) throw new Error("profileId không hợp lệ");
  if (albumId && !/^[a-z0-9]+$/.test(albumId)) throw new Error("albumId không hợp lệ");
  await deletePrefix(albumId ? `studio/${profileId}/${albumId}` : `studio/${profileId}`);
}


function encodeRfc3986(str: string) {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}

function encodeS3Path(key: string) {
  return key.split("/").map(encodeRfc3986).join("/");
}

/** Tạo Presigned PUT URL để trình duyệt upload file >4.5MB thẳng lên R2/S3 (trả null nếu đang lưu ổ đĩa local) */
export function createPresignedUploadUrl(key: string, expiresInSec = 900) {
  checkKey(key);
  if (!BUCKET) return null;

  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim().replace(/^["']|["']$/g, "");
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim().replace(/^["']|["']$/g, "");
  if (!accessKeyId || !secretAccessKey) {
    throw new StorageError("Thiếu S3_ACCESS_KEY_ID hoặc S3_SECRET_ACCESS_KEY để ký link tải lên");
  }

  const region = (process.env.S3_REGION || "auto").trim().replace(/^["']|["']$/g, "");
  const rawEndpoint = (process.env.S3_ENDPOINT || "").trim().replace(/^["']|["']$/g, "");
  const objKey = objectKey(key);
  const ext = key.split(".").pop() ?? "";
  const contentType = CONTENT_TYPES[ext] ?? "application/octet-stream";

  let origin: string;
  let host: string;
  let canonicalUri: string;

  if (rawEndpoint) {
    const u = new URL(rawEndpoint);
    const basePath = u.pathname.replace(/\/+$/, "");
    if (process.env.S3_FORCE_PATH_STYLE === "false") {
      host = `${BUCKET}.${u.host}`;
      origin = `${u.protocol}//${host}`;
      canonicalUri = `${basePath}/${encodeS3Path(objKey)}`;
    } else {
      host = u.host;
      origin = u.origin;
      canonicalUri = `${basePath}/${encodeRfc3986(BUCKET)}/${encodeS3Path(objKey)}`;
    }
  } else {
    host = `${BUCKET}.s3.${region}.amazonaws.com`;
    origin = `https://${host}`;
    canonicalUri = `/${encodeS3Path(objKey)}`;
  }

  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;

  const queryParams: [string, string][] = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${accessKeyId}/${credentialScope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(expiresInSec)],
    ["X-Amz-SignedHeaders", "host"],
  ];
  queryParams.sort((a, b) => a[0].localeCompare(b[0]));
  const canonicalQuery = queryParams.map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`).join("&");

  const canonicalRequest = [
    "PUT",
    canonicalUri,
    canonicalQuery,
    `host:${host.toLowerCase()}\n`,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const hashReq = createHash("sha256").update(canonicalRequest).digest("hex");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, hashReq].join("\n");

  const kDate = createHmac("sha256", `AWS4${secretAccessKey}`).update(dateStamp).digest();
  const kRegion = createHmac("sha256", kDate).update(region).digest();
  const kService = createHmac("sha256", kRegion).update("s3").digest();
  const kSigning = createHmac("sha256", kService).update("aws4_request").digest();
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  return {
    uploadUrl: `${origin}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`,
    contentType,
  };
}

/**
 * Trạng thái kho file cho trang /admin/he-thong: nơi lưu đang dùng và một lượt thử thật
 * (liệt kê 1 object trên S3, hoặc quyền ghi thư mục trên ổ đĩa). Không bao giờ ném lỗi.
 */
export async function storageStatus(): Promise<{ mode: "s3" | "disk"; where: string; ok: boolean; message: string; ms: number }> {
  const t = Date.now();
  if (BUCKET) {
    let host = "AWS S3";
    try {
      if (process.env.S3_ENDPOINT) host = new URL(process.env.S3_ENDPOINT.trim().replace(/^["']|["']$/g, "")).host;
    } catch {
      host = "endpoint sai định dạng";
    }
    const where = `${host} / ${BUCKET}${PREFIX ? `/${PREFIX}` : ""}`;
    try {
      await s3().send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: PREFIX ? `${PREFIX}/` : undefined, MaxKeys: 1 }), { abortSignal: AbortSignal.timeout(8000) });
      return { mode: "s3", where, ok: true, message: "Kết nối và quyền đọc bucket ổn", ms: Date.now() - t };
    } catch (e) {
      const err = e as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
      const status = err.$metadata?.httpStatusCode;
      return { mode: "s3", where, ok: false, message: `${err.Code ?? err.name ?? "Lỗi"}${status ? ` (HTTP ${status})` : ""}`, ms: Date.now() - t };
    }
  }
  if (process.env.VERCEL) return { mode: "disk", where: ROOT, ok: false, message: "Đang chạy trên Vercel mà chưa đặt S3_BUCKET: không tải file lên được", ms: 0 };
  try {
    await mkdir(ROOT, { recursive: true });
    await access(ROOT, constants.W_OK);
    return { mode: "disk", where: ROOT, ok: true, message: "Thư mục ghi được", ms: Date.now() - t };
  } catch (e) {
    return { mode: "disk", where: ROOT, ok: false, message: (e as { code?: string }).code ?? "Không ghi được thư mục", ms: Date.now() - t };
  }
}

/** Kiểm tra file đã thực sự được đẩy lên kho lưu trữ chưa */
export async function objectExists(key: string): Promise<boolean> {
  if (!isValidKey(key)) return false;
  if (BUCKET) {
    try {
      await s3().send(new HeadObjectCommand({ Bucket: BUCKET, Key: objectKey(key) }));
      return true;
    } catch {
      return false;
    }
  }
  const buf = await getFile(key);
  return buf !== null;
}
