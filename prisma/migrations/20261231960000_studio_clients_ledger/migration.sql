-- AlterTable
ALTER TABLE "StudioAlbum" ADD COLUMN     "clientId" TEXT;

-- AlterTable
ALTER TABLE "StudioBooking" ADD COLUMN     "clientId" TEXT,
ADD COLUMN     "depositPaidAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "StudioContract" ADD COLUMN     "clientId" TEXT;

-- AlterTable
ALTER TABLE "StudioReview" ADD COLUMN     "clientId" TEXT;

-- CreateTable
CREATE TABLE "StudioClient" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "phoneKey" TEXT,
    "email" TEXT,
    "address" TEXT,
    "source" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudioClient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudioLedger" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "amountVnd" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "note" TEXT,
    "day" TEXT NOT NULL,
    "clientId" TEXT,
    "bookingId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudioLedger_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudioClient_profileId_name_idx" ON "StudioClient"("profileId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "StudioClient_profileId_phoneKey_key" ON "StudioClient"("profileId", "phoneKey");

-- CreateIndex
CREATE INDEX "StudioLedger_profileId_day_idx" ON "StudioLedger"("profileId", "day");

-- CreateIndex
CREATE INDEX "StudioLedger_bookingId_idx" ON "StudioLedger"("bookingId");

-- CreateIndex
CREATE INDEX "StudioBooking_clientId_idx" ON "StudioBooking"("clientId");

-- CreateIndex
CREATE INDEX "StudioContract_clientId_idx" ON "StudioContract"("clientId");

-- AddForeignKey
ALTER TABLE "StudioAlbum" ADD CONSTRAINT "StudioAlbum_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "StudioClient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioBooking" ADD CONSTRAINT "StudioBooking_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "StudioClient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioContract" ADD CONSTRAINT "StudioContract_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "StudioClient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioReview" ADD CONSTRAINT "StudioReview_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "StudioClient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioClient" ADD CONSTRAINT "StudioClient_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "CreatorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioLedger" ADD CONSTRAINT "StudioLedger_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "CreatorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioLedger" ADD CONSTRAINT "StudioLedger_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "StudioClient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioLedger" ADD CONSTRAINT "StudioLedger_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "StudioBooking"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Lịch đã đánh dấu nhận cọc từ trước: lấy lúc sửa gần nhất làm ngày nhận cọc (để Thu chi tính vào tháng)
UPDATE "StudioBooking" SET "depositPaidAt" = "updatedAt" WHERE "depositPaid" = true AND "depositPaidAt" IS NULL;
