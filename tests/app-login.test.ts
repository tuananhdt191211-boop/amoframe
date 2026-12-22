import { createHash, randomBytes } from "node:crypto";
import { SignJWT } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* Đăng nhập app bằng trình duyệt: mã chỉ đổi được bởi đúng app đã xin, chỉ chuyển về app của mình */

vi.stubEnv("SESSION_SECRET", "khoa-thu-nghiem-dai-hon-ba-muoi-hai-ky-tu");
const { createLoginCode, isAppRedirect, isChallenge, redeemLoginCode } = await import("@/lib/app-login");

const verifier = randomBytes(32).toString("hex");
const challenge = createHash("sha256").update(verifier).digest("base64url");

describe("mã đăng nhập app", () => {
  beforeEach(() => void vi.useFakeTimers({ now: new Date("2026-12-22T03:00:00Z") }));
  afterEach(() => void vi.useRealTimers());

  it("đổi được khi đúng verifier", async () => {
    expect(await redeemLoginCode(await createLoginCode("u1", challenge), verifier)).toBe("u1");
  });

  it("từ chối verifier khác, ngắn hoặc thiếu", async () => {
    const code = await createLoginCode("u1", challenge);
    for (const v of [randomBytes(32).toString("hex"), "ngan", undefined, 5]) expect(await redeemLoginCode(code, v)).toBeNull();
  });

  it("hết hạn sau 2 phút", async () => {
    const code = await createLoginCode("u1", challenge);
    vi.advanceTimersByTime(121_000);
    expect(await redeemLoginCode(code, verifier)).toBeNull();
  });

  it("không nhận khóa phiên thay cho mã", async () => {
    const session = await new SignJWT({ sub: "u1", challenge }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("30d").sign(new TextEncoder().encode(process.env.SESSION_SECRET));
    expect(await redeemLoginCode(session, verifier)).toBeNull();
  });
});

describe("địa chỉ chuyển về", () => {
  afterEach(() => void vi.stubEnv("NODE_ENV", "test"));

  it("chỉ nhận scheme của app", () => {
    expect(isAppRedirect("amoframestudio://auth")).toBe(true);
    for (const u of ["https://evil.test", "amoframestudio://auth.evil", "javascript:alert(1)", undefined, ["amoframestudio://auth"]]) expect(isAppRedirect(u)).toBe(false);
  });

  it("Expo Go chỉ dùng được khi không phải bản chạy thật", () => {
    expect(isAppRedirect("exp://192.168.1.5:8081/--/auth")).toBe(true);
    vi.stubEnv("NODE_ENV", "production");
    expect(isAppRedirect("exp://192.168.1.5:8081/--/auth")).toBe(false);
  });

  it("challenge phải đúng dạng SHA-256 base64url", () => {
    expect(isChallenge(challenge)).toBe(true);
    for (const c of ["", "abc", `${challenge}=`, undefined]) expect(isChallenge(c)).toBe(false);
  });
});
