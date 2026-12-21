-- AlterTable
ALTER TABLE "StudioMedia" ADD COLUMN     "downloadCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "StudioPackage" ADD COLUMN     "showPublic" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "StudioDownload" (
    "id" TEXT NOT NULL,
    "albumId" TEXT NOT NULL,
    "mediaId" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudioDownload_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudioDownload_albumId_createdAt_idx" ON "StudioDownload"("albumId", "createdAt");

-- CreateIndex
CREATE INDEX "StudioDownload_createdAt_idx" ON "StudioDownload"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "StudioDownload_mediaId_visitorId_day_key" ON "StudioDownload"("mediaId", "visitorId", "day");

-- AddForeignKey
ALTER TABLE "StudioDownload" ADD CONSTRAINT "StudioDownload_albumId_fkey" FOREIGN KEY ("albumId") REFERENCES "StudioAlbum"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioDownload" ADD CONSTRAINT "StudioDownload_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "StudioMedia"("id") ON DELETE CASCADE ON UPDATE CASCADE;

