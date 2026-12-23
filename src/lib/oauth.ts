import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { db } from "./db";
import { getSettings } from "./settings";
import { siteUrl } from "./site";

/*
 * Đăng nhập bằng Google / Facebook (OAuth 2.0 authorization code + PKCE), không dùng thư viện auth.
 *
 * 1. GET /api/auth/{provider}?next=…  -> authUrl(): sinh state + code_verifier, cất trong cookie ký HS256
 *    (oauth_flow, 10 phút, chỉ gửi về /api/auth), rồi chuyển sang trang đồng ý của nhà cung cấp.
 * 2. GET /api/auth/{provider}/callback -> so state với cookie (chống CSRF đăng nhập), đổi code lấy access token
 *    ở máy chủ (kèm client secret + code_verifier), đọc hồ sơ, rồi signInWithProfile() tìm/tạo User.
 *
 * Khóa ứng dụng do admin nhập ở /admin/settings (bảng Setting, dự phòng bằng biến môi trường cùng tên).
 */

export const PROVIDERS = ["google", "facebook"] as const;
export type Provider = (typeof PROVIDERS)[number];
export const PROVIDER_LABEL: Record<Provider, string> = { google: "Google", facebook: "Facebook" };

export function isProvider(v: string): v is Provider {
  return (PROVIDERS as readonly string[]).includes(v);
}

const FB = "https://graph.facebook.com/v21.0";
export const FLOW_COOKIE = "oauth_flow";
export const FLOW_MAX_AGE = 10 * 60;

export type Profile = { id: string; email: string | null; emailVerified: boolean; name: string };
type Flow = { provider: Provider; state: string; verifier: string; next: string };

/** Khóa ứng dụng của nhà cung cấp; null = admin chưa cấu hình (ẩn/không cho dùng) */
export async function credentials(provider: Provider) {
  // DB lỗi thì dùng biến môi trường: nút đăng nhập không được làm vỡ trang đăng nhập
  const s = await getSettings().catch((e) => {
    console.error("[oauth] đọc cài đặt lỗi", e);
    return process.env as unknown as Awaited<ReturnType<typeof getSettings>>;
  });
  const [id, secret] = provider === "google" ? [s.GOOGLE_CLIENT_ID, s.GOOGLE_CLIENT_SECRET] : [s.FACEBOOK_APP_ID, s.FACEBOOK_APP_SECRET];
  return id && secret ? { id, secret } : null;
}

/** URL nhà cung cấp gọi lại sau khi người dùng đồng ý; phải khai báo y hệt trong Google Cloud / Meta for Developers */
export function redirectUri(provider: Provider) {
  return `${siteUrl()}/api/auth/${provider}/callback`;
}

function flowKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("Thiếu biến môi trường SESSION_SECRET");
  return new TextEncoder().encode(secret);
}

const b64url = (buf: Buffer) => buf.toString("base64url");

/** Trả về URL trang đồng ý và giá trị cookie oauth_flow cần đặt */
export async function authUrl(provider: Provider, clientId: string, next: string) {
  const state = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(48));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const cookie = await new SignJWT({ provider, state, verifier, next } satisfies Flow)
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime(`${FLOW_MAX_AGE}s`)
    .sign(flowKey());

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(provider),
    response_type: "code",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  if (provider === "google") {
    params.set("scope", "openid email profile");
    params.set("prompt", "select_account");
    return { url: `https://accounts.google.com/o/oauth2/v2/auth?${params}`, cookie };
  }
  params.set("scope", "email,public_profile");
  return { url: `https://www.facebook.com/v21.0/dialog/oauth?${params}`, cookie };
}

/** Đọc cookie oauth_flow; null nếu thiếu, hết hạn, bị sửa hoặc không khớp nhà cung cấp/state */
export async function readFlow(token: string | undefined, provider: Provider, state: string | null) {
  if (!token || !state) return null;
  try {
    const { payload } = await jwtVerify(token, flowKey(), { algorithms: ["HS256"] });
    const flow = payload as unknown as Flow;
    return flow.provider === provider && flow.state === state ? flow : null;
  } catch {
    return null;
  }
}

async function json(res: Response) {
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok || !body) throw new Error(`OAuth HTTP ${res.status}`);
  return body;
}

