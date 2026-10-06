"use server";

import { ExerciseAttributeNameEnum } from "@prisma/client";

import { getExercisesSchema } from "../schema/get-exercises.schema";
import { inTeachingOrder } from "../model/pilates-builder";
import { builderScope } from "../model/builder-scope";

import { prisma } from "@/shared/lib/prisma";
import { actionClient } from "@/shared/api/safe-actions";


// Utility function to shuffle an array (Fisher-Yates shuffle)
function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export const getExercisesAction = actionClient.schema(getExercisesSchema).action(async ({ parsedInput }) => {
  const { muscles, limit, discipline } = parsedInput;

  try {
    // First, get the attribute name IDs once
    const [primaryMuscleAttributeName, secondaryMuscleAttributeName, equipmentAttributeName] = await Promise.all([
      prisma.exerciseAttributeName.findUnique({
        where: { name: ExerciseAttributeNameEnum.PRIMARY_MUSCLE },
      }),
      prisma.exerciseAttributeName.findUnique({
        where: { name: ExerciseAttributeNameEnum.SECONDARY_MUSCLE },
      }),
      prisma.exerciseAttributeName.findUnique({
        where: { name: ExerciseAttributeNameEnum.EQUIPMENT },
      }),
    ]);

    if (!primaryMuscleAttributeName || !secondaryMuscleAttributeName || !equipmentAttributeName) {
      throw new Error("Missing attributes in database");
    }
    // Equipment (stretches left out), or the Pilates moves of the member's level
    const scope = builderScope(parsedInput, equipmentAttributeName.id);

    // Get the exercises of each selected muscle (Hybrid Algorithm), then pick among them below
    const pools = await Promise.all(
      muscles.map(async (muscle) => {
        const MINIMUM_THRESHOLD = 20;
        const TARGET_POOL_SIZE = Math.max(limit * 4, 30); // Larger pool for better randomization

        // Step 1: Get exercises where muscle is PRIMARY
        const primaryExercises = await prisma.exercise.findMany({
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
          take: TARGET_POOL_SIZE,
        });

        let allExercises = [...primaryExercises];

        // Step 2: If we don't have enough exercises, add SECONDARY muscle exercises
        if (allExercises.length < MINIMUM_THRESHOLD) {
          const secondaryExercises = await prisma.exercise.findMany({
            where: {
              AND: [
                ...scope,
                {
                  attributes: {
                    some: {
                      attributeNameId: secondaryMuscleAttributeName.id,
                      attributeValue: {
                        value: muscle,
                      },
                    },
                  },
                },
                // Exclude exercises already found as primary
                {
                  id: {
                    notIn: primaryExercises.map((ex) => ex.id),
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
            take: TARGET_POOL_SIZE - primaryExercises.length,
          });

          allExercises = [...allExercises, ...secondaryExercises];
        }

        const secondaryExercises = allExercises.filter((ex) => !primaryExercises.some((primary) => primary.id === ex.id));
        return { muscle, primaryExercises, secondaryExercises };
      }),
    );

    // One exercise once per workout: the muscles pick in turn, each one among the exercises the previous ones did not
    // take (Pilates moves work several zones: without this, a zone would lose its moves to the one before it)
    const seen = new Set<string>();
    const filteredResults = pools
      .map(({ muscle, primaryExercises, secondaryExercises }) => {
        // Step 3: Weighted randomization (favor primary muscle exercises)
        const shuffledPrimary = shuffleArray(primaryExercises.filter((ex) => !seen.has(ex.id)));
        const shuffledSecondary = shuffleArray(secondaryExercises.filter((ex) => !seen.has(ex.id)));

        // Step 4: Create final selection with weighted distribution
        const selectedExercises = [];
        const primaryRatio = 0.7; // 70% primary muscles when possible
        const targetPrimary = Math.ceil(limit * primaryRatio);
        const targetSecondary = limit - targetPrimary;

        // Add primary muscle exercises first
        selectedExercises.push(...shuffledPrimary.slice(0, Math.min(targetPrimary, shuffledPrimary.length)));

        // Fill remaining slots with secondary or more primary exercises
        const remainingSlots = limit - selectedExercises.length;
        if (remainingSlots > 0) {
          if (shuffledSecondary.length > 0) {
            selectedExercises.push(...shuffledSecondary.slice(0, Math.min(targetSecondary, shuffledSecondary.length)));
          }

          // If still need more exercises, add more primary ones
          const stillNeedMore = limit - selectedExercises.length;
          if (stillNeedMore > 0 && shuffledPrimary.length > targetPrimary) {
            selectedExercises.push(...shuffledPrimary.slice(targetPrimary, targetPrimary + stillNeedMore));
          }
        }

        // Final shuffle to avoid predictable patterns; a Pilates workout follows the order of a class instead
        const shuffled = shuffleArray(selectedExercises).slice(0, limit);
        const exercises = discipline === "pilates" ? inTeachingOrder(shuffled) : shuffled;
        exercises.forEach((exercise) => seen.add(exercise.id));
        return { muscle, exercises };
      })
      // The muscles that have no exercises are left out
      .filter((group) => group.exercises.length > 0);

    return filteredResults;
  } catch (error) {
    console.error("Error fetching exercises:", error);
    throw new Error("Error fetching exercises");
  }
});
