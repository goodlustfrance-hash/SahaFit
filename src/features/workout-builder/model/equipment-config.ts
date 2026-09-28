
import { ExerciseAttributeValueEnum } from "@prisma/client";

// The drawings are in ui/equipment-icons.tsx
import { EquipmentItem } from "../types";

export const EQUIPMENT_CONFIG: EquipmentItem[] = [
  {
    value: ExerciseAttributeValueEnum.BODY_ONLY,
    label: "Bodyweight",
    description: "Exercises using only your body weight",
    className: "h-12 w-12",
  },
  {
    value: ExerciseAttributeValueEnum.DUMBBELL,
    label: "Dumbbell",
    description: "Free weight exercises with dumbbells",
    className: "h-12 w-12",
  },
  {
    value: ExerciseAttributeValueEnum.BARBELL,
    label: "Barbell",
    description: "Compound movements with a barbell",
    className: "h-12 w-12",
  },
  {
    value: ExerciseAttributeValueEnum.KETTLEBELLS,
    label: "Kettlebell",
    description: "Dynamic exercises with kettlebells",
    className: "h-12 w-12",
  },
  {
    value: ExerciseAttributeValueEnum.BANDS,
    label: "Band",
    description: "Resistance band exercises",
    className: "h-12 w-12",
  },
  {
    value: ExerciseAttributeValueEnum.WEIGHT_PLATE,
    label: "Plate",
    description: "Exercises using weight plates",
    className: "h-12 w-12",
  },
  {
    value: ExerciseAttributeValueEnum.PULLUP_BAR,
    label: "Pull-up bar",
    description: "Upper body exercises with a pull-up bar",
    className: "h-12 w-12",
  },
  {
    value: ExerciseAttributeValueEnum.BENCH,
    label: "Bench",
    description: "Bench exercises and support",
    className: "h-12 w-12",
  },
  {
    value: ExerciseAttributeValueEnum.TRX,
    label: "TRX / sangles",
    description: "Suspension straps: rows, presses, core and legs",
    className: "h-12 w-12",
  },
];

export function getEquipmentByValue(value: ExerciseAttributeValueEnum): EquipmentItem | undefined {
  return EQUIPMENT_CONFIG.find((equipment) => equipment.value === value);
}

export function getEquipmentLabel(value: ExerciseAttributeValueEnum): string {
  return getEquipmentByValue(value)?.label || value;
}
