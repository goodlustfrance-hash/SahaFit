import { useId } from "react";

import { cn } from "@/shared/lib/utils";

/**
 * Small SVG flags: emoji flags render as two letters ("FR", "GB") on Windows, so they cannot be relied on.
 * Arabic uses the Moroccan flag, the country of SahaFit's audience.
 */
export function Flag({ locale, className }: { locale: string; className?: string }) {
  const clipId = useId();

  const flags: Record<string, React.ReactNode> = {
    fr: (
      <>
        <rect fill="#0055A4" height="40" width="20" />
        <rect fill="#FFFFFF" height="40" width="20" x="20" />
        <rect fill="#EF4135" height="40" width="20" x="40" />
      </>
    ),
    en: (
      <>
        <clipPath id={clipId}>
          <path d="M30,20 h30 v20 z v20 h-30 z h-30 v-20 z v-20 h30 z" />
        </clipPath>
        <rect fill="#012169" height="40" width="60" />
        <path d="M0,0 L60,40 M60,0 L0,40" stroke="#FFFFFF" strokeWidth="8" />
        <path clipPath={`url(#${clipId})`} d="M0,0 L60,40 M60,0 L0,40" stroke="#C8102E" strokeWidth="5" />
        <path d="M30,0 v40 M0,20 h60" stroke="#FFFFFF" strokeWidth="12" />
        <path d="M30,0 v40 M0,20 h60" stroke="#C8102E" strokeWidth="7" />
      </>
    ),
    ar: (
      <>
        <rect fill="#C1272D" height="40" width="60" />
        <path
          d="M30,11 L35.29,27.28 L21.44,17.22 L38.56,17.22 L24.71,27.28 Z"
          fill="none"
          stroke="#006233"
          strokeLinejoin="miter"
          strokeWidth="1.8"
        />
      </>
    ),
    es: (
      <>
        <rect fill="#AA151B" height="40" width="60" />
        <rect fill="#F1BF00" height="20" width="60" y="10" />
      </>
    ),
    pt: (
      <>
        <rect fill="#FF0000" height="40" width="60" />
        <rect fill="#006600" height="40" width="24" />
        <circle cx="24" cy="20" fill="none" r="7" stroke="#FFCC00" strokeWidth="2.2" />
        <rect fill="#FFFFFF" height="7" rx="1" stroke="#FF0000" strokeWidth="1" width="6" x="21" y="16.5" />
      </>
    ),
    ru: (
      <>
        <rect fill="#FFFFFF" height="14" width="60" />
        <rect fill="#0039A6" height="13" width="60" y="14" />
        <rect fill="#D52B1E" height="13" width="60" y="27" />
      </>
    ),
    "zh-CN": (
      <>
        <rect fill="#DE2910" height="40" width="60" />
        <path d="M10,4 L13.53,14.85 L4.29,8.15 L15.71,8.15 L6.47,14.85 Z" fill="#FFDE00" />
        <circle cx="20" cy="4" fill="#FFDE00" r="1.3" />
        <circle cx="23" cy="8" fill="#FFDE00" r="1.3" />
        <circle cx="23" cy="13" fill="#FFDE00" r="1.3" />
        <circle cx="20" cy="17" fill="#FFDE00" r="1.3" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      className={cn("inline-block h-4 w-6 flex-none overflow-hidden rounded-[3px] shadow-sm ring-1 ring-black/10", className)}
      preserveAspectRatio="none"
      viewBox="0 0 60 40"
    >
      {flags[locale] ?? flags.fr}
    </svg>
  );
}
