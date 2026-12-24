-- AlterTable
ALTER TABLE "LetterCard" ADD COLUMN     "music" TEXT,
ADD COLUMN     "paidAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "LetterOrder" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "letterId" TEXT,
    "amount" INTEGER NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "paidAmount" INTEGER,
    "paidAt" TIMESTAMP(3),
    "bankRef" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LetterOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LetterOrder_code_key" ON "LetterOrder"("code");

-- CreateIndex
CREATE UNIQUE INDEX "LetterOrder_bankRef_key" ON "LetterOrder"("bankRef");

-- CreateIndex
CREATE INDEX "LetterOrder_userId_idx" ON "LetterOrder"("userId");

-- CreateIndex
CREATE INDEX "LetterOrder_letterId_idx" ON "LetterOrder"("letterId");

-- CreateIndex
CREATE INDEX "LetterOrder_status_createdAt_idx" ON "LetterOrder"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "LetterOrder" ADD CONSTRAINT "LetterOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LetterOrder" ADD CONSTRAINT "LetterOrder_letterId_fkey" FOREIGN KEY ("letterId") REFERENCES "LetterCard"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Thư đã lưu trước khi thu tiền: link giữ nguyên, không phải trả
UPDATE "LetterCard" SET "paidAt" = "createdAt";
