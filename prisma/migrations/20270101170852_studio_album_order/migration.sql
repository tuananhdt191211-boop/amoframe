-- AlterTable
ALTER TABLE "StudioAlbum" ADD COLUMN     "cameraShifts" JSONB,
ADD COLUMN     "photoOrder" TEXT NOT NULL DEFAULT 'NEW',
ADD COLUMN     "sections" JSONB;

-- AlterTable
ALTER TABLE "StudioMedia" ADD COLUMN     "isCover" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "sectionId" TEXT;
