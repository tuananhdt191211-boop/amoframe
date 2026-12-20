-- CreateTable
CREATE TABLE "TemplateLike" (
    "templateId" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TemplateLike_pkey" PRIMARY KEY ("templateId","visitorId")
);

-- CreateIndex
CREATE INDEX "TemplateLike_templateId_idx" ON "TemplateLike"("templateId");

-- CreateIndex
CREATE INDEX "TemplateLike_createdAt_idx" ON "TemplateLike"("createdAt");
