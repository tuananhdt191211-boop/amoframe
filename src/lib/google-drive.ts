import "server-only";
import { getSettings } from "./settings";
import { siteUrl } from "./site";
import { STUDIO_LIMITS } from "./studio-tags";

/**
 * Nhập ảnh Studio từ Google Drive, hai cách:
 * 1. Dán link thư mục / file đã chia sẻ "Bất kỳ ai có đường liên kết": máy chủ đọc bằng GOOGLE_DRIVE_API_KEY.
 * 2. Nút "Chọn từ Google Drive" (Google Picker, quyền drive.file chỉ cho đúng các file thợ tick): trình duyệt lấy access token
 *    bằng GOOGLE_CLIENT_ID, gửi kèm từng file; máy chủ dùng token đó tải đúng file ấy rồi bỏ, không lưu token.
 * Ảnh được chép về kho của web (src/lib/studio-ingest.ts), không phụ thuộc Drive sau khi nhập.
 */

const API = "https://www.googleapis.com/drive/v3/files";
const FOLDER = "application/vnd.google-apps.folder";
/** Drive gửi về; sharp đọc được các loại này */
export const DRIVE_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
const SHORTCUT = "application/vnd.google-apps.shortcut";
const MAX_FOLDERS = 60;
export const MAX_DRIVE_FILES = 3000;

export async function driveConfig() {
  const s = await getSettings();
  const apiKey = s.GOOGLE_DRIVE_API_KEY;
  const appId = s.GOOGLE_PROJECT_NUMBER;
  return {
    /** Cách 1: dán link */
    link: !!apiKey,
    /** Cách 2: Google Picker (khóa này lộ ra trình duyệt là bình thường; hạn chế theo tên miền trong Google Cloud) */
    picker: apiKey && appId && s.GOOGLE_CLIENT_ID ? { apiKey, appId, clientId: s.GOOGLE_CLIENT_ID } : null,
    apiKey,
  };
}

export class DriveError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const ID = /^[A-Za-z0-9_-]{10,100}$/;
export const isDriveId = (s: string) => ID.test(s);

/** Link Drive → thư mục hoặc file (kèm resourcekey của link chia sẻ cũ) */
export function parseDriveLink(input: string): { kind: "folder" | "file"; id: string; resourceKey: string | null } | null {
  // Link chép từ Zalo hay kèm chữ phía trước ("Ảnh cưới: https://…"), link gõ tay hay thiếu https://
  const text = input.trim();
  const found = text.match(/(?:https?:\/\/)?(?:[\w-]+\.)?(?:drive|docs)\.google\.com\/[^\s"'<>]+/i)?.[0];
  const raw = found ? `https://${found.replace(/^https?:\/\//i, "")}` : text;
  if (isDriveId(raw)) return { kind: "folder", id: raw, resourceKey: null };
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !/(^|\.)(drive|docs)\.google\.com$/.test(u.hostname)) return null;
  const resourceKey = u.searchParams.get("resourcekey");
  const folder = u.pathname.match(/\/folders\/([A-Za-z0-9_-]+)/);
  if (folder && isDriveId(folder[1])) return { kind: "folder", id: folder[1], resourceKey };
  const file = u.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/);
  if (file && isDriveId(file[1])) return { kind: "file", id: file[1], resourceKey };
  const id = u.searchParams.get("id");
  if (id && isDriveId(id)) return { kind: /folder/.test(u.pathname) ? "folder" : "file", id, resourceKey };
  return null;
}

type DriveErrorBody = { error?: { message?: string; errors?: { reason?: string }[] } };

/** Lý do 403 của Google mang nghĩa "gọi quá nhanh", thử lại sau là được */
const RATE_LIMIT_RE = /rateLimitExceeded|userRateLimitExceeded|sharingRateLimitExceeded/i;
/** Đợi trước mỗi lần thử lại (ms) */
const RETRIES = [1500, 4000, 9000];

/** resourceKey: các cặp "id/khóa", cách nhau bằng dấu phẩy */
type Auth = { key: string; resourceKey?: string | null } | { token: string };

