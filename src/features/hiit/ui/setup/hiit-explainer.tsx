"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { ChevronRight, Lightbulb, PlayCircle } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { chipClass, hintClass, sectionClass } from "../styles";
import { MoveDemoButton } from "../move-demo-dialog";
import { useHiitMoveMedia, useMoveText } from "../hiit-media-context";
import { HIIT_PRESETS, TABATA } from "../../model/settings";
import { hiitVideosHref } from "../../hiit-paths";

import type { HiitFormat } from "../../model/types";

import { cn } from "@/shared/lib/utils";

/** Iconic moves shown in pictures: the dataset model for most of them, the coach's video for the others. */
const SHOWCASE_MOVES = ["jump_squat", "mountain_climber", "burpee", "high_knees", "star_jump", "plank"] as const;

/** The example of each format: Tabata's fixed protocol, and the "classic" HIIT preset. */
const EXAMPLES: Record<HiitFormat, { workS: number; restS: number; rounds: number }> = {
  tabata: { workS: TABATA.workS, restS: TABATA.restS, rounds: TABATA.rounds },
  hiit: HIIT_PRESETS.find((preset) => preset.id === "classic") ?? HIIT_PRESETS[0],
};

/**
 * Efforts and rests of the example drawn to scale (effort tall and amber, rest short and green), with a light that runs
 * along them like the session would (still with reduced motion). One image for screen readers, described by its label.
 */
function Timeline({ workS, restS, rounds, label }: { workS: number; restS: number; rounds: number; label: string }) {
  return (
    <div aria-label={label} className="relative mt-3 overflow-hidden rounded-xl bg-slate-100 p-2 dark:bg-slate-900/60" role="img">
      <div aria-hidden className="flex h-14 items-end gap-[3px]">
        {Array.from({ length: rounds }, (_, round) => (
          <Fragment key={round}>
            <span className="h-full min-w-0 basis-0 rounded-md bg-gradient-to-t from-amber-600 to-amber-400" style={{ flexGrow: workS }} />
            <span className="h-2/5 min-w-0 basis-0 rounded-md bg-emerald-400" style={{ flexGrow: restS }} />
          </Fragment>
        ))}
      </div>
      <span
        aria-hidden
        className="absolute inset-y-1 w-1 rounded-full bg-white shadow-[0_0_12px_4px_rgba(255,255,255,0.8)] animate-sweep motion-reduce:hidden rtl:[animation-direction:reverse]"
      />
    </div>
  );
}

function ShowcaseMove({ moveKey }: { moveKey: string }) {
  const moveText = useMoveText();
  const media = useHiitMoveMedia(moveKey);
  const { name } = moveText(moveKey, media?.nameFr);
  return (
    <li className="w-28 flex-none snap-start">
      <MoveDemoButton animated className="h-24 w-28 rounded-2xl" moveKey={moveKey} name={name} />
      <p className="mt-1 line-clamp-2 text-xs font-semibold leading-snug text-slate-700 dark:text-slate-200">{name}</p>
    </li>
  );
}

/**
 * "What is HIIT?": the two formats explained in one sentence each, their rhythm drawn to scale, iconic moves in pictures
 * (a tap opens the model's photos and the coach's video), and a way to follow a whole session on video.
 */
export function HiitExplainer({ setupFormat }: { setupFormat: HiitFormat }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  // Follows the format chosen below until a tab is tapped here
  const [picked, setPicked] = useState<HiitFormat | null>(null);
  const format = picked ?? setupFormat;
  const example = EXAMPLES[format];
  const values = {
    work: example.workS,
    rest: example.restS,
    rounds: example.rounds,
    total: Math.round((example.rounds * (example.workS + example.restS)) / 60),
  };
  const formatName = format === "tabata" ? "Tabata" : "HIIT";

  return (
    <section aria-labelledby="hiit-explainer-title" className={sectionClass}>
      <h2 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white" id="hiit-explainer-title">
        <Lightbulb aria-hidden className="h-5 w-5 flex-none text-amber-500" />
        {t("hiit.explainer.title")}
      </h2>

      <div aria-label={t("hiit.explainer.tabs_label")} className="mt-3 flex gap-2" role="group">
        {(["hiit", "tabata"] as const).map((item) => (
          <button aria-pressed={format === item} className={chipClass(format === item)} key={item} onClick={() => setPicked(item)} type="button">
            {item === "tabata" ? "Tabata" : "HIIT"}
          </button>
        ))}
      </div>

      <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
        {format === "tabata" ? t("hiit.explainer.tabata_text") : t("hiit.explainer.hiit_text")}
      </p>
      <Timeline label={t("hiit.explainer.timeline_label", values)} restS={example.restS} rounds={example.rounds} workS={example.workS} />
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-3 w-3 rounded-sm bg-amber-500" />
          {t("hiit.explainer.work")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-3 w-3 rounded-sm bg-emerald-400" />
          {t("hiit.explainer.rest")}
        </span>
        <span className="text-slate-500 dark:text-slate-400">
          {format === "tabata" ? t("hiit.explainer.tabata_example", values) : t("hiit.explainer.hiit_example", values)}
        </span>
      </div>

      <h3 className="mt-5 text-sm font-bold text-slate-900 dark:text-white">{t("hiit.explainer.moves_title")}</h3>
      <p className={hintClass}>{t("hiit.explainer.moves_hint")}</p>
      <ul className="-mx-4 mt-2 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
        {SHOWCASE_MOVES.map((key) => (
          <ShowcaseMove key={key} moveKey={key} />
        ))}
      </ul>

      <Link
        className={cn(
          "group mt-4 flex min-h-12 items-center gap-3 rounded-2xl bg-amber-500/10 px-3 py-2 text-sm font-bold text-amber-900 !no-underline transition hover:bg-amber-500/20 dark:text-amber-100",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500",
        )}
        href={`${hiitVideosHref(locale)}#${format}`}
      >
        <PlayCircle aria-hidden className="h-6 w-6 flex-none text-amber-600 dark:text-amber-400" />
        <span className="flex-1">{t("hiit.explainer.video_link", { format: formatName })}</span>
        <ChevronRight aria-hidden className="h-5 w-5 flex-none rtl:rotate-180" />
      </Link>
    </section>
  );
}
