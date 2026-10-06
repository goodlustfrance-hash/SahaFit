"use client";

import { useWorkoutBuilderStore } from "../model/workout-builder.store";

export function useWorkoutStepper() {
  const {
    currentStep,
    selectedEquipment,
    selectedMuscles,
    discipline,
    pilatesLevel,
    exercisesByMuscle,
    isLoadingExercises,
    exercisesError,
    exercisesOrder,
    shufflingExerciseId,
    setStep,
    nextStep,
    prevStep,
    toggleEquipment,
    clearEquipment,
    setPilates,
    setPilatesLevel,
    toggleMuscle,
    clearMuscles,
    fetchExercises,
    setExercisesOrder,
    shuffleExercise,
    pickExercise,
    deleteExercise,
    loadFromSession,
  } = useWorkoutBuilderStore();

  // Pilates needs no equipment, only a mat
  const canProceedToStep2 = discipline === "pilates" || selectedEquipment.length > 0;
  const canProceedToStep3 = selectedMuscles.length > 0;

  return {
    // state
    currentStep,
    selectedEquipment,
    selectedMuscles,

    // Pilates mode
    discipline,
    pilatesLevel,
    setPilates,
    setPilatesLevel,

    // exercises
    exercisesByMuscle,
    isLoadingExercises,
    exercisesError,

    // navigation
    goToStep: setStep,
    nextStep,
    prevStep,

    // equipment
    toggleEquipment,
    clearEquipment,

    // muscles
    toggleMuscle,
    clearMuscles,

    // validation
    canProceedToStep2,
    canProceedToStep3,

    // fetch
    fetchExercises,

    // order
    exercisesOrder,
    setExercisesOrder,

    // shuffle
    shuffleExercise,

    // additional
    shufflingExerciseId,

    // pick
    pickExercise,

    // delete
    deleteExercise,

    // load
    loadFromSession,
  };
}
