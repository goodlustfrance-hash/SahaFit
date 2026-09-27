import Image from "next/image";

import { cn } from "@/shared/lib/utils";

/** The AI coach's face everywhere: the SF sphere of its picture (public/images/home/ai_coach.webp), cut round, 384 px. */
export const AI_COACH_SPHERE = "/images/emojis/SahaFitAiCoach.webp";

export function CoachAvatar({ className, size = 32 }: { className?: string; size?: number }) {
  return <Image alt="" className={cn("h-8 w-8 flex-none rounded-full", className)} height={size} src={AI_COACH_SPHERE} width={size} />;
}
