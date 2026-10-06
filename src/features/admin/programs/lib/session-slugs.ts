import { prisma } from "@/shared/lib/prisma";

const SLUG_FIELDS = ["slug", "slugEn", "slugEs", "slugPt", "slugRu", "slugZhCn"] as const;
type SlugField = (typeof SLUG_FIELDS)[number];
export type SessionSlugs = Record<SlugField, string>;

/**
 * Slugs that no other session of the program uses (a "-2", "-3"… is added when needed). Session pages are found by the
 * program slug and the session slug only, so the same slug in two weeks would open the first week's session.
 */
export async function uniqueSessionSlugs(programId: string, wanted: SessionSlugs, exceptSessionId?: string): Promise<SessionSlugs> {
  const result = {} as SessionSlugs;
  for (const field of SLUG_FIELDS) {
    const base = wanted[field];
    let slug = base;
    for (let counter = 2; ; counter++) {
      const taken = await prisma.programSession.findFirst({
        where: { week: { programId }, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}), [field]: slug },
        select: { id: true },
      });
      if (!taken) break;
      slug = `${base}-${counter}`;
    }
    result[field] = slug;
  }
  return result;
}
