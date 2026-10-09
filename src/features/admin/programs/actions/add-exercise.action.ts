"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { WorkoutSetType, WorkoutSetUnit } from "@prisma/client";

import { ExerciseWithAttributes } from "../types/program.types";
import { assertCanEditProgramBySessionId, rejectsOwnerText } from "../lib/program-permissions";

import { prisma } from "@/shared/lib/prisma";
import { OBJECTIONABLE_TEXT_REJECTION } from "@/features/coach/model/objectionable-text-messages";
import { auth } from "@/features/auth/lib/better-auth";


interface SuggestedSetData {
  setIndex: number;
  types: WorkoutSetType[];
  valuesInt?: number[];
  valuesSec?: number[];
  units?: WorkoutSetUnit[];
}

interface AddExerciseData {
  sessionId: string;
  exerciseId: string;
  order: number;
  instructions: string;
  instructionsEn: string;
  suggestedSets: SuggestedSetData[];
}

export async function addExerciseToSession(data: AddExerciseData) {
  const user = await assertCanEditProgramBySessionId(data.sessionId);
  // The notes the members read under the exercise
  if (rejectsOwnerText(user, [data.instructions, data.instructionsEn])) return OBJECTIONABLE_TEXT_REJECTION;

  // Check if exercise already exists in this session at this order
  const existingExercise = await prisma.programSessionExercise.findUnique({
    where: {
      sessionId_order: {
        sessionId: data.sessionId,
        order: data.order,
      },
    },
  });

  if (existingExercise) {
    throw new Error(`Un exercice existe déjà à la position ${data.order}`);
  }

  const programSessionExercise = await prisma.programSessionExercise.create({
    data: {
      sessionId: data.sessionId,
      exerciseId: data.exerciseId,
      order: data.order,
      instructions: data.instructions,
      instructionsEn: data.instructionsEn,
      instructionsEs: data.instructionsEn, // Default fallback
      instructionsPt: data.instructionsEn,
      instructionsRu: data.instructionsEn,
      instructionsZhCn: data.instructionsEn,
      suggestedSets: {
        create: data.suggestedSets.map((set) => ({
          setIndex: set.setIndex,
          types: set.types,
          valuesInt: set.valuesInt || [],
          valuesSec: set.valuesSec || [],
          units: set.units || [],
        })),
      },
    },
    include: {
      exercise: true,
      suggestedSets: {
        orderBy: { setIndex: "asc" },
      },
    },
  });

  revalidatePath("/admin/programs");

  return programSessionExercise;
}

export async function getExercises(search?: string): Promise<ExerciseWithAttributes[]> {
  // This searches the shared exercise catalogue, not a single program, so any signed-in user may use it
  // (owners need it to add exercises to their own program through the same picker as admins).
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    throw new Error("Unauthorized");
  }

  // The SahaFit library, and the exercises this coach created (theirs first)
  const where = {
    AND: [
      { OR: [{ isCustom: false }, ...(session.user ? [{ ownerId: session.user.id }] : [])] },
      search
        ? { OR: [{ name: { contains: search, mode: "insensitive" as const } }, { nameEn: { contains: search, mode: "insensitive" as const } }] }
        : {},
    ],
  };

  const exercises = await prisma.exercise.findMany({
    where,
    include: {
      attributes: {
        include: {
          attributeName: true,
          attributeValue: true,
        },
      },
    },
    orderBy: [{ isCustom: "desc" }, { name: "asc" }],
    take: 50,
  });

  return exercises;
}
