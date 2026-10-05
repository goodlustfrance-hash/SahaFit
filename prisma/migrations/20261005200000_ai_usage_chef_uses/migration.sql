-- Chef IA uses of Premium members, counted per day against the allowance of the month
ALTER TABLE "ai_usage_days" ADD COLUMN "chefUses" INTEGER NOT NULL DEFAULT 0;
