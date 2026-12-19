-- Cộng đồng: video trong bài (tối đa 1 mỗi bài)
CREATE TABLE "FeedVideo" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "postId" TEXT,
    "profileId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "posterKey" TEXT,
    "sizeBytes" INTEGER NOT NULL DEFAULT 0,
    "durationSec" INTEGER,
    "width" INTEGER,
    "height" INTEGER,
    "ready" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedVideo_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FeedVideo_postId_key" ON "FeedVideo"("postId");
CREATE INDEX "FeedVideo_ownerId_postId_idx" ON "FeedVideo"("ownerId", "postId");

ALTER TABLE "FeedVideo" ADD CONSTRAINT "FeedVideo_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FeedVideo" ADD CONSTRAINT "FeedVideo_postId_fkey" FOREIGN KEY ("postId") REFERENCES "FeedPost"("id") ON DELETE SET NULL ON UPDATE CASCADE;
