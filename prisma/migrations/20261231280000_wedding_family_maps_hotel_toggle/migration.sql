-- AlterTable
ALTER TABLE "Wedding" ADD COLUMN "groomFamilyMapUrl" TEXT,
ADD COLUMN "brideFamilyMapUrl" TEXT,
ADD COLUMN "hotelShown" BOOLEAN NOT NULL DEFAULT true;
