-- CreateTable
CREATE TABLE "GameFarm" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "plotCount" INTEGER NOT NULL DEFAULT 6,
    "plots" JSONB NOT NULL DEFAULT '[]',
    "barn" JSONB NOT NULL DEFAULT '{}',
    "animals" JSONB NOT NULL DEFAULT '[]',
    "hasDog" BOOLEAN NOT NULL DEFAULT false,
    "dogFedUntil" TIMESTAMP(3),
    "log" JSONB NOT NULL DEFAULT '[]',
    "stats" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GameFarm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameFarmVisit" (
    "id" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "hostId" TEXT NOT NULL,
    "dayKey" TEXT NOT NULL,
    "helps" INTEGER NOT NULL DEFAULT 0,
    "steals" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "GameFarmVisit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GameFarm_restaurantId_key" ON "GameFarm"("restaurantId");

-- CreateIndex
CREATE INDEX "GameFarmVisit_visitorId_dayKey_idx" ON "GameFarmVisit"("visitorId", "dayKey");

-- CreateIndex
CREATE UNIQUE INDEX "GameFarmVisit_visitorId_hostId_dayKey_key" ON "GameFarmVisit"("visitorId", "hostId", "dayKey");

-- AddForeignKey
ALTER TABLE "GameFarm" ADD CONSTRAINT "GameFarm_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "GameRestaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

