"use server";

import { z } from "zod";
import { ExerciseAttributeNameEnum, ExerciseAttributeValueEnum } from "@prisma/client";

import { builderDisciplineFields } from "../schema/get-exercises.schema";
import { PILATES_ZONES, inTeachingOrder } from "../model/pilates-builder";
import { builderScope } from "../model/builder-scope";

import { prisma } from "@/shared/lib/prisma";
import { actionClient } from "@/shared/api/safe-actions";


const getExercisesByMuscleSchema = z.object({
  equipment: z.array(z.nativeEnum(ExerciseAttributeValueEnum)),
  ...builderDisciplineFields,
});

export const getExercisesByMuscleAction = actionClient
  .schema(getExercisesByMuscleSchema)
  .action(async ({ parsedInput }) => {
    const { discipline } = parsedInput;

    try {
      const [primaryMuscleAttributeName, equipmentAttributeName] = await Promise.all([
        prisma.exerciseAttributeName.findUnique({
          where: { name: ExerciseAttributeNameEnum.PRIMARY_MUSCLE },
        }),
        prisma.exerciseAttributeName.findUnique({
          where: { name: ExerciseAttributeNameEnum.EQUIPMENT },
        }),
      ]);

      if (!primaryMuscleAttributeName || !equipmentAttributeName) {
        throw new Error("Missing attributes in database");
      }
      // The chosen equipment, or the Pilates moves of the member's level
      const scope = builderScope(parsedInput, equipmentAttributeName.id);

      const muscleGroups: ExerciseAttributeValueEnum[] = discipline === "pilates" ? [...PILATES_ZONES] : [
        ExerciseAttributeValueEnum.CHEST,
        ExerciseAttributeValueEnum.BACK,
        ExerciseAttributeValueEnum.SHOULDERS,
        ExerciseAttributeValueEnum.BICEPS,
        ExerciseAttributeValueEnum.TRICEPS,
        ExerciseAttributeValueEnum.QUADRICEPS,
        ExerciseAttributeValueEnum.HAMSTRINGS,
        ExerciseAttributeValueEnum.GLUTES,
        ExerciseAttributeValueEnum.CALVES,
        ExerciseAttributeValueEnum.ABDOMINALS,
        ExerciseAttributeValueEnum.FOREARMS,
        ExerciseAttributeValueEnum.TRAPS,
        ExerciseAttributeValueEnum.LATS,
      ];

      const exercisesByMuscle = await Promise.all(
        muscleGroups.map(async (muscle) => {
          const exercises = await prisma.exercise.findMany({
            where: {
              AND: [
                ...scope,
                {
                  attributes: {
                    some: {
                      attributeNameId: primaryMuscleAttributeName.id,
                      attributeValue: {
                        value: muscle,
                      },
                    },
                  },
                },
              ],
            },
            include: {
              attributes: {
                include: {
                  attributeName: true,
                  attributeValue: true,
                },
              },
            },
            orderBy: {
              nameEn: "asc",
            },
          });

          return {
            muscle,
            // A Pilates zone lists its moves in the order they are taught, from the basics
            exercises: discipline === "pilates" ? inTeachingOrder(exercises) : exercises,
          };
        })
      );

      // Filter out muscle groups with no exercises
      return exercisesByMuscle.filter(group => group.exercises.length > 0);
    } catch (error) {
      console.error("Error fetching exercises by muscle:", error);
      throw new Error("Error fetching exercises by muscle");
    }
  });