/** Đổi code lấy access token rồi đọc hồ sơ người dùng (mọi lời gọi đi từ máy chủ, không qua trình duyệt) */
export async function fetchProfile(provider: Provider, code: string, verifier: string, cred: { id: string; secret: string }): Promise<Profile> {
  const redirect_uri = redirectUri(provider);
  if (provider === "google") {
    const token = await json(
      await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ code, client_id: cred.id, client_secret: cred.secret, redirect_uri, grant_type: "authorization_code", code_verifier: verifier }),
        cache: "no-store",
      }),
    );
    const me = await json(
      await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${token.access_token}` }, cache: "no-store" }),
    );
    if (typeof me.sub !== "string") throw new Error("Google: thiếu sub");
    return {
      id: me.sub,
      email: typeof me.email === "string" ? me.email.toLowerCase() : null,
      emailVerified: me.email_verified === true,
      name: typeof me.name === "string" ? me.name : "",
    };
  }

  const token = await json(
    await fetch(`${FB}/oauth/access_token?${new URLSearchParams({ client_id: cred.id, client_secret: cred.secret, redirect_uri, code, code_verifier: verifier })}`, {
      cache: "no-store",
    }),
  );
  const access = String(token.access_token ?? "");
  // appsecret_proof: Facebook từ chối token bị đánh cắp dùng ở nơi khác không có app secret
  const proof = createHmac("sha256", cred.secret).update(access).digest("hex");
  const me = await json(
    await fetch(`${FB}/me?${new URLSearchParams({ fields: "id,name,email", access_token: access, appsecret_proof: proof })}`, { cache: "no-store" }),
  );
  if (typeof me.id !== "string") throw new Error("Facebook: thiếu id");
  return {
    id: me.id,
    email: typeof me.email === "string" ? me.email.toLowerCase() : null,
    // Facebook chỉ trả về email đã được người dùng xác nhận
    emailVerified: typeof me.email === "string",
    name: typeof me.name === "string" ? me.name : "",
  };
}

export type SignInResult = { userId: string; role: "USER" | "STAFF" | "ADMIN" } | { error: "blocked" | "admin" };

/**
 * Tìm hoặc tạo User cho hồ sơ OAuth:
 * - đã liên kết (provider + providerId) -> người đó;
 * - chưa liên kết nhưng email ĐÃ XÁC MINH trùng một tài khoản -> liên kết vào tài khoản đó (đăng ký bằng mật khẩu trước, giờ dùng Google);
 * - còn lại -> tạo User mới không mật khẩu, ghi nguồn quảng cáo nếu có (adSource, src/lib/ad-source.ts).
 * Tài khoản admin không đăng nhập bằng OAuth (chỉ mật khẩu ở /admin/login), tài khoản bị khóa bị từ chối.
 */
export async function signInWithProfile(provider: Provider, p: Profile, adSource: string | null = null): Promise<SignInResult> {
  const linked = await db.oAuthAccount.findUnique({
    where: { provider_providerId: { provider, providerId: p.id } },
    select: { user: { select: { id: true, role: true, blockedAt: true } } },
  });
  let user = linked?.user ?? null;

  if (!user && p.email && p.emailVerified) {
    user = await db.user.findUnique({ where: { email: p.email }, select: { id: true, role: true, blockedAt: true } });
    if (user && user.role !== "ADMIN" && !user.blockedAt) {
      await db.oAuthAccount.create({ data: { provider, providerId: p.id, userId: user.id, email: p.email } });
    }
  }

  if (!user) {
    // Không có email (Facebook đăng ký bằng số điện thoại) hoặc email chưa xác minh mà đã có người dùng:
    // dùng địa chỉ thay thế .invalid (tên miền dành riêng, không bao giờ nhận thư) để giữ ràng buộc email duy nhất
    const taken = p.email ? await db.user.findUnique({ where: { email: p.email }, select: { id: true } }) : null;
    const email = p.email && p.emailVerified && !taken ? p.email : `${provider}-${p.id}@oauth.invalid`;
    const name = p.name.trim().slice(0, 80) || (p.email ? p.email.split("@")[0] : `Bạn dùng ${PROVIDER_LABEL[provider]}`);
    user = await db.user.create({
      data: { email, name, adSource, oauthAccounts: { create: { provider, providerId: p.id, email: p.email } } },
      select: { id: true, role: true, blockedAt: true },
    });
  }

  if (user.blockedAt) return { error: "blocked" };
  if (user.role === "ADMIN") return { error: "admin" };
  return { userId: user.id, role: user.role };
}
