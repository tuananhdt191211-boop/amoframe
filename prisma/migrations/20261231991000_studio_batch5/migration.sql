-- AlterTable
ALTER TABLE "CreatorProfile" ADD COLUMN     "bookingChecklist" TEXT,
ADD COLUMN     "watermarkOpacity" INTEGER NOT NULL DEFAULT 100,
ADD COLUMN     "watermarkPosition" TEXT NOT NULL DEFAULT 'se',
ADD COLUMN     "watermarkScale" INTEGER NOT NULL DEFAULT 22;

-- AlterTable
ALTER TABLE "StudioAlbum" ADD COLUMN     "expiresAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "StudioBooking" ADD COLUMN     "clientConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "clientEmail" TEXT,
ADD COLUMN     "rescheduleAt" TIMESTAMP(3),
ADD COLUMN     "rescheduleNote" TEXT,
ADD COLUMN     "token" TEXT;

-- CreateIndex
CREATE INDEX "StudioAlbum_expiresAt_idx" ON "StudioAlbum"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "StudioBooking_token_key" ON "StudioBooking"("token");