async function call(url: string, auth: Auth, init: { signal?: AbortSignal } = {}) {
  const u = new URL(url);
  u.searchParams.set("supportsAllDrives", "true");
  const headers: Record<string, string> = {};
  if ("token" in auth) headers.Authorization = `Bearer ${auth.token}`;
  else {
    u.searchParams.set("key", auth.key);
    // Khóa API có thể bị giới hạn theo tên miền web: gửi Referer của web
    headers.Referer = `${siteUrl()}/`;
    // Link chia sẻ kiểu cũ (có resourcekey): thiếu khóa này Google báo không tìm thấy
    if (auth.resourceKey) headers["X-Goog-Drive-Resource-Keys"] = auth.resourceKey;
  }
  // Nhập cả thư mục là hàng trăm lượt gọi liên tiếp: Google hay chặn tạm (403 rateLimitExceeded / 429 / 5xx).
  // Đợi rồi thử lại vài lần thay vì báo lỗi ngay (trước đây mọi 403 bị báo nhầm là "chưa chia sẻ").
  let res: Response;
  let body: DriveErrorBody | null = null;
  let reason = "";
  for (let attempt = 0; ; attempt++) {
    res = await fetch(u, { headers, cache: "no-store", signal: init.signal ?? AbortSignal.timeout(30_000) });
    if (res.ok) return res;
    body = (await res.json().catch(() => null)) as DriveErrorBody | null;
    reason = body?.error?.errors?.[0]?.reason ?? "";
    const transient = res.status === 429 || res.status >= 500 || (res.status === 403 && RATE_LIMIT_RE.test(reason));
    if (!transient || attempt >= RETRIES.length) break;
    await new Promise((r) => setTimeout(r, RETRIES[attempt] + Math.random() * 500));
  }
  if (res.status === 401) throw new DriveError("Phiên Google đã hết hạn, bấm chọn lại từ Google Drive", 401);
  if (/keyInvalid|API_KEY|ipRefererBlocked|accessNotConfigured|SERVICE_DISABLED/i.test(`${reason} ${body?.error?.message ?? ""}`)) {
    console.error("google drive:", res.status, body?.error?.message);
    throw new DriveError("Khóa Google Drive của web chưa đúng hoặc chưa bật Drive API, báo quản trị viên", 503);
  }
  if (res.status === 403 && RATE_LIMIT_RE.test(reason)) throw new DriveError("Google Drive đang giới hạn lượt tải, đợi một lát rồi thử lại", 429);
  if (res.status === 403 && /downloadQuotaExceeded/i.test(reason)) {
    throw new DriveError("File này đã bị Google giới hạn lượt tải trong ngày (tải quá nhiều lần). Thử lại sau vài giờ, hoặc dùng nút Chọn từ Google Drive", 429);
  }
  if (res.status === 403 && /cannotDownloadFile|cannotCopyFile/i.test(reason)) {
    throw new DriveError("Chủ file đã tắt quyền tải xuống trên Google Drive, nhờ họ bật lại rồi thử lại", 403);
  }
  if (res.status === 403 && reason && !/forbidden|insufficientFilePermissions|notFound/i.test(reason)) console.error("google drive 403:", reason, body?.error?.message);
  if (res.status === 404 || res.status === 403) {
    throw new DriveError(
      "token" in auth
        ? "Không mở được file này trên Google Drive"
        : "Không mở được: thư mục/file cần chia sẻ “Bất kỳ ai có đường liên kết” (Người xem), hoặc link chưa đúng",
      404,
    );
  }
  if (res.status === 429) throw new DriveError("Google Drive đang giới hạn lượt tải, đợi một lát rồi thử lại", 429);
  throw new DriveError(`Google Drive báo lỗi ${res.status}`, 502);
}

export type DriveImage = { id: string; name: string; size: number; mime: string; ok: boolean; resourceKey?: string };
type RawFile = { id: string; name: string; mimeType: string; size?: string; resourceKey?: string; shortcutDetails?: { targetId?: string; targetMimeType?: string; targetResourceKey?: string } };

const RESOURCE_KEY = /^[\w-]{1,100}$/;
/** Cặp "id/khóa" cho header của Google; khóa lạ thì bỏ */
export const resourcePair = (id: string, key: unknown) => (typeof key === "string" && RESOURCE_KEY.test(key) ? `${id}/${key}` : null);

