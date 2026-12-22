-- AlterTable
ALTER TABLE "User" ADD COLUMN     "planDate" TEXT;

-- CreateTable
CREATE TABLE "PlanTask" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "phase" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "doneAt" TIMESTAMP(3),
    "dueOn" TEXT,
    "customDue" BOOLEAN NOT NULL DEFAULT false,
    "who" TEXT NOT NULL DEFAULT 'both',
    "note" TEXT,
    "key" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlanTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlanTask_userId_sortOrder_idx" ON "PlanTask"("userId", "sortOrder");

-- AddForeignKey
ALTER TABLE "PlanTask" ADD CONSTRAINT "PlanTask_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

