-- CreateTable
CREATE TABLE "program_invitations" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "coachId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "program_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "program_invitations_email_idx" ON "program_invitations"("email");

-- CreateIndex
CREATE UNIQUE INDEX "program_invitations_email_programId_key" ON "program_invitations"("email", "programId");

-- AddForeignKey
ALTER TABLE "program_invitations" ADD CONSTRAINT "program_invitations_programId_fkey" FOREIGN KEY ("programId") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_invitations" ADD CONSTRAINT "program_invitations_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

