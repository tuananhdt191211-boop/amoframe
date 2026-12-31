import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Luồng tiền thật: SePay POST giao dịch → route tìm mã đơn → recordPayment cộng tiền → đủ tiền thì nâng gói.
 * Chạy route handler và src/lib/payments.ts thật trên một cơ sở dữ liệu giả trong bộ nhớ.
 */

type Order = {
  id: string;
  code: string;
  amount: number;
  paidAmount: number | null;
  status: "PENDING" | "PAID" | "CANCELLED";
  plan: "FREE" | "PREMIUM" | "VIP";
  note: string | null;
  bankRef: string | null;
  paidAt: Date | null;
  weddingId: string;
};
type Wedding = { id: string; slug: string; plan: "FREE" | "PREMIUM" | "VIP" };

const receipts = vi.hoisted(() => new Map<string, {bankRef:string; issue?:string}>());
const store = vi.hoisted(() => ({ orders: new Map<string, Order>(), weddings: new Map<string, Wedding>() }));
const revalidateTag = vi.hoisted(() => vi.fn());

vi.mock("next/cache", () => ({ revalidateTag }));
vi.mock("@/lib/settings", () => ({
  getSettings: async () => ({ SEPAY_API_KEY: "khoa-bi-mat", PAYMENT_BANK_BIN: "970436", PAYMENT_ACCOUNT_NO: "0123456789", PAYMENT_ACCOUNT_NAME: "Chu Trang" }),
}));
vi.mock("@/lib/studio-payments", () => ({ findStudioOrderCode: () => null, recordStudioPayment: vi.fn() }));
vi.mock("@/game/server/gem-topup", () => ({ findGameGemOrderCode: () => null, recordGameGemPayment: vi.fn() }));
vi.mock("@/lib/db", () => {
  const find = (where: Partial<Order>) => [...store.orders.values()].find((o) => Object.entries(where).every(([k, v]) => o[k as keyof Order] === v));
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
    order: {
      findUnique: async ({ where, include }: { where: Partial<Order>; include?: unknown }) => {
        const o = find(where);
        if (!o) return null;
        return include ? { ...o, wedding: { ...store.weddings.get(o.weddingId)! } } : { ...o };
      },
      updateMany: async ({ where, data }: { where: { id: string; status: string }; data: Partial<Order> }) => {
        const o = store.orders.get(where.id);
        if (!o || o.status !== where.status) return { count: 0 };
        Object.assign(o, data);
        return { count: 1 };
      },
    },
    studioOrder: { findUnique: async () => null },
    studioPlanOrder: { findUnique: async () => null },
    wedding: {
      updateMany: async ({where,data}:{where:{id:string;plan:{in:string[]}};data:Partial<Wedding>}) => {
        const wedding=store.weddings.get(where.id)!;
        if(!where.plan.in.includes(wedding.plan)) return {count:0};
        Object.assign(wedding,data);
        return {count:1};
      },
    },
    $transaction: async <T,>(fn: (tx: unknown) => Promise<T>): Promise<T> => fn(db),
  };
  return { db };
});

const { POST } = await import("@/app/api/thanh-toan/sepay/route");

