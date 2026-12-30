import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Admin dùng miễn phí mọi tính năng: startUpgrade nâng gói ngay, không tạo đơn, không động tới doanh thu;
 * người dùng thường vẫn phải trả tiền. Album Studio: studio:edit_any mở mọi album, người khác không.
 */

type Plan = "FREE" | "PREMIUM" | "VIP";
type Wedding = { id: string; slug: string; plan: Plan; ownerId: string; hiddenAt: Date | null; publicBypassPayment?: boolean };
type User = { id: string; email: string; role: "USER" | "STAFF" | "ADMIN"; permissions: string[] };

const s = vi.hoisted(() => ({ weddings: new Map<string, Wedding>(), orders: [] as { plan: string; amount: number }[], logs: [] as { action: string; targetId: string }[], user: null as unknown }));

vi.mock("next/cache", () => ({ updateTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => undefined }) }));
vi.mock("@/lib/public-data", () => ({ weddingTag: (slug: string) => `wedding:${slug}` }));
// Trống = giá gốc trong DEFAULT_PLAN_PRICES
vi.mock("@/lib/settings", () => ({ getSettings: async () => ({ PRICE_PREMIUM: "", PRICE_VIP: "" }) }));
vi.mock("@/lib/payments", () => ({ newOrderCode: () => "WDLABC234", orderCutoff: () => new Date(0), paymentAccount: async () => ({ bin: "970436" }) }));
vi.mock("@/lib/dal", () => ({
  requireUser: async () => s.user,
  getMyWedding: async (id: string) => ({ ...s.weddings.get(id)! }),
  logAdminAction: async (l: { action: string; targetId: string }) => void s.logs.push(l),
}));
vi.mock("@/lib/db", () => ({
  db: {
    wedding: {
      findMany: async ({ where }: { where: { ownerId: string } }) => [...s.weddings.values()].filter((w) => w.ownerId === where.ownerId),
      updateMany: async ({ where, data }: { where: { id: string | { in: string[] }; plan?: Plan }; data: Partial<Wedding> }) => {
        const ids = typeof where.id === "string" ? [where.id] : where.id.in;
        const rows = ids.map((id) => s.weddings.get(id)!).filter((w) => !where.plan || w.plan === where.plan);
        rows.forEach((w) => Object.assign(w, data));
        return { count: rows.length };
      },
    },
    order: {
      findFirst: async () => null,
      create: async ({ data }: { data: { plan: string; amount: number } }) => {
        s.orders.push(data);
        return { code: "WDLABC234" };
      },
    },
  },
}));

const { startUpgrade } = await import("@/app/actions/payment");
const { upgradeAdminWeddings, upgradeWeddingFree } = await import("@/lib/grant-plan");
const { editableAlbumWhere } = await import("@/lib/permissions");
const { albumAccess } = await import("@/lib/studio-access");
const { initialPlan } = await import("@/lib/plans");

const admin: User = { id: "ad", email: "admin@example.test", role: "ADMIN", permissions: [] };
const guest: User = { id: "u1", email: "khach@example.test", role: "USER", permissions: [] };
const staff = (...permissions: string[]): User => ({ id: "st", email: "nv@example.test", role: "STAFF", permissions });

beforeEach(() => {
  s.weddings.clear();
  s.orders.length = 0;
  s.logs.length = 0;
  s.weddings.set("w1", { id: "w1", slug: "an-binh", plan: "FREE", ownerId: "u1", hiddenAt: null });
});

describe("startUpgrade", () => {
  it("admin được nâng ngay, không tạo đơn, có ghi nhật ký", async () => {
    s.user = admin;
    await expect(startUpgrade("w1", "VIP")).rejects.toThrow("REDIRECT /dashboard/w1");
    expect(s.weddings.get("w1")).toMatchObject({ plan: "VIP", publicBypassPayment: true });
    expect(s.orders).toEqual([]);
    expect(s.logs).toMatchObject([{ action: "WEDDING_GRANT_FREE", targetId: "w1" }]);
  });

  it("người dùng thường vẫn phải thanh toán", async () => {
    s.user = guest;
    await expect(startUpgrade("w1", "VIP")).rejects.toThrow("REDIRECT /dashboard/w1/upgrade?don=WDLABC234");
    expect(s.weddings.get("w1")!.plan).toBe("FREE");
    expect(s.orders).toMatchObject([{ plan: "VIP", amount: 199_000 }]);
  });

  it("nhân viên không có quyền wedding:grant_free cũng phải thanh toán", async () => {
    s.user = staff("wedding:edit_any");
    await expect(startUpgrade("w1", "PREMIUM")).rejects.toThrow("?don=");
    expect(s.weddings.get("w1")!.plan).toBe("FREE");
  });
});

describe("nâng gói miễn phí", () => {
  it("không hạ gói, không bỏ ẩn thiệp vi phạm", async () => {
    const hiddenAt = new Date();
    s.weddings.set("w2", { id: "w2", slug: "x", plan: "VIP", ownerId: "u1", hiddenAt });
    expect(await upgradeWeddingFree("ad", { id: "w2", plan: "VIP" }, "PREMIUM", "")).toBe(false);
    s.weddings.get("w1")!.hiddenAt = hiddenAt;
    expect(await upgradeWeddingFree("ad", { id: "w1", plan: "FREE" }, "VIP", "")).toBe(true);
    expect(s.weddings.get("w1")!.hiddenAt).toBe(hiddenAt);
    expect(s.weddings.get("w2")!.plan).toBe("VIP");
  });

  it("lên admin thì mọi thiệp của tài khoản đó thành VIP, thiệp người khác giữ nguyên", async () => {
    s.weddings.set("w2", { id: "w2", slug: "cua-admin", plan: "PREMIUM", ownerId: "ad", hiddenAt: null });
    expect(await upgradeAdminWeddings("ad", "ad")).toEqual(["cua-admin"]);
    expect(s.weddings.get("w2")!.plan).toBe(initialPlan("ADMIN"));
    expect(s.weddings.get("w1")!.plan).toBe("FREE");
  });
});

describe("album Studio của người khác", () => {
  const album = (visibility: "PUBLIC" | "PASSCODE" | "PRIVATE") => ({ id: "a1", visibility, expiresAt: null, profile: { userId: "chu", isPublic: false, user: { blockedAt: null } } });

  it("admin mở được album riêng tư và khóa PIN, nhưng không phải chủ", async () => {
    for (const v of ["PUBLIC", "PASSCODE", "PRIVATE"] as const) {
      expect(await albumAccess(album(v), admin)).toEqual({ canView: true, isOwner: false, canManage: true });
    }
    expect(editableAlbumWhere(admin)).toEqual({});
  });

  it("người dùng thường, khách và nhân viên chỉ có studio:manage thì không", async () => {
    for (const u of [guest, staff("studio:manage"), null]) {
      expect(await albumAccess(album("PRIVATE"), u)).toMatchObject({ canView: false, canManage: false });
      expect(await albumAccess(album("PASSCODE"), u)).toMatchObject({ canView: false, canManage: false });
    }
    expect(editableAlbumWhere(guest)).toEqual({ profile: { userId: "u1" } });
    expect(editableAlbumWhere(staff("studio:manage"))).toEqual({ profile: { userId: "st" } });
  });
});
