-- Sổ tiền mừng cưới của tài khoản
CREATE TABLE "GiftEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "amount" INTEGER NOT NULL DEFAULT 0,
    "side" TEXT NOT NULL DEFAULT 'both',
    "group" TEXT,
    "method" TEXT NOT NULL DEFAULT 'cash',
    "note" TEXT,
    "returned" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GiftEntry_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "GiftEntry_userId_createdAt_idx" ON "GiftEntry"("userId", "createdAt");

ALTER TABLE "GiftEntry" ADD CONSTRAINT "GiftEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
