-- AlterTable
ALTER TABLE "CreatorProfile" ADD COLUMN     "editPresets" JSONB;

-- AlterTable
ALTER TABLE "StudioMedia" ADD COLUMN     "edit" JSONB,
ADD COLUMN     "editBaseKey" TEXT;
