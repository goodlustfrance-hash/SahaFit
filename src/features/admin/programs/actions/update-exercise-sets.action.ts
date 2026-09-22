"use server";

import { revalidatePath } from "next/cache";
import { WorkoutSetType, WorkoutSetUnit } from "@prisma/client";

import { assertCanEditProgramByExerciseId } from "../lib/program-permissions";

import { prisma } from "@/shared/lib/prisma";

interface SetData {
  id?: string;
  setIndex: number;
  types: WorkoutSetType[];
  valuesInt: number[];
  valuesSec: number[];
  units: WorkoutSetUnit[];
}

export async function updateExerciseSets(exerciseId: string, sets: SetData[]) {
  await assertCanEditProgramByExerciseId(exerciseId);

  try {
    // Utiliser une transaction pour s'assurer de la cohérence
    await prisma.$transaction(async (tx) => {
      // Supprimer tous les sets existants de cet exercice
      await tx.programSuggestedSet.deleteMany({
        where: {
          programSessionExerciseId: exerciseId,
        },
      });

      // Créer les nouveaux sets
      const setsToCreate = sets.map((set) => ({
        programSessionExerciseId: exerciseId,
        setIndex: set.setIndex,
        types: set.types,
        valuesInt: set.valuesInt,
        valuesSec: set.valuesSec,
        units: set.units,
      }));

      if (setsToCreate.length > 0) {
        await tx.programSuggestedSet.createMany({
          data: setsToCreate,
        });
      }
    });

    // Revalider les caches
    revalidatePath("/admin/programs");
    
    return { success: true };
  } catch (error) {
    console.error("Error updating exercise sets:", error);
    throw new Error("Erreur lors de la mise à jour des séries");
  }
}