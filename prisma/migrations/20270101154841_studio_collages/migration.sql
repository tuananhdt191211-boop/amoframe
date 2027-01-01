-- CreateTable
CREATE TABLE "StudioCollage" (
    "id" TEXT NOT NULL,
    "albumId" TEXT NOT NULL,
    "design" JSONB NOT NULL,
    "hiddenAt" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudioCollage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudioCollage_albumId_sortOrder_idx" ON "StudioCollage"("albumId", "sortOrder");

-- AddForeignKey
ALTER TABLE "StudioCollage" ADD CONSTRAINT "StudioCollage_albumId_fkey" FOREIGN KEY ("albumId") REFERENCES "StudioAlbum"("id") ON DELETE CASCADE ON UPDATE CASCADE;