/** Ảnh trong thư mục công khai, gồm cả thư mục con (tối đa MAX_FOLDERS thư mục, MAX_DRIVE_FILES ảnh) */
export async function listPublicImages(link: { kind: "folder" | "file"; id: string; resourceKey: string | null }, key: string) {
  const rootKey = resourcePair(link.id, link.resourceKey);
  if (link.kind === "file") {
    const f = await fileMeta(link.id, { key, resourceKey: rootKey });
    return { files: [f], truncated: false, folderName: null as string | null };
  }
  const root = (await (await call(`${API}/${link.id}?fields=id,name,mimeType`, { key, resourceKey: rootKey })).json()) as { name: string; mimeType: string };
  if (root.mimeType !== FOLDER) {
    const f = await fileMeta(link.id, { key, resourceKey: rootKey });
    return { files: [f], truncated: false, folderName: null };
  }
  const files: DriveImage[] = [];
  const queue = [{ id: link.id, key: rootKey }];
  const seen = new Set([link.id]);
  let folders = 0;
  let truncated = false;
  while (queue.length && folders < MAX_FOLDERS) {
    const { id: folderId, key: folderKey } = queue.shift()!;
    folders++;
    let pageToken = "";
    do {
      const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
      const url = `${API}?q=${q}&pageSize=1000&orderBy=name_natural&includeItemsFromAllDrives=true&fields=nextPageToken,files(id,name,mimeType,size,resourceKey,shortcutDetails)${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
      const data = (await (await call(url, { key, resourceKey: folderKey })).json()) as { nextPageToken?: string; files: RawFile[] };
      for (const raw of data.files) {
        // Lối tắt trong Drive: theo tới file / thư mục thật
        const s = raw.mimeType === SHORTCUT ? raw.shortcutDetails : undefined;
        const f: RawFile = s?.targetId && s.targetMimeType ? { id: s.targetId, name: raw.name, mimeType: s.targetMimeType, resourceKey: s.targetResourceKey } : raw;
        // Một file / thư mục có thể nằm ở nhiều chỗ (lối tắt): chỉ lấy một lần
        if (seen.has(f.id)) continue;
        seen.add(f.id);
        if (f.mimeType === FOLDER) queue.push({ id: f.id, key: resourcePair(f.id, f.resourceKey) });
        else if (f.mimeType.startsWith("image/")) files.push(toImage(f));
        if (files.length >= MAX_DRIVE_FILES) break;
      }
      pageToken = data.nextPageToken ?? "";
      if (files.length >= MAX_DRIVE_FILES) {
        truncated = true;
        break;
      }
    } while (pageToken);
    if (truncated) break;
  }
  if (queue.length) truncated = true;
  return { files, truncated, folderName: root.name };
}

const toImage = (f: RawFile): DriveImage => ({
  id: f.id,
  name: f.name,
  size: Number(f.size ?? 0),
  mime: f.mimeType,
  ok: DRIVE_IMAGE_TYPES.has(f.mimeType),
  ...(f.resourceKey && { resourceKey: f.resourceKey }),
});

async function fileMeta(id: string, auth: Auth) {
  const f = (await (await call(`${API}/${id}?fields=id,name,mimeType,size,trashed,resourceKey`, auth)).json()) as RawFile & { trashed?: boolean };
  if (f.trashed) throw new DriveError("File đã nằm trong thùng rác của Drive", 404);
  return toImage(f);
}

/** Tải một ảnh (tối đa STUDIO_LIMITS.MAX_FILE_BYTES), bằng khóa API (file công khai) hoặc token của người dùng (Picker) */
export async function downloadDriveImage(id: string, auth: Auth) {
  if (!isDriveId(id)) throw new DriveError("Mã file không hợp lệ");
  const meta = await fileMeta(id, auth);
  if (!meta.mime.startsWith("image/")) throw new DriveError("Không phải file ảnh");
  if (!meta.ok) throw new DriveError(/heic|heif/i.test(meta.mime) ? "Ảnh HEIC chưa hỗ trợ, xuất sang JPG rồi nhập lại" : "Chỉ hỗ trợ ảnh JPG, PNG, WebP, AVIF");
  if (meta.size > STUDIO_LIMITS.MAX_FILE_BYTES) throw new DriveError("Ảnh vượt quá giới hạn 100MB");
  const res = await call(`${API}/${id}?alt=media`, auth, { signal: AbortSignal.timeout(90_000) });
  const reader = res.body?.getReader();
  if (!reader) throw new DriveError("Không tải được ảnh từ Drive", 502);
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > STUDIO_LIMITS.MAX_FILE_BYTES) {
      await reader.cancel();
      throw new DriveError("Ảnh vượt quá giới hạn 100MB");
    }
    chunks.push(value);
  }
  return { buffer: Buffer.concat(chunks), name: meta.name, mime: meta.mime, size: total };
}
