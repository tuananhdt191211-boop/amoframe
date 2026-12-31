import { expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { newOrderCode } from "@/lib/payments";
import { POST } from "@/app/api/thanh-toan/sepay/route";

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/lib/settings", () => ({
  getSettings: async () => ({
    PAYMENT_BANK_BIN: "970436",
    PAYMENT_ACCOUNT_NO: "0123456789",
    PAYMENT_ACCOUNT_NAME: "Test",
    SEPAY_API_KEY: "test-only",
  }),
}));

it.skipIf(process.env.TEST_LOCAL_POSTGRES !== "1")("PostgreSQL cộng đúng các khoản đồng thời và chỉ ghi một lần cho mỗi ID", async () => {
  const url = new URL(process.env.DATABASE_URL!);
  if (!["localhost", "127.0.0.1"].includes(url.hostname)) throw Error("Chỉ dùng DB kiểm thử cục bộ");
  const uid = randomUUID();
  const code = newOrderCode();
  const user = await db.user.create({ data: { name: "Test", email: uid + "@example.test" } });
  try {
    const wedding = await db.wedding.create({
      data: {
        ownerId: user.id,
        slug: uid,
        templateId: "test",
        groomName: "An",
        brideName: "Bình",
        venueAddress: "Test",
        venueName: "Test",
        eventDate: new Date(),
      },
    });
    await db.order.create({ data: { weddingId: wedding.id, userId: user.id, code, amount: 90000 } });
    const send = (n: number) =>
      POST(
        new Request("http://localhost/", {
          method: "POST",
          headers: { authorization: "Apikey test-only" },
          body: JSON.stringify({ id: uid + n, accountNumber: "0123456789", transferType: "in", transferAmount: 30000, content: code }),
        }),
      );
    await Promise.all([1, 2, 1, 2].map(send));
    expect(await db.order.findUnique({ where: { code } })).toMatchObject({ paidAmount: 60000, status: "PENDING" });
    await Promise.all([3, 3].map(send));
    expect(await db.order.findUnique({ where: { code } })).toMatchObject({ paidAmount: 90000, status: "PAID" });
    expect(await db.wedding.findUnique({ where: { id: wedding.id } })).toMatchObject({ plan: "PREMIUM" });
    expect(await db.bankReceipt.count({ where: { code } })).toBe(3);
  } finally {
    await db.bankReceipt.deleteMany({ where: { bankRef: { startsWith: "sepay:" + uid } } });
    await db.user.delete({ where: { id: user.id } });
    await db.$disconnect();
  }
});
