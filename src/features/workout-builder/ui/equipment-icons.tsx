import { ExerciseAttributeValueEnum } from "@prisma/client";

import type { ReactNode, SVGProps } from "react";

/**
 * SahaFit equipment icons: rounded gold lines with a light fill, drawn on a 64×64 grid. They take the text colour
 * (currentColor), so the same icon is gold on the dark cards, amber in the light theme and dark on a selected card.
 */
const soft = { fill: "currentColor", fillOpacity: 0.18 } as const;

const DRAWINGS: Partial<Record<ExerciseAttributeValueEnum, ReactNode>> = {
  [ExerciseAttributeValueEnum.BODY_ONLY]: (
    <>
      <circle cx="32" cy="10.5" fill="currentColor" fillOpacity={0.35} r="5.5" />
      <path d="M26 20h12l-2 17h-8z" {...soft} />
      <path d="M26 21l-10-9M38 21l10-9" strokeWidth={3.6} />
      <path d="M28.5 37l-6 17M35.5 37l6 17" strokeWidth={3.6} />
      <path d="M17 54h9M38 54h9" strokeOpacity={0.5} />
    </>
  ),
  [ExerciseAttributeValueEnum.DUMBBELL]: (
    <>
      <path d="M22 32h20" />
      <rect height="24" rx="2.5" width="7" x="15" y="20" {...soft} />
      <rect height="24" rx="2.5" width="7" x="42" y="20" {...soft} />
      <rect height="16" rx="2.5" width="7" x="8" y="24" {...soft} />
      <rect height="16" rx="2.5" width="7" x="49" y="24" {...soft} />
    </>
  ),
  [ExerciseAttributeValueEnum.BARBELL]: (
    <>
      <path d="M3 32h58" />
      <rect height="34" rx="2" width="6" x="12" y="15" {...soft} />
      <rect height="34" rx="2" width="6" x="46" y="15" {...soft} />
      <rect height="22" rx="1.8" width="4.5" x="18" y="21" {...soft} />
      <rect height="22" rx="1.8" width="4.5" x="41.5" y="21" {...soft} />
      <path d="M26 29v6M38 29v6" strokeOpacity={0.5} />
    </>
  ),
  [ExerciseAttributeValueEnum.KETTLEBELLS]: (
    <>
      <path d="M22 29v-8a10 10 0 0 1 20 0v8" />
      <path d="M17 42a15 15 0 0 1 30 0c0 5-2 9-5 12H22c-3-3-5-7-5-12z" {...soft} />
      <path d="M26 21a6 6 0 0 1 12 0" strokeOpacity={0.5} />
    </>
  ),
  [ExerciseAttributeValueEnum.BANDS]: (
    <>
      <rect height="20" rx="4.5" width="9" x="5" y="21" {...soft} />
      <rect height="20" rx="4.5" width="9" x="50" y="23" {...soft} />
      <path d="M14 29c9-16 16 18 26 4 4-6 7-4 10-1" strokeWidth={4.2} />
    </>
  ),
  [ExerciseAttributeValueEnum.WEIGHT_PLATE]: (
    <>
      <circle cx="32" cy="32" r="24" {...soft} />
      <circle cx="32" cy="32" r="16" strokeOpacity={0.55} />
      <circle cx="32" cy="32" r="5" />
      <path
        d="M28 12.8a19.5 19.5 0 0 1 8 0M14.6 41a19.5 19.5 0 0 1-4-6.9M53.4 34.1a19.5 19.5 0 0 1-4 6.9"
        strokeOpacity={0.9}
        strokeWidth={4.5}
      />
    </>
  ),
  [ExerciseAttributeValueEnum.PULLUP_BAR]: (
    <>
      <path d="M6 14h52" />
      <path d="M14 14v42M50 14v42" />
      <path d="M9 56h10M45 56h10" />
      <path d="M24 14v6M40 14v6M22 20h4M38 20h4" strokeOpacity={0.55} />
    </>
  ),
  [ExerciseAttributeValueEnum.BENCH]: (
    <>
      <rect height="7" rx="3" width="28" x="6" y="34" {...soft} />
      <rect height="7" rx="3" transform="rotate(-28 43 20.5)" width="26" x="30" y="17" {...soft} />
      <path d="M34 38l8-8" />
      <path d="M12 41v11M44 30v22" />
      <path d="M7 52h44" />
    </>
  ),
  [ExerciseAttributeValueEnum.TRX]: (
    <>
      <path d="M24 6h16" />
      <circle cx="32" cy="12" r="3.5" {...soft} />
      <path d="M30 15L20 44M34 15l10 29" />
      <rect height="5" rx="1.5" transform="rotate(19 24 27.5)" width="6" x="21" y="25" {...soft} />
      <rect height="5" rx="1.5" transform="rotate(-19 40 27.5)" width="6" x="37" y="25" {...soft} />
      <rect height="6" rx="3" width="14" x="12" y="44" {...soft} />
      <rect height="6" rx="3" width="14" x="38" y="44" {...soft} />
    </>
  ),
};

export function EquipmentIcon({ value, ...props }: { value: ExerciseAttributeValueEnum } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={3}
      viewBox="0 0 64 64"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      {DRAWINGS[value] ?? <circle cx="32" cy="32" r="20" {...soft} />}
    </svg>
  );
}
