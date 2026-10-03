-- CreateTable
CREATE TABLE "coach_blocks" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "coachId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coach_blocks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "coach_blocks_coachId_idx" ON "coach_blocks"("coachId");

-- CreateIndex
CREATE UNIQUE INDEX "coach_blocks_memberId_coachId_key" ON "coach_blocks"("memberId", "coachId");

-- AddForeignKey
ALTER TABLE "coach_blocks" ADD CONSTRAINT "coach_blocks_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coach_blocks" ADD CONSTRAINT "coach_blocks_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
