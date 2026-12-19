-- AlterTable
ALTER TABLE "Wedding" ADD COLUMN "slideshowToken" TEXT,
ADD COLUMN "slideshowSeconds" INTEGER NOT NULL DEFAULT 7,
ADD COLUMN "slideshowWishes" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "slideshowQr" BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE UNIQUE INDEX "Wedding_slideshowToken_key" ON "Wedding"("slideshowToken");
