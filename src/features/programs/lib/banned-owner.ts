import type { Prisma } from "@prisma/client";

import { notBannedWhere } from "@/features/admin/users/model/user-admin";

/**
 * The programs that may be shown to members, guests and link previews: SahaFit's catalogue (no owner) or a program
 * whose owner is not banned (App Store rule 1.2: a coach banned after a report stops reaching anyone). Applied when the
 * programs are read, their visibility untouched, so lifting the ban (or its end) brings them all back; the admin pages
 * do not use it. Meant for an `AND` list: its `OR` would replace the slug `OR` of the queries that have one.
 */
export function notBannedOwnerWhere(now: Date): Prisma.ProgramWhereInput {
  return { OR: [{ ownerId: null }, { owner: { is: notBannedWhere(now) } }] };
}
