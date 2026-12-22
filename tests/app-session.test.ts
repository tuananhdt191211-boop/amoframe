import { beforeEach, describe, expect, it, vi } from "vitest";

/* Bản web của app Studio (/studio-app) đăng nhập bằng cookie httpOnly: khóa phiên không bao giờ được trả cho JavaScript của trang */

const createSession = vi.hoisted(() => vi.fn());
const user = { id: "u1", name: "Mây", email: "may@example.test", blockedAt: null as Date | null };

vi.mock("@/templates", () => ({ isTemplateId: () => false }));
vi.mock("@/templates/design", () => ({ parseDesign: () => null }));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/dal", () => ({ getCurrentUser: async () => user }));
vi.mock("@/lib/session", () => ({ createSession }));
vi.mock("@/lib/credentials", () => ({ checkCredentials: async () => ({ user }) }));
vi.mock("@/lib/app-data", () => ({ readMe: async (_: unknown, withToken: boolean) => ({ name: "Mây", ...(withToken && { token: "khoa" }) }) }));

const { POST } = await import("@/app/api/app/login/route");
const { GET } = await import("@/app/api/app/me/route");
const login = async (extra: object) => (await POST(new Request("https://example.test", { method: "POST", body: JSON.stringify({ email: user.email, password: "matkhau123", ...extra }) }))).json();
const me = async (headers: Record<string, string>) => (await GET(new Request("https://example.test", { headers }))).json();

beforeEach(() => {
  createSession.mockReset();
  user.blockedAt = null;
});

describe("phiên của app Studio", () => {
  it("bản web: đặt cookie, không trả khóa", async () => {
    expect(await login({ web: true })).not.toHaveProperty("token");
    expect(createSession).toHaveBeenCalledWith("u1");
  });

  it("app iOS / Android: trả khóa, không đặt cookie", async () => {
    expect(await login({})).toHaveProperty("token", "khoa");
    expect(createSession).not.toHaveBeenCalled();
  });

  it("tài khoản bị khóa không được đặt cookie", async () => {
    user.blockedAt = new Date();
    expect(await login({ web: true })).toHaveProperty("error");
    expect(createSession).not.toHaveBeenCalled();
  });

  it("đọc hồ sơ: chỉ ai gửi khóa mới nhận khóa mới", async () => {
    expect(await me({})).not.toHaveProperty("token");
    expect(await me({ authorization: "Bearer x" })).toHaveProperty("token");
  });
});
