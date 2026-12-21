-- AlterTable
ALTER TABLE "StudioMedia" ADD COLUMN     "beforeBytes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "beforeKey" TEXT;

-- CreateTable
CREATE TABLE "StudioReview" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "clientName" TEXT NOT NULL,
    "albumId" TEXT,
    "rating" INTEGER,
    "body" TEXT,
    "submittedAt" TIMESTAMP(3),
    "hiddenAt" TIMESTAMP(3),
    "reply" TEXT,
    "repliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudioReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StudioReview_token_key" ON "StudioReview"("token");

-- CreateIndex
CREATE INDEX "StudioReview_profileId_submittedAt_idx" ON "StudioReview"("profileId", "submittedAt");

-- CreateIndex
CREATE INDEX "StudioReview_albumId_idx" ON "StudioReview"("albumId");

-- AddForeignKey
ALTER TABLE "StudioReview" ADD CONSTRAINT "StudioReview_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "CreatorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioReview" ADD CONSTRAINT "StudioReview_albumId_fkey" FOREIGN KEY ("albumId") REFERENCES "StudioAlbum"("id") ON DELETE SET NULL ON UPDATE CASCADE;

