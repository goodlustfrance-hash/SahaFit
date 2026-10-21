-- Anonymous totals of the website for the admin's "Parcours des membres": one count per day, event and label, and
-- nothing else (no identifier, no cookie, no link to an account). The code works without this table until the
-- migration is applied (node scripts/migrate-neon.mjs): the counters are then simply not kept.

-- CreateTable
CREATE TABLE "usage_counters" (
    "day" DATE NOT NULL,
    "event" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT '',
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "usage_counters_pkey" PRIMARY KEY ("day","event","label")
);
