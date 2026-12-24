-- CreateTable
CREATE TABLE "Photobook" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "designId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "nameA" TEXT NOT NULL,
    "nameB" TEXT NOT NULL,
    "since" TEXT NOT NULL,
    "letter" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "trackId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Photobook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhotobookPhoto" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "bookId" TEXT,
    "key" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhotobookPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Photobook_slug_key" ON "Photobook"("slug");

-- CreateIndex
CREATE INDEX "Photobook_userId_createdAt_idx" ON "Photobook"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Photobook_trackId_idx" ON "Photobook"("trackId");

-- CreateIndex
CREATE UNIQUE INDEX "PhotobookPhoto_key_key" ON "PhotobookPhoto"("key");

-- CreateIndex
CREATE INDEX "PhotobookPhoto_bookId_idx" ON "PhotobookPhoto"("bookId");

-- CreateIndex
CREATE INDEX "PhotobookPhoto_ownerId_bookId_createdAt_idx" ON "PhotobookPhoto"("ownerId", "bookId", "createdAt");

-- AddForeignKey
ALTER TABLE "Photobook" ADD CONSTRAINT "Photobook_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Photobook" ADD CONSTRAINT "Photobook_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "Track"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhotobookPhoto" ADD CONSTRAINT "PhotobookPhoto_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhotobookPhoto" ADD CONSTRAINT "PhotobookPhoto_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Photobook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

