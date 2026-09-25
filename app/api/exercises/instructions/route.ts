import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";

import { loadExerciseInstructions } from "@/entities/exercise/lib/exercise-i18n.server";
import { TRANSLATED_EXERCISE_LOCALES } from "@/entities/exercise/lib/exercise-i18n";

const querySchema = z.object({
  locale: z.enum(TRANSLATED_EXERCISE_LOCALES),
  name: z.string().trim().min(1).max(200),
});

/**
 * GET /api/exercises/instructions?locale=zh-CN&name=<English name>
 * Instruction steps of an exercise in Spanish, Portuguese, Russian, Chinese or Arabic (French and English are in the
 * exercise itself). Public data, cached by the browser and the CDN until the next deployment.
 * Answer: { steps: string[] | null } (null: not translated, show the English description).
 */
export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse({
    locale: request.nextUrl.searchParams.get("locale"),
    name: request.nextUrl.searchParams.get("name"),
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_PARAMETERS", message: "Expected locale (es, pt, ru, zh-CN, ar) and name" }, { status: 400 });
  }

  const steps = await loadExerciseInstructions(parsed.data.locale, parsed.data.name);
  return NextResponse.json(
    { steps },
    { headers: { "Cache-Control": "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400" } },
  );
}
