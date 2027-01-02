-- CreateTable
CREATE TABLE "StudioFilm" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "approvedName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudioFilm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudioFilmVersion" (
    "id" TEXT NOT NULL,
    "filmId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "message" TEXT,
    "storageKey" TEXT,
    "posterKey" TEXT,
    "sizeBytes" INTEGER NOT NULL DEFAULT 0,
    "durationSec" INTEGER,
    "width" INTEGER,
    "height" INTEGER,
    "ready" BOOLEAN NOT NULL DEFAULT false,
    "sentAt" TIMESTAMP(3),
    "sentName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudioFilmVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudioFilmNote" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startSec" DOUBLE PRECISION NOT NULL,
    "endSec" DOUBLE PRECISION,
    "tag" TEXT,
    "body" TEXT NOT NULL,
    "reply" TEXT,
    "doneAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudioFilmNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StudioFilm_token_key" ON "StudioFilm"("token");

-- CreateIndex
CREATE INDEX "StudioFilm_profileId_updatedAt_idx" ON "StudioFilm"("profileId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "StudioFilmVersion_filmId_number_key" ON "StudioFilmVersion"("filmId", "number");

-- CreateIndex
CREATE INDEX "StudioFilmNote_versionId_startSec_idx" ON "StudioFilmNote"("versionId", "startSec");

-- AddForeignKey
ALTER TABLE "StudioFilm" ADD CONSTRAINT "StudioFilm_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "CreatorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioFilmVersion" ADD CONSTRAINT "StudioFilmVersion_filmId_fkey" FOREIGN KEY ("filmId") REFERENCES "StudioFilm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioFilmNote" ADD CONSTRAINT "StudioFilmNote_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "StudioFilmVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
