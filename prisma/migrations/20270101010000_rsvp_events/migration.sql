-- AlterTable
ALTER TABLE "Wedding" ADD COLUMN     "rsvpUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Rsvp" ADD COLUMN     "events" TEXT[] DEFAULT ARRAY[]::TEXT[];
