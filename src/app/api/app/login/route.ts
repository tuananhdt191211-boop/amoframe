import { ApiError, appRoute, readBody } from "@/lib/app-api";
import { readMe } from "@/lib/app-data";
import { redeemLoginCode } from "@/lib/app-login";
import { checkCredentials } from "@/lib/credentials";
import { db } from "@/lib/db";
import { createSession } from "@/lib/session";
import { loginSchema } from "@/lib/validation";

/** Đăng nhập app: { email, password }, hoặc { code, verifier } từ trình duyệt (src/lib/app-login.ts). Kèm `web: true` thì đặt cookie phiên như trang đăng nhập, không trả khóa */
export async function POST(request: Request) {
  return appRoute(request, async () => {
    const body = await readBody(request);
    const user = body.code ? await byCode(body) : await byPassword(body);
    if (user.blockedAt) throw new ApiError("Tài khoản đã bị khóa. Vui lòng liên hệ hỗ trợ.", 403);
    if (body.web === true) await createSession(user.id);
    return readMe(user, body.web !== true);
  });
}

async function byPassword(body: Record<string, unknown>) {
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) throw new ApiError("Email hoặc mật khẩu không đúng", 401);
  const res = await checkCredentials(parsed.data.email, parsed.data.password, "login");
  if ("error" in res) throw new ApiError(res.error!, 401);
  return res.user;
}

async function byCode(body: Record<string, unknown>) {
  const id = await redeemLoginCode(body.code, body.verifier);
  const user = id ? await db.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, blockedAt: true } }) : null;
  if (!user) throw new ApiError("Phiên đăng nhập đã hết hạn, hãy thử lại", 401);
  return user;
}
