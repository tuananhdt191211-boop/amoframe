import { beforeEach, describe, expect, it, vi } from "vitest";

/** Tiền thư tay: webhook SePay thật trên db giả trong bộ nhớ */
type Row = { id: string; code: string; amount: number; status: string; paidAmount: number | null; paidAt: Date | null; bankRef: string | null; note: string | null; letter: { id: string; slug: string; paidAt: Date | null } | null };
const receipts = vi.hoisted(() => new Map<string, {bankRef:string; issue?:string}>());
const store = vi.hoisted(() => ({ orders: [] as Row[], tags: [] as string[], lib: [] as string[] }));

vi.mock("next/cache", () => ({ revalidateTag: (t: string) => store.tags.push(t), cacheTag: () => {}, cacheLife: () => {}, updateTag: () => {} }));
vi.mock("@/lib/db", () => {
  const letterOrder = {
    findUnique: async ({ where }: { where: Partial<Row> }) => store.orders.find((o) => (where.id ? o.id === where.id : where.code ? o.code === where.code : o.bankRef === where.bankRef)) ?? null,
    updateMany: async ({ where, data }: { where: { id: string }; data: Partial<Row> }) => {
      const o = store.orders.find((x) => x.id === where.id && x.status !== "PAID");
      if (o) Object.assign(o, data);
      return { count: o ? 1 : 0 };
    },
  };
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
    letterOrder,
    letterCard: { update: async ({ where, data }: { where: { id: string }; data: { paidAt: Date } }) => Object.assign(store.orders.find((o) => o.letter?.id === where.id)!.letter!, data) },
    order: { findUnique: async () => null },
    setting: { findMany: async () => [{ key: "SEPAY_API_KEY", value: "khoa" },{key:"PAYMENT_BANK_BIN",value:"970436"},{key:"PAYMENT_ACCOUNT_NO",value:"0123456789"},{key:"PAYMENT_ACCOUNT_NAME",value:"Test"}] },
    track: { findFirst: async ({ where }: { where: { id: string } }) => (store.lib.includes(where.id) ? { id: where.id } : null) },
    $transaction: async (f: (tx: unknown) => unknown) => f(db),
  };
  return { db };
});

import { POST } from "@/app/api/thanh-toan/sepay/route";
import { cleanMusic } from "@/lib/letter-cards";
import { findLetterOrderCode, newLetterOrderCode } from "@/lib/letter-orders";
import { DEFAULT_LETTER_PRICE, letterPriceError, parseLetterPrice } from "@/lib/letter-price";

const send = async (id: number, amount: number, content: string) => {
  const r = await POST(new Request("http://x/", { method: "POST", headers: { authorization: "Apikey khoa" }, body: JSON.stringify({ id, accountNumber:"0123456789", transferType: "in", transferAmount: amount, content }) }));
  return ((await r.json()) as { message: string }).message;
};

beforeEach(() => {
  receipts.clear();
  store.tags = [];
  store.orders = [{ id: "o1", code: "WDTABC234", amount: 8_000, status: "PENDING", paidAmount: null, paidAt: null, bankRef: null, note: null, letter: { id: "l1", slug: "thu", paidAt: null } }];
});

describe("tiền thư tay", () => {
  it("đủ tiền thì mở link và làm mới cache lá thư", async () => {
    expect(await send(1, 8_000, "CK wdt abc234 cam on")).toBe("đã mở link thư tay");
    expect(store.orders[0]).toMatchObject({ status: "PAID", paidAmount: 8_000, bankRef: "sepay:1" });
    expect(store.orders[0].letter!.paidAt).toBeInstanceOf(Date);
    expect(store.tags).toEqual(["letter:thu"]);
  });
  it("chuyển thiếu thì chưa mở, cộng dồn đủ mới mở; webhook gửi lặp không tính lại", async () => {
    expect(await send(1, 5_000, "WDTABC234")).toBe("đã ghi nhận, chưa đủ tiền");
    expect(store.orders[0].letter!.paidAt).toBeNull();
    expect(await send(1, 5_000, "WDTABC234")).toBe("đã ghi nhận trước đó");
    expect(await send(2, 3_000, "WDTABC234")).toBe("đã mở link thư tay");
    expect(await send(3, 8_000, "WDTABC234")).toBe("đơn đã thanh toán");
    expect(store.orders[0].paidAmount).toBe(8_000);
  });
  it("thư đã xóa: tiền vẫn được ghi", async () => {
    store.orders[0].letter = null;
    await send(1, 8_000, "WDTABC234");
    expect(store.orders[0].status).toBe("PAID");
  });
  it("mã đơn riêng, tìm được khi ngân hàng chèn dấu cách", () => {
    expect(newLetterOrderCode()).toMatch(/^WDT[A-Z2-9]{6}$/);
    expect(findLetterOrderCode("MBVCB wdt-abc 234")).toBe("WDTABC234");
    expect(findLetterOrderCode("WDLABC234")).toBeNull();
  });
});

describe("giá thư tay", () => {
  it("trống hoặc hỏng về giá gốc, 0 là miễn phí", () => {
    expect(DEFAULT_LETTER_PRICE).toBe(8_000);
    expect(["", "abc", "500", "8500"].map(parseLetterPrice)).toEqual([8_000, 8_000, 8_000, 8_000]);
    expect(parseLetterPrice("0")).toBe(0);
    expect(parseLetterPrice("12000")).toBe(12_000);
    expect(letterPriceError(-1000)).toBeTruthy();
  });
});

describe("chọn nhạc", () => {
  it("chỉ nhận bài có sẵn, bài trong kho chung hoặc tắt nhạc", async () => {
    store.lib = ["t9"];
    expect(await Promise.all(["off", "t:canon", "t:la", "k:t9", "k:khac", "x", 5].map(cleanMusic))).toEqual(["off", "t:canon", null, "k:t9", null, null, null]);
  });
});
