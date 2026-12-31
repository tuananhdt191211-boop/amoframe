import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_STUDIO_PRICES, activeStudioPlan, addMonths, applyStudioPlan, parseStudioPrices, studioPlanAmount, studioPriceErrors } from "@/lib/studio-plans";

/* Gói dung lượng Studio: giá, cộng hạn, đổi gói, và luồng tiền SePay → mở gói trên cơ sở dữ liệu giả. */

type PlanOrder = {
  id: string;
  code: string;
  profileId: string;
  plan: "PRO" | "MAX";
  months: number;
  amount: number;
  status: "PENDING" | "PAID" | "CANCELLED";
  paidAmount: number | null;
  paidAt: Date | null;
  bankRef: string | null;
  note: string | null;
};
type Profile = { id: string; studioPlan: "PRO" | "MAX" | null; studioPlanUntil: Date | null };

const receipts = vi.hoisted(() => new Map<string, {bankRef:string; issue?:string}>());
const store = vi.hoisted(() => ({ orders: new Map<string, PlanOrder>(), profile: {} as Profile }));

vi.mock("next/cache", () => ({ revalidateTag: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/lib/settings", () => ({ getSettings: async () => ({ SEPAY_API_KEY: "khoa", PAYMENT_BANK_BIN:"970436", PAYMENT_ACCOUNT_NO:"0123456789", PAYMENT_ACCOUNT_NAME:"Test", STUDIO_PRICE_PRO: "", STUDIO_PRICE_MAX: "" }) }));
vi.mock("@/lib/studio-payments", () => ({ findStudioOrderCode: () => null, recordStudioPayment: vi.fn() }));
vi.mock("@/game/server/gem-topup", () => ({ findGameGemOrderCode: () => null, recordGameGemPayment: vi.fn() }));
vi.mock("@/lib/push", () => ({ notify: vi.fn() }));
vi.mock("@/lib/email", () => ({ emailConfig: vi.fn(), emailLayout: vi.fn(), EmailError: class extends Error {}, sendEmail: vi.fn() }));
vi.mock("@/lib/db", () => {
  const db = {
    $queryRaw: async () => [],
    bankReceipt: {
      createMany: async ({data:[row]}:{data:{bankRef:string}[]}) => {
        if(receipts.has(row.bankRef)) return {count:0};
        receipts.set(row.bankRef,row);
        return {count:1};
      },
      update: async ({where,data}:{where:{bankRef:string};data:{issue:string}}) => Object.assign(receipts.get(where.bankRef)!,data),
    },
    order: { findUnique: async () => null },
    studioPlanOrder: {
      findUnique: async ({ where }: { where: Partial<PlanOrder> }) => {
        const o = [...store.orders.values()].find((o) => Object.entries(where).every(([k, v]) => o[k as keyof PlanOrder] === v));
        return o ? { ...o } : null;
      },
      updateMany: async ({ where, data }: { where: { id: string; status: string }; data: Partial<PlanOrder> }) => {
        const o = store.orders.get(where.id);
        if (!o || o.status !== where.status) return { count: 0 };
        Object.assign(o, data);
        return { count: 1 };
      },
    },
    creatorProfile: {
      findUniqueOrThrow: async () => ({ ...store.profile }),
      update: async ({ data }: { data: Partial<Profile> }) => Object.assign(store.profile, data),
    },
    $executeRaw: async () => 1,
    $transaction: async <T,>(fn: (tx: unknown) => Promise<T>): Promise<T> => fn(db),
  };
  return { db };
});

const { POST } = await import("@/app/api/thanh-toan/sepay/route");
const { findStudioPlanCode, newStudioPlanCode } = await import("@/lib/studio-plan-orders");
const { studioPlanStage } = await import("@/lib/studio-plan-notify");

const DAY = 86_400_000;
const now = new Date("2026-12-22T03:00:00Z");
const P = DEFAULT_STUDIO_PRICES;

describe("giá gói Studio", () => {
  it("trả năm tính 10 tháng", () => {
    expect(studioPlanAmount(P, "PRO", 1)).toBe(99_000);
    expect(studioPlanAmount(P, "PRO", 12)).toBe(990_000);
    expect(studioPlanAmount(P, "MAX", 12)).toBe(2_490_000);
  });
  it("Max phải cao hơn Pro, giá chẵn nghìn trong khoảng; giá hỏng thì về giá gốc", () => {
    expect(studioPriceErrors(P)).toEqual({});
    expect(studioPriceErrors({ PRO: 99_500, MAX: 249_000 }).PRO).toBeTruthy();
    expect(studioPriceErrors({ PRO: 99_000, MAX: 99_000 }).MAX).toBeTruthy();
    expect(studioPriceErrors({ PRO: NaN, MAX: 249_000 }).PRO).toBeTruthy();
    expect(parseStudioPrices({ PRO: "120000", MAX: "300000" })).toEqual({ PRO: 120_000, MAX: 300_000 });
    expect(parseStudioPrices({ PRO: "abc", MAX: "300000" })).toEqual(P);
    expect(parseStudioPrices({ PRO: "", MAX: "" })).toEqual(P);
  });
});

describe("hạn dùng", () => {
  it("cộng tháng theo lịch Việt Nam, cuối tháng không tràn sang tháng sau", () => {
    expect(addMonths(new Date("2027-01-31T05:00:00Z"), 1).toISOString()).toBe("2027-02-28T05:00:00.000Z");
    expect(addMonths(now, 12).toISOString()).toBe("2027-12-22T03:00:00.000Z");
    // 01/02 lúc 00:30 giờ VN vẫn là ngày 31/01 theo UTC
    expect(addMonths(new Date("2027-01-31T17:30:00Z"), 1).toISOString()).toBe("2027-02-28T17:30:00.000Z");
  });
  it("mua mới hoặc mua lại sau khi hết hạn: tính từ hôm nay", () => {
    const want = { studioPlan: "PRO", studioPlanUntil: addMonths(now, 1) };
    expect(applyStudioPlan({ studioPlan: null, studioPlanUntil: null }, { plan: "PRO", months: 1 }, P, now)).toEqual(want);
    expect(applyStudioPlan({ studioPlan: "MAX", studioPlanUntil: new Date(now.getTime() - DAY) }, { plan: "PRO", months: 1 }, P, now)).toEqual(want);
  });
  it("gia hạn sớm: cộng tiếp vào hạn đang có", () => {
    const until = new Date(now.getTime() + 10 * DAY);
    expect(applyStudioPlan({ studioPlan: "PRO", studioPlanUntil: until }, { plan: "PRO", months: 1 }, P, now)).toEqual({ studioPlan: "PRO", studioPlanUntil: addMonths(until, 1) });
  });
  it("Pro lên Max: ngày Pro còn lại quy đổi theo giá", () => {
    const r = applyStudioPlan({ studioPlan: "PRO", studioPlanUntil: new Date(now.getTime() + 249 * DAY) }, { plan: "MAX", months: 1 }, P, now);
    expect(r).toEqual({ studioPlan: "MAX", studioPlanUntil: addMonths(new Date(now.getTime() + 99 * DAY), 1) });
  });
  it("đơn Pro trả muộn khi đang ở Max: giữ Max và vẫn được cộng thời gian", () => {
    const until = new Date(now.getTime() + 30 * DAY);
    const r = applyStudioPlan({ studioPlan: "MAX", studioPlanUntil: until }, { plan: "PRO", months: 1 }, P, now);
    expect(r.studioPlan).toBe("MAX");
    expect((r.studioPlanUntil.getTime() - until.getTime()) / DAY).toBeCloseTo((31 * 99) / 249, 5);
  });
  it("gói hết hiệu lực đúng lúc hết hạn", () => {
    expect(activeStudioPlan({ studioPlan: "PRO", studioPlanUntil: now }, now.getTime())).toBeNull();
    expect(activeStudioPlan({ studioPlan: "PRO", studioPlanUntil: now }, now.getTime() - 1)).toBe("PRO");
  });
  it("mốc nhắc: 7 ngày, 1 ngày, vừa hết; cron lỡ một tối vẫn báo, khóa PushLog chặn gửi trùng", () => {
    const at = (d: number) => studioPlanStage(new Date(now.getTime() + d * DAY), now.getTime());
    expect([7.5, 7.03, 6.5, 5.5, 4.5, 1.5, 1.03, 0.5, -0.5, -1.5, -2.5].map(at)).toEqual([null, "d7", "d7", "d7", null, null, "d1", "d1", "off", "off", null]);
  });
});

describe("SePay mở gói Studio", () => {
  const send = async (id: number, amount: number, content: string) => {
    const res = await POST(
      new Request("https://example.test/api/thanh-toan/sepay", {
        method: "POST",
        headers: { authorization: "Apikey khoa" },
        body: JSON.stringify({ id, accountNumber:"0123456789", transferType: "in", transferAmount: amount, content }),
      }),
    );
    return (await res.json()).message as string;
  };
  beforeEach(() => {
  receipts.clear();
    store.profile = { id: "p1", studioPlan: null, studioPlanUntil: null };
    store.orders.clear();
    store.orders.set("o1", { id: "o1", code: "WDPABC234", profileId: "p1", plan: "PRO", months: 1, amount: 99_000, status: "PENDING", paidAmount: null, paidAt: null, bankRef: null, note: null });
  });

  it("mã đơn tìm được trong nội dung chuyển khoản, kể cả bị chèn khoảng trắng", () => {
    const code = newStudioPlanCode();
    expect(findStudioPlanCode(`MBVCB.1.${code}.ck`)).toBe(code);
    expect(findStudioPlanCode("wdp abc 234")).toBe("WDPABC234");
    expect(findStudioPlanCode("WDSABC234 WDLABC234")).toBeNull();
  });
  it("thiếu tiền chưa mở, đủ tiền thì mở đúng một tháng", async () => {
    expect(await send(1, 50_000, "WDPABC234")).toBe("đã ghi nhận, chưa đủ tiền");
    expect(store.profile.studioPlan).toBeNull();
    expect(await send(2, 49_000, "WDPABC234")).toBe("đã mở gói Studio");
    expect(store.profile.studioPlan).toBe("PRO");
    const days = (store.profile.studioPlanUntil!.getTime() - Date.now()) / DAY;
    expect(days).toBeGreaterThan(27.9);
    expect(days).toBeLessThan(31.1);
  });
  it("gửi lại giao dịch hoặc trả thêm vào đơn đã xong: không cộng hạn lần nữa", async () => {
    await send(3, 99_000, "WDPABC234");
    const until = store.profile.studioPlanUntil;
    expect(await send(3, 99_000, "WDPABC234")).toBe("đã ghi nhận trước đó");
    expect(await send(4, 99_000, "WDPABC234")).toBe("đơn đã thanh toán");
    expect(store.profile.studioPlanUntil).toBe(until);
  });
});
