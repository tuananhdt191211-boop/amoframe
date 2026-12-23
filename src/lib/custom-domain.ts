import { both } from "./site-messages";
import "server-only";
import { resolve4, resolveCname, resolveTxt } from "node:dns/promises";
import { isIP } from "node:net";
import { db } from "./db";
import { getSettings } from "./settings";
import { siteUrl } from "./site";
import { LEGACY_TOP } from "./legacy-routes";

/**
 * Tên miền riêng cho Studio (vd album.maystudio.vn).
 * - Admin bật ở /admin/settings: CUSTOM_DOMAIN_TARGET (máy chủ để khách trỏ CNAME, phải "DNS only", không qua proxy
 *   Cloudflare) và CUSTOM_DOMAIN_IP (IPv4 cho tên miền gốc, bản ghi A; trống = lấy IP của TARGET).
 * - Chủ studio thêm CNAME (hoặc A) + TXT `_amoframe.{host}` = token, bấm Kiểm tra: tra DNS thật rồi đặt verifiedAt.
 * - src/proxy.ts đổi đường dẫn theo tên miền; Caddy hỏi /api/ten-mien/caddy trước khi xin chứng chỉ HTTPS.
 */


export const TXT_PREFIX = "_amoframe";

/** Đường dẫn cấp 1 của web chính: trên tên miền riêng chúng chuyển về web chính, không coi là tên album */
export const SITE_PATHS = new Set([
  "admin", "api", "apps", "cards", "letter", "blog", "about", "home", "privacy", "community", "signup", "login", "forgot-password", "reset-password", "vendors", "contract",
  "explore", "moments", "templates", "media", "restaurant", "farm", "pond", "offline", "dashboard", "studio", "studio-app", "invite", "preview", "en",
  // Đường dẫn tiếng Việt cũ vẫn còn (chuyển hướng sang bản mới)
  ...LEGACY_TOP,
]);

/** Link album trên tên miền riêng: "/{slug}", trừ khi slug trùng một đường dẫn của web */
export const customAlbumUrl = (host: string, username: string, slug: string) =>
  SITE_PATHS.has(slug) ? `https://${host}/studio/${username}/${slug}` : `https://${host}/${slug}`;

export async function domainConfig() {
  const s = await getSettings();
  const target = s.CUSTOM_DOMAIN_TARGET.toLowerCase();
  const ip = s.CUSTOM_DOMAIN_IP;
  if (!isHostname(target)) return null;
  return { target, ip: isIP(ip) === 4 ? ip : null };
}

export const isHostname = (h: string) => h.length <= 253 && /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/.test(h) && /[a-z]/.test(h.split(".").pop()!);

/** Tên miền chính của web (không nhận làm tên miền riêng) */
export function mainHost() {
  try {
    return new URL(siteUrl()).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "localhost";
  }
}

/** "https://Album.MayStudio.vn/abc" → "album.maystudio.vn"; null nếu không hợp lệ hoặc là tên miền của web */
export function normalizeHost(input: string) {
  let raw = input.trim().toLowerCase();
  if (!raw) return null;
  if (!/^[a-z]+:\/\//.test(raw)) raw = `http://${raw}`;
  let host: string;
  try {
    host = new URL(raw).hostname.replace(/\.$/, "");
  } catch {
    return null;
  }
  if (!isHostname(host) || isIP(host)) return null;
  const main = mainHost();
  if (host === main || host.endsWith(`.${main}`) || /(^|\.)(vercel\.app|localhost)$/.test(host)) return null;
  return host;
}

/** Tên miền gốc (2 phần, hoặc 3 phần kiểu .com.vn) thì không đặt được CNAME, phải dùng bản ghi A */
export function isApex(host: string) {
  const parts = host.split(".");
  const secondLevel = /^(com|net|org|edu|gov|info|biz|name|pro|ac|co|id|health|int)$/;
  return parts.length === 2 || (parts.length === 3 && parts[2].length === 2 && secondLevel.test(parts[1]));
}

const short = (e: unknown) => (e && typeof e === "object" && "code" in e ? String((e as { code: string }).code) : "lỗi");

/** Tra DNS: TXT chứa token và tên miền trỏ đúng về máy chủ (CNAME hoặc A) */
export async function checkDns(host: string, token: string, cfg: { target: string; ip: string | null }) {
  const txt = await resolveTxt(`${TXT_PREFIX}.${host}`).catch((e) => short(e));
  const txtOk = Array.isArray(txt) && txt.some((parts) => parts.join("").trim() === token);
  const cname = await resolveCname(host).catch(() => [] as string[]);
  const cnameOk = cname.some((c) => c.toLowerCase().replace(/\.$/, "") === cfg.target);
  let aOk = false;
  if (!cnameOk) {
    const targetIps = cfg.ip ? [cfg.ip] : await resolve4(cfg.target).catch(() => [] as string[]);
    const hostIps = await resolve4(host).catch(() => [] as string[]);
    aOk = hostIps.some((ip) => targetIps.includes(ip));
  }
  const problems: string[] = [];
  const problemsEn: string[] = [];
  if (!txtOk) {
    problems.push(`chưa thấy bản ghi TXT ${TXT_PREFIX}.${host} đúng mã xác minh`);
    problemsEn.push(`no TXT record ${TXT_PREFIX}.${host} with the right verification code yet`);
  }
  if (!cnameOk && !aOk) {
    problems.push(isApex(host) ? `bản ghi A của ${host} chưa trỏ về ${cfg.ip ?? cfg.target}` : `bản ghi CNAME của ${host} chưa trỏ về ${cfg.target}`);
    problemsEn.push(isApex(host) ? `the A record of ${host} does not point to ${cfg.ip ?? cfg.target} yet` : `the CNAME record of ${host} does not point to ${cfg.target} yet`);
  }
  return {
    ok: problems.length === 0,
    error: problems.length
      ? both(`DNS ${problems.join("; ")}. DNS mới có thể mất 5–30 phút để cập nhật.`, `DNS: ${problemsEn.join("; ")}. New DNS records can take 5–30 minutes to update.`)
      : null,
  };
}

/* ── Tra tên miền → username cho proxy (cache trong bộ nhớ 60 giây) ── */
type Hit = { username: string | null; at: number };
const g = globalThis as unknown as { __domainCache?: Map<string, Hit> };
const cacheMap = (g.__domainCache ??= new Map());

export async function usernameForHost(host: string) {
  const hit = cacheMap.get(host);
  if (hit && Date.now() - hit.at < 60_000) return hit.username;
  const row = await db.studioDomain.findUnique({
    where: { host },
    select: { verifiedAt: true, profile: { select: { username: true, role: true, user: { select: { blockedAt: true } } } } },
  });
  const username = row?.verifiedAt && !row.profile.user.blockedAt && row.profile.role !== "CLIENT" ? row.profile.username : null;
  if (cacheMap.size > 5000) cacheMap.clear();
  cacheMap.set(host, { username, at: Date.now() });
  return username;
}

export const forgetHost = (host: string) => cacheMap.delete(host);

/** Tên miền riêng đang hoạt động của một Studio (để hiện link gửi khách) */
export async function activeDomainOf(profileId: string) {
  const d = await db.studioDomain.findUnique({ where: { profileId }, select: { host: true, verifiedAt: true } });
  return d?.verifiedAt ? d.host : null;
}
