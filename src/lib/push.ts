import "server-only";
import webpush from "web-push";
import { db } from "./db";
import { getSettings } from "./settings";
import { routePush, studioAppUrl } from "./push-route";
import type { PushType } from "./push-types";

/*
 * Thông báo đẩy (Web Push, chuẩn VAPID): chạy được cả khi app đã đóng, trên Android (Chrome) và iPhone
 * (iOS 16.4+, chỉ khi đã "Thêm vào MH chính"). Không cần dịch vụ ngoài: trình duyệt tự cấp địa chỉ nhận (endpoint).
 * Cặp khóa VAPID tự tạo lần đầu và lưu trong bảng Setting; đổi khóa là mọi thiết bị phải bật lại thông báo.
 */

const PUBLIC = "VAPID_PUBLIC_KEY";
const PRIVATE = "VAPID_PRIVATE_KEY";

let cached: { publicKey: string; privateKey: string } | null = null;

export async function vapidKeys() {
  if (cached) return cached;
  const envPub = process.env[PUBLIC]?.trim();
  const envPriv = process.env[PRIVATE]?.trim();
  if (envPub && envPriv) return (cached = { publicKey: envPub, privateKey: envPriv });

  const read = async () => {
    const rows = await db.setting.findMany({ where: { key: { in: [PUBLIC, PRIVATE] } } });
    const pub = rows.find((r) => r.key === PUBLIC)?.value;
    const priv = rows.find((r) => r.key === PRIVATE)?.value;
    return pub && priv ? { publicKey: pub, privateKey: priv } : null;
  };
  let keys = await read();
  if (!keys) {
    const fresh = webpush.generateVAPIDKeys();
    // skipDuplicates: hai request cùng tạo thì bản ghi đầu thắng, cả hai đọc lại cùng một cặp
    await db.setting.createMany({
      data: [
        { key: PUBLIC, value: fresh.publicKey },
        { key: PRIVATE, value: fresh.privateKey },
      ],
      skipDuplicates: true,
    });
    keys = await read();
  }
  if (!keys) throw new Error("Không tạo được khóa VAPID");
  return (cached = keys);
}

async function subject() {
  const email = (await getSettings()).SUPPORT_EMAIL;
  if (email.includes("@")) return `mailto:${email}`;
  const site = process.env.SITE_URL ?? "";
  return site.startsWith("https://") ? site : "mailto:admin@example.com";
}

export type PushMessage = {
  title: string;
  body?: string;
  /** Trang mở khi bấm thông báo (đường dẫn trong site) */
  url?: string;
  /** Cùng tag thì thông báo mới thay thông báo cũ trên máy (gộp lượt thích…) */
  tag?: string;
  /** Ảnh lớn (Android), đường dẫn trong site */
  image?: string;
};

type Opts = {
  /** Mỗi (người nhận, khóa) chỉ gửi một lần (PushLog) */
  once?: string;
};

/** Ghi PushLog; false nếu khóa đã có (đã gửi rồi) */
async function claim(userId: string, key: string) {
  const r = await db.pushLog.createMany({ data: [{ userId, key }], skipDuplicates: true });
  return r.count === 1;
}

/**
 * Gửi cho mọi thiết bị của từng người nhận, bỏ qua người đã tắt loại này, bị khóa hoặc chưa bật thông báo.
 * Gọi trong `after(() => …)` để không làm chậm thao tác của người dùng. Không bao giờ ném lỗi.
 */
export async function notify(userIds: string[], type: PushType, msg: PushMessage, opts: Opts = {}) {
  try {
    const ids = [...new Set(userIds)];
    if (!ids.length) return;
    const found = await db.pushSubscription.findMany({
      where: { userId: { in: ids }, user: { blockedAt: null, NOT: { pushOff: { has: type } } } },
      select: { id: true, userId: true, endpoint: true, p256dh: true, auth: true, app: true, device: true },
    });
    const subs = routePush(found, type, msg.url);
    if (!subs.length) return;

    const allowed = new Set<string>();
    for (const uid of new Set(subs.map((s) => s.userId))) {
      if (!opts.once || (await claim(uid, opts.once))) allowed.add(uid);
    }
    const targets = subs.filter((s) => allowed.has(s.userId));
    if (!targets.length) return;

    const keys = await vapidKeys();
    const vapidDetails = { subject: await subject(), publicKey: keys.publicKey, privateKey: keys.privateKey };
    const payload = JSON.stringify({ ...msg, type });
    const studioPayload = JSON.stringify({ ...msg, type, url: studioAppUrl(msg.url) });
    const gone: string[] = [];
    const sent: string[] = [];
    await Promise.all(
      targets.map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, s.app === "studio" ? studioPayload : payload, {
            vapidDetails,
            TTL: type === "booking" ? 12 * 3600 : 24 * 3600,
            urgency: type === "booking" ? "high" : "normal",
            topic: msg.tag ? msg.tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || undefined : undefined,
            timeout: 8000,
          });
          sent.push(s.id);
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          // 404/410: thiết bị đã gỡ app hoặc thu hồi quyền → bỏ địa chỉ này
          if (code === 404 || code === 410) gone.push(s.id);
          else console.warn("[push] gửi lỗi", code ?? (e as Error).message);
        }
      }),
    );
    if (gone.length) await db.pushSubscription.deleteMany({ where: { id: { in: gone } } });
    if (sent.length) await db.pushSubscription.updateMany({ where: { id: { in: sent } }, data: { lastSentAt: new Date() } });
  } catch (e) {
    console.warn("[push] lỗi", (e as Error).message);
  }
}

/** Khóa theo khung giờ: `bucket(1)` đổi mỗi giờ, dùng để gộp lượt thích */
export const bucket = (hours: number) => Math.floor(Date.now() / (hours * 3600_000));

/** Tên người dùng để hiện trong thông báo (tên Studio công khai nếu có) */
export async function displayNameOf(userId: string) {
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { name: true, creatorProfile: { select: { displayName: true, isPublic: true } } },
  });
  return (u?.creatorProfile?.isPublic ? u.creatorProfile.displayName : u?.name) || "Một thành viên";
}

/** Đoán tên thiết bị từ user agent ("iPhone · Safari") */
export function deviceName(ua: string) {
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Mac OS/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "Máy khác";
  const br = /EdgA?\//.test(ua) ? "Edge" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Safari/.test(ua) ? "Safari" : "Trình duyệt";
  return `${os} · ${br}`;
}
