-- Studio: tải video lên kho (provider "upload")
ALTER TABLE "StudioAlbumVideo" ADD COLUMN "storageKey" TEXT,
ADD COLUMN "posterKey" TEXT,
ADD COLUMN "sizeBytes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "durationSec" INTEGER,
ADD COLUMN "width" INTEGER,
ADD COLUMN "height" INTEGER,
ADD COLUMN "ready" BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX "StudioAlbumVideo_provider_createdAt_idx" ON "StudioAlbumVideo"("provider", "createdAt");
