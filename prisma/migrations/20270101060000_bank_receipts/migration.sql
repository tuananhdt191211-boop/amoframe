CREATE TABLE "BankReceipt" (
  "bankRef" TEXT PRIMARY KEY,
  "code" TEXT,
  "amount" INTEGER,
  "issue" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  "reviewedBy" TEXT,
  "resolution" TEXT
);
CREATE INDEX "BankReceipt_reviewedAt_createdAt_idx" ON "BankReceipt" ("reviewedAt", "createdAt");
CREATE INDEX "BankReceipt_code_idx" ON "BankReceipt" ("code");

-- Dữ liệu cũ chỉ có tổng nhận, không suy đoán số tiền từng lần chuyển.
INSERT INTO "BankReceipt" ("bankRef", "code", "createdAt")
SELECT "bankRef", "code", COALESCE("paidAt","createdAt") FROM "Order" WHERE "bankRef" IS NOT NULL
UNION ALL SELECT "bankRef", "code", COALESCE("paidAt","createdAt") FROM "LetterOrder" WHERE "bankRef" IS NOT NULL
UNION ALL SELECT "bankRef", "code", COALESCE("paidAt","createdAt") FROM "StudioOrder" WHERE "bankRef" IS NOT NULL
UNION ALL SELECT "bankRef", "code", COALESCE("paidAt","createdAt") FROM "StudioPlanOrder" WHERE "bankRef" IS NOT NULL
UNION ALL SELECT replace("key",'GAME_GEM_BANKREF:',''), "value", "updatedAt" FROM "Setting" WHERE "key" LIKE 'GAME_GEM_BANKREF:sepay:%'
ON CONFLICT DO NOTHING;
