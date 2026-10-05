-- Exercises a coach creates for their programs, out of the SahaFit library
ALTER TABLE "exercises" ADD COLUMN "isCustom" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "exercises" ADD COLUMN "ownerId" TEXT;
CREATE INDEX "exercises_ownerId_idx" ON "exercises"("ownerId");
ALTER TABLE "exercises" ADD CONSTRAINT "exercises_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The program owner's own video and photo for an exercise of their program
ALTER TABLE "program_session_exercises" ADD COLUMN "videoUrl" TEXT;
ALTER TABLE "program_session_exercises" ADD COLUMN "imageUrl" TEXT;

-- AI credits: the balance of each member and the purchases that filled it
ALTER TABLE "user" ADD COLUMN "aiCredits" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "ai_credit_purchases" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "pack" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "amountCents" INTEGER,
    "currency" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_credit_purchases_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ai_credit_purchases_externalId_key" ON "ai_credit_purchases"("externalId");
CREATE INDEX "ai_credit_purchases_userId_idx" ON "ai_credit_purchases"("userId");
ALTER TABLE "ai_credit_purchases" ADD CONSTRAINT "ai_credit_purchases_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
