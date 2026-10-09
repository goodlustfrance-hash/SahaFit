-- The bell for every member: notifications of coach/member/admin interactions (per recipient, with read state),
-- the admins' announcements with their push/e-mail sending progress, what each member read of them, and the
-- "news by e-mail" opt-in (off by default)

-- CreateEnum
CREATE TYPE "NotificationKind" AS ENUM ('program_invited', 'program_added', 'program_accepted', 'program_declined', 'program_reported', 'coach_blocked');

-- CreateEnum
CREATE TYPE "AnnouncementKind" AS ENUM ('feature', 'news', 'event');

-- CreateEnum
CREATE TYPE "AnnouncementStatus" AS ENUM ('draft', 'published', 'unpublished');

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "newsEmailOptIn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "newsEmailOptInAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "NotificationKind" NOT NULL,
    "actorId" TEXT,
    "subjectId" TEXT,
    "programId" TEXT,
    "data" JSONB NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" TEXT NOT NULL,
    "kind" "AnnouncementKind" NOT NULL,
    "status" "AnnouncementStatus" NOT NULL DEFAULT 'draft',
    "content" JSONB NOT NULL,
    "linkUrl" TEXT,
    "imageUrl" TEXT,
    "eventAt" TIMESTAMP(3),
    "eventPlace" TEXT,
    "publishedAt" TIMESTAMP(3),
    "authorId" TEXT,
    "pushRequestedAt" TIMESTAMP(3),
    "pushCursor" TEXT,
    "pushSentCount" INTEGER NOT NULL DEFAULT 0,
    "pushSentAt" TIMESTAMP(3),
    "emailRequestedAt" TIMESTAMP(3),
    "emailCursor" TEXT,
    "emailSentCount" INTEGER NOT NULL DEFAULT 0,
    "emailFailedCount" INTEGER NOT NULL DEFAULT 0,
    "emailSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement_read_states" (
    "userId" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "readIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "announcement_read_states_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE INDEX "notifications_userId_createdAt_idx" ON "notifications"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "notifications_userId_readAt_idx" ON "notifications"("userId", "readAt");

-- CreateIndex
CREATE INDEX "notifications_actorId_idx" ON "notifications"("actorId");

-- CreateIndex
CREATE INDEX "notifications_subjectId_idx" ON "notifications"("subjectId");

-- CreateIndex
CREATE INDEX "notifications_programId_idx" ON "notifications"("programId");

-- CreateIndex
CREATE INDEX "announcements_status_publishedAt_idx" ON "announcements"("status", "publishedAt");

-- CreateIndex
CREATE INDEX "user_newsEmailOptIn_id_idx" ON "user"("newsEmailOptIn", "id");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_programId_fkey" FOREIGN KEY ("programId") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_read_states" ADD CONSTRAINT "announcement_read_states_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

