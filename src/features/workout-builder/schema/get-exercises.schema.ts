import { z } from "zod";
import { ExerciseAttributeValueEnum } from "@prisma/client";

import { BUILDER_DISCIPLINES } from "../model/pilates-builder";

import { PILATES_LEVELS } from "@/features/pilates/model/pilates-moves";

/** The builder's mode (Pilates, or the usual one without it) and the member's Pilates level, sent with every request */
export const builderDisciplineFields = {
  discipline: z.enum(BUILDER_DISCIPLINES).nullish(),
  pilatesLevel: z.enum(PILATES_LEVELS).optional(),
};

export const getExercisesSchema = z
  .object({
    // No equipment in Pilates mode: a mat is enough
    equipment: z.array(z.nativeEnum(ExerciseAttributeValueEnum)).default([]),
    muscles: z.array(z.nativeEnum(ExerciseAttributeValueEnum)).min(1, "Au moins un muscle est requis"),
    limit: z.number().int().min(1).max(10).default(3),
    ...builderDisciplineFields,
  })
  .refine((input) => input.discipline === "pilates" || input.equipment.length > 0, {
    message: "Au moins un équipement est requis",
    path: ["equipment"],
  });

export type GetExercisesInput = z.infer<typeof getExercisesSchema>;
