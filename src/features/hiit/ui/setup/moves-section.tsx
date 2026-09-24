"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Dumbbell, Feather, Info, Shuffle } from "lucide-react";
import { useI18n } from "locales/client";

import { ToggleRow } from "./toggle-row";
import { moveSlot } from "./setup-model";
import { chipClass, hintClass, iconButtonClass, legendClass, secondaryButtonClass, sectionClass } from "../styles";
import { MoveDemoButton } from "../move-demo-dialog";
import { isFocusLost } from "../live/focus-trap";
import { useHiitMoveMedia, useMoveText } from "../hiit-media-context";
import { EXERCISE_MODES, HIIT_EQUIPMENT, HIIT_LEVELS } from "../../model/settings";
import { swapCandidates } from "../../model/circuit";

import type { ExerciseMode, HiitEquipment, HiitLevel, HiitSettings } from "../../model/types";
import type { MoveSlot } from "./setup-model";

import { cn } from "@/shared/lib/utils";

interface MovesSectionProps {
  settings: HiitSettings;
  onLevel(level: HiitLevel): void;
  onEquipment(equipment: HiitEquipment): void;
  onLowImpact(lowImpact: boolean): void;
  onMode(mode: ExerciseMode): void;
  onRegenerate(): void;
  onSwap(index: number, key: string): void;
}

/** Thumbnail of a move (dataset photo or video frame), or a neutral icon when there is none or it fails to load. */
export function MoveThumb({ moveKey, className }: { moveKey: string; className?: string }) {
  const media = useHiitMoveMedia(moveKey);
  const [failed, setFailed] = useState<string | null>(null);
  const src = media?.imageUrl ?? null;
  return (
    <span className={cn("flex flex-none items-center justify-center overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-700", className)}>
      {src && failed !== src ? (
        // Plain img, like the combat hub: remote dataset or YouTube images (images are unoptimized in this app)
        <img alt="" className="h-full w-full object-cover" loading="lazy" onError={() => setFailed(src)} src={src} />
      ) : (
        <Dumbbell aria-hidden className="h-5 w-5 text-slate-400" />
      )}
    </span>
  );
}

function useSlotLabel(): (slot: MoveSlot) => string {
  const t = useI18n();
  return (slot) => {
    if (slot.kind === "block") return t("hiit.move_list.block", { n: slot.block });
    if (slot.kind === "block_slot") return t("hiit.move_list.block_slot", { n: slot.block, slot: slot.slot });
    return t("hiit.move_list.circuit_slot", { n: slot.position });
  };
}

function MoveItem({
  index,
  moveKey,
  open,
  settings,
  onOpen,
  onClose,
  onSwap,
}: {
  index: number;
  moveKey: string;
  open: boolean;
  settings: HiitSettings;
  onOpen(): void;
  onClose(): void;
  onSwap(key: string): void;
}) {
  const t = useI18n();
  const moveText = useMoveText();
  const slotLabel = useSlotLabel();
  const media = useHiitMoveMedia(moveKey);
  const text = moveText(moveKey, media?.nameFr);
  const candidates = open ? swapCandidates(settings, index) : [];
  const panelId = `hiit-swap-${index}`;
  const swapButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(open);

  // A swap or "cancel" closes the panel and removes the button that had the focus: it comes back to the swap button of
  // this move. Not when a level or mode chip closed the panel (the focus is on that chip).
  useEffect(() => {
    if (wasOpen.current && !open && isFocusLost(document)) swapButton.current?.focus();
    wasOpen.current = open;
  }, [open]);

  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <MoveDemoButton className="h-16 w-16" moveKey={moveKey} name={text.name} />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">{slotLabel(moveSlot(settings, index))}</p>
          <p className="font-bold leading-snug text-slate-900 dark:text-white">{text.name}</p>
          {text.cue && <p className="text-xs leading-snug text-slate-500 dark:text-slate-400">{text.cue}</p>}
        </div>
        <button
          aria-controls={open ? panelId : undefined}
          aria-expanded={open}
          aria-label={String(t("hiit.move_list.swap", { name: text.name }))}
          className={cn(iconButtonClass, open && "border-amber-500 text-amber-600 dark:text-amber-400")}
          onClick={open ? onClose : onOpen}
          ref={swapButton}
          type="button"
        >
          <ArrowLeftRight aria-hidden className="h-5 w-5" />
        </button>
      </div>
      {media && media.exerciseId === null && (
        <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
          <Info aria-hidden className="mt-px h-3.5 w-3.5 flex-none" />
          {t("hiit.move_list.not_saved")}
        </p>
      )}
      {open && (
        <div className="mt-3 rounded-2xl border border-amber-500/40 bg-amber-500/5 p-3" id={panelId}>
          <p className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">{t("hiit.move_list.swap_title", { name: text.name })}</p>
          {candidates.length === 0 ? (
            <p className={hintClass}>{t("hiit.move_list.swap_none")}</p>
          ) : (
            <ul className="max-h-72 space-y-1 overflow-y-auto overscroll-contain">
              {candidates.map((key) => (
                <li key={key}>
                  <CandidateButton moveKey={key} onSelect={() => onSwap(key)} />
                </li>
              ))}
            </ul>
          )}
          <button className={cn(secondaryButtonClass, "mt-3 w-full")} onClick={onClose} type="button">
            {t("hiit.move_list.cancel")}
          </button>
        </div>
      )}
    </li>
  );
}

