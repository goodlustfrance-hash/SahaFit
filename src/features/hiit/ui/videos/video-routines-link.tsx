import Image from "next/image";
import { ChevronRight } from "lucide-react";

import { routineThumbnailUrl, VIDEO_ROUTINES } from "../../model/video-routines";

import { cn } from "@/shared/lib/utils";
import { Link } from "@/components/ui/link";

/** Photo of the entry cards: the thumbnail of the first French session. */
const COVER_VIDEO_ID = (VIDEO_ROUTINES.find((routine) => routine.language === "fr") ?? VIDEO_ROUTINES[0]).videoId;

/**
 * Entry card of the /hiit/videos page (HIIT setup screen, programs page), also used for the Pilates page with its own
 * picture. Texts come from the caller, so that server and client components can both render it.
 */
export function VideoRoutinesLink({
  href,
  title,
  hint,
  className,
  imageSrc = routineThumbnailUrl(COVER_VIDEO_ID),
}: {
  href: string;
  title: string;
  hint: string;
  className?: string;
  imageSrc?: string;
}) {
  return (
    <Link
      className={cn(
        "group flex items-center gap-4 rounded-2xl border-2 border-amber-500/60 bg-amber-500/10 p-3 !no-underline transition-colors hover:bg-amber-500/20 sm:p-4",
        className,
      )}
      href={href}
    >
      <span className="relative h-16 w-24 flex-none overflow-hidden rounded-xl bg-black sm:h-[4.5rem] sm:w-28">
        <Image alt="" className="object-cover" fill sizes="112px" src={imageSrc} />
      </span>
      <span className="flex-1">
        <span className="block font-bold text-slate-900 dark:text-white">{title}</span>
        <span className="block text-sm text-slate-600 dark:text-slate-300">{hint}</span>
      </span>
      <ChevronRight aria-hidden className="h-5 w-5 flex-none text-amber-600 transition-transform group-hover:translate-x-1 rtl:rotate-180 dark:text-amber-400" />
    </Link>
  );
}
