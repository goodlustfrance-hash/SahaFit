import type { ProgramLevel } from "@prisma/client";

/**
 * A program that needs Premium: in the SahaFit catalogue (no owner), every level above beginner. The rule the gates
 * apply (server/program-access.server.ts), and what the badges and the stored isPremium flag show.
 */
export const isPremiumProgram = (program: { ownerId: string | null; level: ProgramLevel }) =>
  program.ownerId === null && program.level !== "BEGINNER";
