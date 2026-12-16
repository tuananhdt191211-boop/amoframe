-- Admin v2: ẩn hồ sơ Studio vi phạm, theo dõi tiền trả lại cho thợ
ALTER TABLE "CreatorProfile" ADD COLUMN "adminHiddenAt" TIMESTAMP(3),
ADD COLUMN "adminNote" TEXT;

ALTER TABLE "StudioOrder" ADD COLUMN "payoutAt" TIMESTAMP(3),
ADD COLUMN "payoutNote" TEXT;

CREATE INDEX "StudioOrder_status_payoutAt_idx" ON "StudioOrder"("status", "payoutAt");
