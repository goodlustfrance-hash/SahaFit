-- AlterTable
ALTER TABLE "programs" ADD COLUMN "ownerId" TEXT;

-- CreateIndex
CREATE INDEX "programs_ownerId_idx" ON "programs"("ownerId");

-- AddForeignKey
ALTER TABLE "programs" ADD CONSTRAINT "programs_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
