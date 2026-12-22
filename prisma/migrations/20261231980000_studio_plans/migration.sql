-- CreateEnum
CREATE TYPE "StudioPlan" AS ENUM ('PRO', 'MAX');

-- AlterTable
ALTER TABLE "CreatorProfile" ADD COLUMN     "studioPlan" "StudioPlan",
ADD COLUMN     "studioPlanUntil" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "StudioPlanOrder" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "plan" "StudioPlan" NOT NULL,
    "months" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "paidAmount" INTEGER,
    "paidAt" TIMESTAMP(3),
    "bankRef" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudioPlanOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StudioPlanOrder_code_key" ON "StudioPlanOrder"("code");

-- CreateIndex
CREATE UNIQUE INDEX "StudioPlanOrder_bankRef_key" ON "StudioPlanOrder"("bankRef");

-- CreateIndex
CREATE INDEX "StudioPlanOrder_profileId_idx" ON "StudioPlanOrder"("profileId");

-- CreateIndex
CREATE INDEX "StudioPlanOrder_status_createdAt_idx" ON "StudioPlanOrder"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "StudioPlanOrder" ADD CONSTRAINT "StudioPlanOrder_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "CreatorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