function sepay(body: object, key = "khoa-bi-mat") {
  return POST(
    new Request("https://example.test/api/thanh-toan/sepay", {
      method: "POST",
      headers: { authorization: `Apikey ${key}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

const txn = (id: number, amount: number, content: string) => ({ id, accountNumber: "0123456789", transferType: "in", transferAmount: amount, content, referenceCode: `FT${id}` });

beforeEach(() => {
  receipts.clear();
  store.orders.clear();
  store.weddings.clear();
  revalidateTag.mockClear();
  store.weddings.set("w1", { id: "w1", slug: "an-binh", plan: "FREE" });
  store.orders.set("o1", { id: "o1", code: "WDLABC234", amount: 89_000, paidAmount: null, status: "PENDING", plan: "PREMIUM", note: null, bankRef: null, paidAt: null, weddingId: "w1" });
});

describe("webhook SePay", () => {
  it("sai khóa API bị từ chối, không ghi gì", async () => {
    const res = await sepay(txn(1, 89_000, "WDLABC234"), "sai");
    expect(res.status).toBe(401);
    expect(store.orders.get("o1")!.paidAmount).toBeNull();
  });

  it("đủ tiền: đơn thành PAID, thiệp lên Premium, cache thiệp được làm mới", async () => {
    const res = await sepay(txn(1, 89_000, "MBVCB.99.WDLABC234.chuyen tien"));
    expect(await res.json()).toMatchObject({ success: true, message: "đã nâng gói" });
    expect(store.orders.get("o1")).toMatchObject({ status: "PAID", paidAmount: 89_000, bankRef: "sepay:1" });
    expect(store.orders.get("o1")!.paidAt).toBeInstanceOf(Date);
    expect(store.weddings.get("w1")!.plan).toBe("PREMIUM");
    expect(revalidateTag).toHaveBeenCalledWith("wedding:an-binh", { expire: 0 });
  });

  it("chuyển thiếu rồi chuyển thêm: cộng dồn, đủ mới nâng gói", async () => {
    await sepay(txn(1, 50_000, "WDLABC234"));
    expect(store.orders.get("o1")).toMatchObject({ status: "PENDING", paidAmount: 50_000 });
    expect(store.weddings.get("w1")!.plan).toBe("FREE");

    const res = await sepay(txn(2, 39_000, "WDL ABC 234"));
    expect(await res.json()).toMatchObject({ message: "đã nâng gói" });
    expect(store.orders.get("o1")).toMatchObject({ status: "PAID", paidAmount: 89_000 });
    expect(store.weddings.get("w1")!.plan).toBe("PREMIUM");
  });

  it("SePay gửi lại cùng một giao dịch: không cộng hai lần", async () => {
    await sepay(txn(7, 50_000, "WDLABC234"));
    const res = await sepay(txn(7, 50_000, "WDLABC234"));
    expect(await res.json()).toMatchObject({ message: "đã ghi nhận trước đó" });
    expect(store.orders.get("o1")!.paidAmount).toBe(50_000);
  });

  it("đơn đã thanh toán: tiền chuyển thêm không đổi gì", async () => {
    await sepay(txn(1, 89_000, "WDLABC234"));
    const res = await sepay(txn(2, 89_000, "WDLABC234"));
    expect(await res.json()).toMatchObject({ message: "đơn đã thanh toán" });
    expect(store.orders.get("o1")!.paidAmount).toBe(89_000);
  });

  it("nâng Premium → VIP chỉ cần trả phần chênh lệch", async () => {
    store.weddings.get("w1")!.plan = "PREMIUM";
    store.orders.set("o2", { id: "o2", code: "WDLVZP234", amount: 110_000, paidAmount: null, status: "PENDING", plan: "VIP", note: null, bankRef: null, paidAt: null, weddingId: "w1" });
    await sepay(txn(3, 110_000, "WDLVZP234"));
    expect(store.orders.get("o2")!.status).toBe("PAID");
    expect(store.weddings.get("w1")!.plan).toBe("VIP");
  });

  it("không bao giờ hạ gói: đơn Premium cũ trả sau khi thiệp đã là VIP", async () => {
    store.weddings.get("w1")!.plan = "VIP";
    await sepay(txn(4, 89_000, "WDLABC234"));
    expect(store.orders.get("o1")!.status).toBe("PAID");
    expect(store.weddings.get("w1")!.plan).toBe("VIP");
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("bỏ qua tiền ra, tài khoản khác, số tiền 0 và nội dung không có mã", async () => {
    const msgs = [];
    for (const body of [
      { ...txn(1, 89_000, "WDLABC234"), transferType: "out" },
      { ...txn(2, 89_000, "WDLABC234"), accountNumber: "999" },
      txn(3, 0, "WDLABC234"),
      txn(4, 89_000, "tien mung cuoi"),
      txn(5, 89_000, "WDLZZZ999"),
    ]) {
      const res = await sepay(body);
      expect(res.status).toBe(200);
      msgs.push((await res.json()).message);
    }
    expect(msgs).toEqual(["bỏ qua: không phải tiền vào", "bỏ qua: tài khoản khác", "bỏ qua: số tiền 0", "bỏ qua: không có mã đơn", "bỏ qua: không tìm thấy đơn"]);
    expect(store.orders.get("o1")!.paidAmount).toBeNull();
  });

  it("JSON hỏng trả 400 để SePay gửi lại", async () => {
    const res = await POST(new Request("https://example.test/x", { method: "POST", headers: { authorization: "Apikey khoa-bi-mat" }, body: "{" }));
    expect(res.status).toBe(400);
  });
});

it("không cộng lại khoản đầu khi thông báo đến muộn sau lần chuyển thứ hai", async () => {
  for (const id of [10, 11, 10]) await sepay(txn(id, 30_000, "WDLABC234"));
  expect(store.orders.get("o1")).toMatchObject({status:"PENDING",paidAmount:60_000});
  expect(receipts.size).toBe(2);
});

it("đưa giao dịch mơ hồ, dư tiền và đơn hủy vào đối soát", async () => {
  await sepay(txn(12, 90_000,"WDLABC234 WDLZZZ999"));
  expect(receipts.get("sepay:12")?.issue).toBe("Nhiều mã đơn");
  store.orders.get("o1")!.status="CANCELLED";
  await sepay(txn(13,90_000,"WDLABC234"));
  expect(store.orders.get("o1")!.paidAmount).toBeNull();
  expect(receipts.get("sepay:13")?.issue).toBe("Đơn đã hủy");
  store.orders.get("o1")!.status="PENDING";
  await sepay(txn(14,90_000,"WDLABC234"));
  expect(receipts.get("sepay:14")?.issue).toMatch(/Dư/);
});

it("thiếu ID hoặc tài khoản, số tiền lẻ không tự cấp quyền",async()=>{
  const valid=txn(15,89_000,"WDLABC234");
  for(const field of [{id:null},{accountNumber:""},{transferAmount:88999.9}]) {
    expect((await sepay({...valid,...field})).status).toBe(400);
  }
  expect(receipts.size).toBe(0);
});

it("khoản đến sau hạn chỉ vào sổ đối soát", async () => {
  Object.assign(store.orders.get("o1")!, {createdAt:new Date(Date.now()-4*86400000)});
  await sepay(txn(20,89000,"WDLABC234"));
  expect(store.orders.get("o1")!.status).toBe("PENDING");
  expect(receipts.get("sepay:20")?.issue).toBe("Đơn hết hạn");
});