function CandidateButton({ moveKey, onSelect }: { moveKey: string; onSelect(): void }) {
  const moveText = useMoveText();
  const media = useHiitMoveMedia(moveKey);
  const text = moveText(moveKey, media?.nameFr);
  return (
    <button
      className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-start transition hover:bg-amber-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-500"
      onClick={onSelect}
      type="button"
    >
      <MoveThumb className="h-10 w-10" moveKey={moveKey} />
      <span className="min-w-0 flex-1 font-semibold text-slate-900 dark:text-white">{text.name}</span>
    </button>
  );
}

/**
 * Level, equipment, low impact, the order of the moves, and the proposed move list (swap one, or ask for another list).
 * Every change keeps the list valid for the settings (setup-model.ts).
 */
export function MovesSection({ settings, onLevel, onEquipment, onLowImpact, onMode, onRegenerate, onSwap }: MovesSectionProps) {
  const t = useI18n();
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const levelNames: Record<HiitLevel, string> = {
    beginner: t("hiit.level.beginner"),
    intermediate: t("hiit.level.intermediate"),
    advanced: t("hiit.level.advanced"),
  };
  const equipmentNames: Record<HiitEquipment, string> = { rope: t("hiit.equipment.rope"), kettlebell: t("hiit.equipment.kettlebell") };
  const modeNames: Record<ExerciseMode, { label: string; hint: string }> = {
    single: { label: t("hiit.mode.single"), hint: t("hiit.mode.single_hint") },
    alternate: { label: t("hiit.mode.alternate"), hint: t("hiit.mode.alternate_hint") },
    circuit: { label: t("hiit.mode.circuit"), hint: t("hiit.mode.circuit_hint") },
  };
  // The list changes under these controls: a swap panel left open would point at another move
  const closeThen = (action: () => void) => () => {
    setOpenIndex(null);
    action();
  };

  return (
    <section aria-labelledby="hiit-moves-legend" className={sectionClass}>
      <h2 className={legendClass} id="hiit-moves-legend">
        {t("hiit.move_list.legend")}
      </h2>

      <div className="space-y-4">
        <div>
          <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200" id="hiit-level-legend">
            {t("hiit.level.legend")}
          </p>
          <div aria-labelledby="hiit-level-legend" className="flex flex-wrap gap-2" role="group">
            {HIIT_LEVELS.map((level) => (
              <button
                aria-pressed={settings.level === level}
                className={chipClass(settings.level === level)}
                key={level}
                onClick={closeThen(() => onLevel(level))}
                type="button"
              >
                {levelNames[level]}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200" id="hiit-equipment-legend">
            {t("hiit.equipment.legend")}
          </p>
          <div aria-labelledby="hiit-equipment-legend" className="flex flex-wrap gap-2" role="group">
            <span aria-disabled className={cn(chipClass(true), "cursor-default opacity-80")}>
              {t("hiit.equipment.bodyweight")}
            </span>
            {HIIT_EQUIPMENT.map((equipment) => (
              <button
                aria-pressed={settings.equipment.includes(equipment)}
                className={chipClass(settings.equipment.includes(equipment))}
                key={equipment}
                onClick={closeThen(() => onEquipment(equipment))}
                type="button"
              >
                {equipmentNames[equipment]}
              </button>
            ))}
          </div>
          <p className={cn(hintClass, "mt-2")}>{t("hiit.equipment.hint")}</p>
        </div>

        <ToggleRow
          checked={settings.lowImpact}
          hint={t("hiit.low_impact.hint")}
          icon={Feather}
          label={t("hiit.low_impact.label")}
          onChange={(checked) => {
            setOpenIndex(null);
            onLowImpact(checked);
          }}
        />

        <div>
          <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200" id="hiit-mode-legend">
            {t("hiit.mode.legend")}
          </p>
          <div aria-labelledby="hiit-mode-legend" className="flex flex-wrap gap-2" role="group">
            {EXERCISE_MODES.map((mode) => (
              <button
                aria-pressed={settings.exerciseMode === mode}
                className={chipClass(settings.exerciseMode === mode)}
                key={mode}
                onClick={closeThen(() => onMode(mode))}
                type="button"
              >
                {modeNames[mode].label}
              </button>
            ))}
          </div>
          <p className={cn(hintClass, "mt-2")}>{modeNames[settings.exerciseMode].hint}</p>
        </div>

        {settings.moves.length === 0 ? (
          <p className="text-sm font-semibold text-rose-600 dark:text-rose-400" role="alert">
            {t("hiit.move_list.empty")}
          </p>
        ) : (
          <ol className="divide-y divide-slate-100 dark:divide-slate-700/60">
            {settings.moves.map((key, index) => (
              <MoveItem
                index={index}
                // A key per position (the list is positional, and the same move can come back later in it): a swap keeps
                // the item, so its swap button keeps the keyboard position
                key={index}
                moveKey={key}
                onClose={() => setOpenIndex(null)}
                onOpen={() => setOpenIndex(index)}
                onSwap={(next) => {
                  setOpenIndex(null);
                  onSwap(index, next);
                }}
                open={openIndex === index}
                settings={settings}
              />
            ))}
          </ol>
        )}

        <button className={cn(secondaryButtonClass, "w-full")} onClick={closeThen(onRegenerate)} type="button">
          <Shuffle aria-hidden className="h-5 w-5" />
          {t("hiit.move_list.regenerate")}
        </button>
      </div>
    </section>
  );
}
