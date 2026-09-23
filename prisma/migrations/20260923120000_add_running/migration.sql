-- CreateTable
CREATE TABLE "run_sessions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "mode" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "title" TEXT,
    "note" TEXT,
    "feeling" INTEGER,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "elapsedMs" DOUBLE PRECISION NOT NULL,
    "activeMs" DOUBLE PRECISION NOT NULL,
    "observedMs" DOUBLE PRECISION NOT NULL,
    "movingMs" DOUBLE PRECISION,
    "distanceM" DOUBLE PRECISION NOT NULL,
    "distanceSource" TEXT NOT NULL,
    "avgPaceSecPerKm" DOUBLE PRECISION,
    "activeKcal" DOUBLE PRECISION,
    "calorieStatus" TEXT NOT NULL,
    "weightKg" DOUBLE PRECISION,
    "steps" INTEGER,
    "stepSource" TEXT NOT NULL,
    "algorithmVersion" TEXT NOT NULL,
    "manualDistanceM" DOUBLE PRECISION,
    "config" JSONB NOT NULL,
    "summary" JSONB NOT NULL,
    "stepSamples" JSONB,
    "clientCreatedAt" TIMESTAMP(3) NOT NULL,
    "clientUpdatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "run_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "run_session_events" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "data" JSONB,

    CONSTRAINT "run_session_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "run_track_chunks" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "chunkIndex" INTEGER NOT NULL,
    "pointCount" INTEGER NOT NULL,
    "points" JSONB NOT NULL,

    CONSTRAINT "run_track_chunks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "run_sessions_userId_startedAt_idx" ON "run_sessions"("userId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "run_session_events_sessionId_seq_key" ON "run_session_events"("sessionId", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "run_track_chunks_sessionId_chunkIndex_key" ON "run_track_chunks"("sessionId", "chunkIndex");

-- AddForeignKey
ALTER TABLE "run_sessions" ADD CONSTRAINT "run_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "run_session_events" ADD CONSTRAINT "run_session_events_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "run_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "run_track_chunks" ADD CONSTRAINT "run_track_chunks_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "run_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
