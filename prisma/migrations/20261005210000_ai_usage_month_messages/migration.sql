-- Coach IA messages taken from the Premium allowance of the month: the free ones sent earlier no longer count in it
ALTER TABLE "ai_usage_days" ADD COLUMN "monthMessages" INTEGER NOT NULL DEFAULT 0;
