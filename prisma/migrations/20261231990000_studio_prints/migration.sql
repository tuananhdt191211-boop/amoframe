-- AlterTable
ALTER TABLE "CreatorProfile" ADD COLUMN     "printNote" TEXT,
ADD COLUMN     "printPickup" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "printShipVnd" INTEGER;

-- AlterTable
ALTER TABLE "StudioAlbum" ADD COLUMN     "allowPrints" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "StudioPrintProduct" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "size" TEXT,
    "priceVnd" INTEGER NOT NULL,
    "minPhotos" INTEGER NOT NULL DEFAULT 1,
    "maxPhotos" INTEGER NOT NULL DEFAULT 1,
    "note" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudioPrintProduct_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudioPrintOrder" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "albumId" TEXT,
    "clientId" TEXT,
    "visitorId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "delivery" TEXT NOT NULL,
    "address" TEXT,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "subtotalVnd" INTEGER NOT NULL,
    "shipVnd" INTEGER NOT NULL DEFAULT 0,
    "totalVnd" INTEGER NOT NULL,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudioPrintOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudioPrintItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "productId" TEXT,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unitPriceVnd" INTEGER NOT NULL,
    "qty" INTEGER NOT NULL,
    "mediaIds" TEXT[],
    "fileNames" TEXT[],
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "StudioPrintItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudioPrintProduct_profileId_sortOrder_idx" ON "StudioPrintProduct"("profileId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "StudioPrintOrder_code_key" ON "StudioPrintOrder"("code");

-- CreateIndex
CREATE UNIQUE INDEX "StudioPrintOrder_token_key" ON "StudioPrintOrder"("token");

-- CreateIndex
CREATE INDEX "StudioPrintOrder_profileId_createdAt_idx" ON "StudioPrintOrder"("profileId", "createdAt");

-- CreateIndex
CREATE INDEX "StudioPrintOrder_albumId_visitorId_idx" ON "StudioPrintOrder"("albumId", "visitorId");

-- CreateIndex
CREATE INDEX "StudioPrintItem_orderId_idx" ON "StudioPrintItem"("orderId");

-- AddForeignKey
ALTER TABLE "StudioPrintProduct" ADD CONSTRAINT "StudioPrintProduct_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "CreatorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioPrintOrder" ADD CONSTRAINT "StudioPrintOrder_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "CreatorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioPrintOrder" ADD CONSTRAINT "StudioPrintOrder_albumId_fkey" FOREIGN KEY ("albumId") REFERENCES "StudioAlbum"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioPrintOrder" ADD CONSTRAINT "StudioPrintOrder_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "StudioClient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioPrintItem" ADD CONSTRAINT "StudioPrintItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "StudioPrintOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioPrintItem" ADD CONSTRAINT "StudioPrintItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "StudioPrintProduct"("id") ON DELETE SET NULL ON UPDATE CASCADE;

