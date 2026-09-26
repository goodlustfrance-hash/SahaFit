-- CreateTable
CREATE TABLE "fridge_usage" (
    "userId" TEXT NOT NULL,
    "analyses" INTEGER NOT NULL DEFAULT 0,
    "menus" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fridge_usage_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "fridge_usage" ADD CONSTRAINT "fridge_usage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
