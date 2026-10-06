import { ExerciseAttributeValueEnum } from "@prisma/client";

import { DEFAULT_PILATES_LEVEL, pilatesSlugsUpTo } from "./pilates-builder";

import type { Prisma } from "@prisma/client";
import type { PilatesLevel } from "@/features/pilates/model/pilates-moves";
import type { BuilderDiscipline } from "./pilates-builder";

export interface BuilderScope {
  equipment: ExerciseAttributeValueEnum[];
  discipline?: BuilderDiscipline;
  pilatesLevel?: PilatesLevel;
}

/**
 * The exercises the builder may give, besides the muscle: with equipment, the exercises done with one of the chosen
 * pieces of equipment, stretches left out; in Pilates mode, SahaFit's mat moves of the member's level and below (the
 * stretches of the method, such as the Saw or the Mermaid, are part of a class). Coaches' own exercises never come.
 */
export function builderScope(
  { equipment, discipline, pilatesLevel }: BuilderScope,
  equipmentAttributeNameId: string,
): Prisma.ExerciseWhereInput[] {
  if (discipline === "pilates") {
    return [{ isCustom: false }, { slugEn: { in: pilatesSlugsUpTo(pilatesLevel ?? DEFAULT_PILATES_LEVEL) } }];
  }
  return [
    { isCustom: false },
    { attributes: { some: { attributeNameId: equipmentAttributeNameId, attributeValue: { value: { in: equipment } } } } },
    { NOT: { attributes: { some: { attributeValue: { value: ExerciseAttributeValueEnum.STRETCHING } } } } },
  ];
}
