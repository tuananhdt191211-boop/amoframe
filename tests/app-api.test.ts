import { beforeEach, describe, expect, it, vi } from "vitest";

/* Cổng vào API của app điện thoại: ai được gọi, lỗi trả về ra sao, và chỉ chạm tới dữ liệu của Studio mình */

const state = vi.hoisted(() => ({ user: null as null | { id: string }, profile: null as null | { id: string; role: string; username: string; displayName: string } }));
const ledger = vi.hoisted(() => ({ create: vi.fn(), deleteMany: vi.fn() }));

// validation.ts kéo theo danh sách mẫu thiệp (next/font chỉ chạy trong Next)
vi.mock("@/templates", () => ({ isTemplateId: () => false }));
vi.mock("@/templates/design", () => ({ parseDesign: () => null }));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/lib/dal", () => ({ getCurrentUser: async () => state.user }));
vi.mock("@/lib/app-data", () => ({ readFinance: async (p: { id: string }, month: string) => ({ profile: p.id, month }) }));
vi.mock("@/lib/db", () => ({
  db: {
    creatorProfile: { findUnique: async ({ where }: { where: { userId: string } }) => (where.userId === state.user?.id ? state.profile : null) },
    studioClient: { count: async ({ where }: { where: { id: string; profileId: string } }) => (where.id === "khach-cua-p1" && where.profileId === "p1" ? 1 : 0) },
    studioLedger: ledger,
  },
}));

const { GET, POST, DELETE } = await import("@/app/api/app/finance/route");
const { appRoute, ApiError, formError } = await import("@/lib/app-api");
const url = "https://example.test/api/app/finance";
const post = (body: object, lang = "vi") => POST(new Request(url, { method: "POST", headers: { "Accept-Language": lang }, body: JSON.stringify(body) }));
const entry = { kind: "out", amountVnd: "1tr2", category: "travel", day: "2026-12-20", note: " Xe " };

beforeEach(() => {
  state.user = { id: "u1" };
  state.profile = { id: "p1", role: "PHOTOGRAPHER", username: "may", displayName: "Mây" };
  ledger.create.mockReset();
  ledger.deleteMany.mockReset();
});

describe("quyền gọi", () => {
  it("chưa đăng nhập: 401", async () => {
    state.user = null;
    expect((await GET(new Request(url))).status).toBe(401);
  });

  it("chưa có Studio hoặc hồ sơ khách: 403", async () => {
    state.profile!.role = "CLIENT";
    expect((await GET(new Request(url))).status).toBe(403);
    state.profile = null;
    expect((await post(entry)).status).toBe(403);
    expect(ledger.create).not.toHaveBeenCalled();
  });

  it("dữ liệu không được cache", async () => {
    const res = await GET(new Request(`${url}?month=2026-11`));
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await res.json()).toEqual({ profile: "p1", month: "2026-11" });
  });
});

describe("ghi thu chi", () => {
  it("hiểu tiền gõ tắt và gắn đúng Studio", async () => {
    expect((await post(entry)).status).toBe(200);
    expect(ledger.create).toHaveBeenCalledWith({ data: { profileId: "p1", kind: "out", amountVnd: 1_200_000, category: "travel", day: "2026-12-20", note: "Xe", clientId: null } });
  });

  it("sai thì báo từng ô, theo ngôn ngữ của app", async () => {
    const vi = await (await post({ ...entry, amountVnd: "abc", category: "la" })).json();
    expect(Object.keys(vi.fields).sort()).toEqual(["amountVnd", "category"]);
    const en = await (await post({ ...entry, amountVnd: "abc" }, "en-US")).json();
    expect(en.error).not.toBe(vi.error);
    expect(ledger.create).not.toHaveBeenCalled();
  });

  it("không gắn được khách của Studio khác", async () => {
    expect((await post({ ...entry, clientId: "khach-nguoi-khac" })).status).toBe(400);
    expect((await post({ ...entry, clientId: "khach-cua-p1" })).status).toBe(200);
  });

  it("xóa luôn kèm profileId", async () => {
    await DELETE(new Request(`${url}?id=l:abc`, { method: "DELETE" }));
    expect(ledger.deleteMany).toHaveBeenCalledWith({ where: { id: "abc", profileId: "p1" } });
  });
});

describe("lỗi", () => {
  it("lỗi lạ không lộ chi tiết", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await appRoute(new Request(url), async () => {
      throw new Error("chi tiết 123");
    });
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("123");
    log.mockRestore();
  });

  it("trùng lịch thành 409, bỏ câu hướng dẫn của form web", () => {
    const e = formError({ message: "Trùng lịch với “A”. Nếu bạn vẫn nhận được (có ê-kíp khác), tích “Vẫn lưu dù trùng lịch”.", values: { conflict: "1" } }, "vi");
    expect(e).toBeInstanceOf(ApiError);
    expect([e.status, e.message, e.extra.conflict]).toEqual([409, "Trùng lịch với “A”.", true]);
  });
});
