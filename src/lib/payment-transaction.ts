import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";

export type PaymentTx = Prisma.TransactionClient;

// Dùng chung giao dịch với sổ SePay. Xác nhận tay tự mở giao dịch riêng.
export function paymentTransaction<T>(tx: PaymentTx | undefined, run: (client: PaymentTx) => Promise<T>) {
  return tx ? run(tx) : db.$transaction(run);
}
