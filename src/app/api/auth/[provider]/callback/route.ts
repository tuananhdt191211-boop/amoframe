import { NextResponse, type NextRequest } from "next/server";
import { AD_COOKIE, cleanAdSource } from "@/lib/ad-source";
import { afterLogin } from "@/lib/auth-redirect";
import { FLOW_COOKIE, credentials, fetchProfile, isProvider, readFlow, signInWithProfile } from "@/lib/oauth";
import { createSession } from "@/lib/session";
import { loginError } from "../../shared";

/**
 * Google/Facebook chuyển người dùng về đây sau khi đồng ý (hoặc từ chối).
 * Kiểm tra state với cookie oauth_flow, đổi code lấy hồ sơ, tìm/tạo tài khoản rồi tạo phiên như đăng nhập bằng mật khẩu.
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/auth/[provider]/callback">) {
  const { provider } = await ctx.params;
  const sp = req.nextUrl.searchParams;
  if (!isProvider(provider)) return loginError(req, "loi");

  const flow = await readFlow(req.cookies.get(FLOW_COOKIE)?.value, provider, sp.get("state"));
  const next = flow?.next ?? "";
  const done = (res: NextResponse) => {
    res.cookies.delete({ name: FLOW_COOKIE, path: "/api/auth" });
    return res;
  };

  // Người dùng bấm "Hủy" trên trang đồng ý
  if (sp.get("error")) return done(loginError(req, "huy", next));
  const code = sp.get("code");
  if (!flow || !code) return done(loginError(req, "het-han", next));

  const cred = await credentials(provider);
  if (!cred) return done(loginError(req, "chua-bat", next));

  let result;
  try {
    const profile = await fetchProfile(provider, code, flow.verifier, cred);
    result = await signInWithProfile(provider, profile, cleanAdSource(req.cookies.get(AD_COOKIE)?.value));
  } catch (e) {
    console.error(`[oauth:${provider}]`, e);
    return done(loginError(req, "loi", next));
  }
  if ("error" in result) return done(loginError(req, result.error === "blocked" ? "khoa" : "admin", next));

  await createSession(result.userId);
  return done(NextResponse.redirect(new URL(afterLogin(result.role, next), req.nextUrl.origin)));
}
