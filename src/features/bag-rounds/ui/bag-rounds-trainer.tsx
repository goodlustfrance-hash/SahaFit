"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Crown, Pause, Play, Square, Volume2, VolumeX } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { TECHNIQUES, techniquesOf } from "../model/techniques";
import { SPEECH_LANG, techniqueName } from "../model/technique-texts";
import {
  BAG_DISCIPLINES,
  BAG_LEVELS,
  CALL_INTERVAL,
  COMBOS,
  comboLabel,
  comboSpeech,
  comboTokens,
  nextCombo,
  type BagDiscipline,
  type BagLevel,
  type Token,
} from "../model/combos";
import { SideDot, TechniqueDialog, TechniqueGrid } from "./technique-pictures";
import { FighterFigure } from "./fighter-figure";

import type { WorkoutSession } from "@/shared/lib/workout-session/types/workout-session";

import { workoutSessionLocal } from "@/shared/lib/workout-session/workout-session.local";
import { cn } from "@/shared/lib/utils";
import { VoiceChooser } from "@/shared/lib/speech/voice-chooser";
import { NATURAL_RATE, cancelSpeech, primeSpeech, speak as speakAloud } from "@/shared/lib/speech/speech";
import { countUsage } from "@/features/usage/lib/count-usage";
import { useAccess } from "@/features/billing/ui/use-access";
import { PremiumDialog } from "@/features/billing/ui/premium-lock";
import { useSession } from "@/features/auth/lib/auth-client";
import { GuestSavePrompt } from "@/features/access/ui/guest-save-prompt";

type Mode = "bag" | "shadow";
type Phase = "setup" | "prepare" | "round" | "rest" | "done";

interface Settings {
  mode: Mode;
  discipline: BagDiscipline;
  level: BagLevel;
  rounds: number;
  roundSeconds: number;
  restSeconds: number;
  voice: boolean;
}

const DEFAULTS: Settings = {
  mode: "bag",
  discipline: "boxing",
  level: "beginner",
  rounds: 5,
  roundSeconds: 180,
  restSeconds: 60,
  voice: true,
};
const PREPARE_SECONDS = 10;
/**
 * Rate of the combo calls only (the phase cues speak at the natural rate): slightly faster than natural speech, as a
 * coach calls them. At the advanced level a call comes every 4 s and the longest combos have five techniques
 * ("one, middle kick, two, three, low kick"): at 1.0 the call takes about 3 s, which leaves too little time to throw it
 * before the next one replaces it.
 */
const COMBO_RATE = 1.1;
const DRILL_SLUG: Record<Mode, string> = { bag: "sf-heavy-bag-punches", shadow: "sf-shadow-boxing" };

const format = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;

/** Short beep with the Web Audio API: no sound file to load */
function beep(ctx: AudioContext | null, frequency: number, ms: number) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = frequency;
  osc.connect(gain);
  gain.connect(ctx.destination);
  gain.gain.setValueAtTime(0.3, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + ms / 1000);
  osc.start();
  osc.stop(ctx.currentTime + ms / 1000);
}

interface BagRoundsTrainerProps {
  /** YouTube id of each technique's video (resolved on the server from the drill videos). */
  videoIds: Partial<Record<Token, string>>;
}

export function BagRoundsTrainer({ videoIds }: BagRoundsTrainerProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const { premium } = useAccess();
  const [paywall, setPaywall] = useState(false);
  // The rounds work without an account (guideline 5.1.1), saving them to the history is for members: a visitor is
  // offered the free account instead. While the auth session is unknown (loading, unreachable) the button stays
  const auth = useSession();
  const guest = !auth.isPending && !auth.error && !auth.data?.user;

  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [phase, setPhase] = useState<Phase>("setup");
  const [round, setRound] = useState(1);
  // Rounds that went to the bell: a round stopped halfway (or the countdown) is not counted nor saved
  const [completedRounds, setCompletedRounds] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [paused, setPaused] = useState(false);
  const [combo, setCombo] = useState<string | null>(null);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved" | "error">("idle");
  /** Technique shown in the dialog (its animation and video). */
  const [technique, setTechnique] = useState<Token | null>(null);
  /** Technique of the combo the fighter is throwing (-1: back in guard). */
  const [step, setStep] = useState(-1);

  const audio = useRef<AudioContext | null>(null);
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null);
  const lastCall = useRef(0);
  const startedAt = useRef<Date | null>(null);
  /** The rounds of a visitor without an account are counted once as finished (anonymous totals) */
  const guestFinishCounted = useRef(false);

  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => setSettings((s) => ({ ...s, [key]: value }));

  // The voice chosen on this device (else the best installed one); a new call replaces the one still being spoken
  const speak = useCallback(
    (text: string, rate: number = NATURAL_RATE) => {
      if (!settings.voice) return;
      speakAloud(text, SPEECH_LANG[locale], { rate });
    },
    [settings.voice, locale],
  );

  const start = async () => {
    // A level chosen while Premium (saved in this browser) stays locked after it ends
    if (!premium && settings.level !== "beginner") {
      setPaywall(true);
      return;
    }
    // Still inside the tap, before any await: iOS only speaks after a first utterance made in a user gesture
    if (settings.voice) primeSpeech();
    audio.current ??= new AudioContext();
    await audio.current.resume();
    try {
      wakeLock.current =
        (await (
          navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } }
        ).wakeLock?.request("screen")) ?? null;
    } catch {
      wakeLock.current = null;
    }
    startedAt.current = new Date();
    guestFinishCounted.current = false;
    if (guest) countUsage("guest_start", "rounds");
    setRound(1);
    setCompletedRounds(0);
    setCombo(null);
    setSaved("idle");
    setPaused(false);
    setRemaining(PREPARE_SECONDS);
    setPhase("prepare");
    speak(t("bag_rounds.get_ready"));
  };

  const stop = useCallback(() => {
    cancelSpeech();
    wakeLock.current?.release().catch(() => undefined);
    wakeLock.current = null;
    setPhase("done");
  }, []);

  // One tick per second drives every phase
  useEffect(() => {
    if (phase === "setup" || phase === "done" || paused) return;
    const id = window.setInterval(() => {
      setRemaining((value) => {
        const next = value - 1;
        if (phase === "round") {
          if (next === 10) speak(t("bag_rounds.ten_seconds"));
          else if (next > 10 && Date.now() - lastCall.current >= CALL_INTERVAL[settings.level] * 1000) {
            const pick = nextCombo(COMBOS[settings.discipline][settings.level], combo);
            lastCall.current = Date.now();
            setCombo(pick.code);
            beep(audio.current, 880, 80);
            speak(comboSpeech(pick.code, locale), COMBO_RATE);
          }
        }
        if (next > 0) return next;

        // Phase change
        if (phase === "prepare" || phase === "rest") {
          if (phase === "rest") setRound((r) => r + 1);
          beep(audio.current, 660, 400);
          lastCall.current = 0;
          setCombo(null);
          setPhase("round");
          speak(t("bag_rounds.fight"));
          return settings.roundSeconds;
        }
        // end of a round
        beep(audio.current, 440, 700);
        setCompletedRounds(round);
        if (round >= settings.rounds) {
          stop();
          return 0;
        }
        setCombo(null);
        setPhase("rest");
        speak(t("bag_rounds.rest"));
        return settings.restSeconds;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, paused, settings, round, combo, locale, speak, stop, t]);

  useEffect(
    () => () => {
      wakeLock.current?.release().catch(() => undefined);
    },
    [],
  );

  const roundsDone = Math.min(completedRounds, settings.rounds);

  // A visitor's rounds count as finished with at least one round done, like the summary that offers the free account
  useEffect(() => {
    if (phase !== "done" || !guest || roundsDone === 0 || guestFinishCounted.current) return;
    guestFinishCounted.current = true;
    countUsage("guest_finish", "rounds");
  }, [phase, guest, roundsDone]);

  /** Stores the session locally; the synchronizer uploads it like any other workout */
  const saveSession = async () => {
    setSaved("saving");
    try {
      const response = await fetch(
        `/api/exercises/all?search=${encodeURIComponent(settings.mode === "bag" ? "Sac de frappe" : "Shadow boxing")}&limit=10`,
      );
      const json = (await response.json()) as {
        data?: Array<{ slugEn?: string | null; id: string; name: string }>;
        exercises?: Array<{ slugEn?: string | null; id: string; name: string }>;
      };
      const list = json.data ?? json.exercises ?? [];
      // The exercise of these rounds only: another one of the search (bag kicks, knees...) would log the wrong work
      const exercise = list.find((e) => e.slugEn === DRILL_SLUG[settings.mode]);
      if (!exercise) throw new Error("exercise not found");

      const now = new Date();
      const session = {
        id: `local-${now.getTime()}`,
        userId: "local",
        status: "completed",
        startedAt: (startedAt.current ?? now).toISOString(),
        endedAt: now.toISOString(),
        muscles: [],
        exercises: [
          {
            ...exercise,
            order: 0,
            attributes: [],
            sets: Array.from({ length: roundsDone }, (_, i) => ({
              id: `set-${i}`,
              setIndex: i,
              types: ["TIME"],
              valuesInt: [Math.floor(settings.roundSeconds / 60)],
              valuesSec: [settings.roundSeconds % 60],
              units: [],
              completed: true,
            })),
          },
        ],
      } as unknown as WorkoutSession;
      // add() returns false when the browser refused the write (storage full or blocked): nothing was saved
      if (!workoutSessionLocal.add(session)) throw new Error("storage");
      setSaved("saved");
    } catch {
      setSaved("error");
    }
  };

  const chip = (selected: boolean) =>
    cn(
      "rounded-full border px-4 py-2 text-sm font-medium transition-colors",
      selected
        ? "border-amber-500 bg-amber-500 text-amber-950"
        : "border-slate-300 text-slate-700 hover:border-amber-400 dark:border-slate-600 dark:text-slate-200",
    );
  const section = "rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60";
  const legend = "mb-2 text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400";

  const disciplineLabels: Record<BagDiscipline, string> = {
    boxing: t("fitness_profile.discipline_boxing"),
    muay_thai: t("fitness_profile.discipline_muay_thai"),
    mma: t("fitness_profile.discipline_mma"),
  };
  const levelLabels: Record<BagLevel, string> = {
    beginner: t("fitness_profile.level_beginner"),
    intermediate: t("fitness_profile.level_intermediate"),
    advanced: t("fitness_profile.level_advanced"),
  };

  if (phase === "setup") {
    return (
      <div className="space-y-4">
        <div className={section}>
          <p className={legend}>{t("bag_rounds.mode")}</p>
          <div className="grid grid-cols-2 gap-3">
            {(["bag", "shadow"] as const).map((mode) => (
              <button
                className={cn(
                  "rounded-xl border-2 p-3 text-center font-semibold",
                  settings.mode === mode ? "border-amber-500 bg-amber-500/10" : "border-slate-300 dark:border-slate-600",
                )}
                key={mode}
                onClick={() => update("mode", mode)}
                type="button"
              >
                {mode === "bag" ? t("bag_rounds.mode_bag") : t("bag_rounds.mode_shadow")}
              </button>
            ))}
          </div>
        </div>
        <div className={section}>
          <p className={legend}>{t("program_generator.discipline")}</p>
          <div className="flex flex-wrap gap-2">
            {BAG_DISCIPLINES.map((d) => (
              <button className={chip(settings.discipline === d)} key={d} onClick={() => update("discipline", d)} type="button">
                {disciplineLabels[d]}
              </button>
            ))}
          </div>
        </div>
        <div className={section}>
          <p className={legend}>{t("fitness_profile.level")}</p>
          <div className="flex flex-wrap gap-2">
            {BAG_LEVELS.map((l) => (
              <button
                className={chip(settings.level === l)}
                key={l}
                // The beginner level is free, the others are Premium
                onClick={() => (premium || l === "beginner" ? update("level", l) : setPaywall(true))}
                type="button"
              >
                {levelLabels[l]}
                {!premium && l !== "beginner" && <Crown aria-hidden className="ms-1 inline h-3.5 w-3.5 text-amber-500" />}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {t("bag_rounds.level_hint", { seconds: CALL_INTERVAL[settings.level] })}
          </p>
        </div>
        <TechniqueGrid onOpen={setTechnique} tokens={techniquesOf(settings.discipline, settings.level)} />
        <div className={section}>
          <p className={legend}>{t("bag_rounds.rounds")}</p>
          <div className="flex flex-wrap gap-2">
            {[3, 5, 8, 10, 12].map((n) => (
              <button className={chip(settings.rounds === n)} key={n} onClick={() => update("rounds", n)} type="button">
                {n}
              </button>
            ))}
          </div>
          <p className={`${legend} mt-4`}>{t("bag_rounds.round_length")}</p>
          <div className="flex flex-wrap gap-2">
            {[60, 120, 180, 240, 300].map((s) => (
              <button className={chip(settings.roundSeconds === s)} key={s} onClick={() => update("roundSeconds", s)} type="button">
                {format(s)}
              </button>
            ))}
          </div>
          <p className={`${legend} mt-4`}>{t("bag_rounds.rest_length")}</p>
          <div className="flex flex-wrap gap-2">
            {[30, 45, 60, 90].map((s) => (
              <button className={chip(settings.restSeconds === s)} key={s} onClick={() => update("restSeconds", s)} type="button">
                {s} s
              </button>
            ))}
          </div>
        </div>
        <div className={section}>
          <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-medium">
              {settings.voice ? <Volume2 className="h-5 w-5 text-amber-500" /> : <VolumeX className="h-5 w-5" />}
              {t("bag_rounds.voice")}
            </span>
            <input
              checked={settings.voice}
              className="toggle toggle-warning"
              onChange={(e) => update("voice", e.target.checked)}
              type="checkbox"
            />
          </label>
          {settings.voice && (
            <VoiceChooser
              className="mt-2 border-t border-slate-100 dark:border-slate-700/60"
              id="bag-rounds-voice-choice"
              labels={{
                label: t("hiit.cues.voice_choice"),
                listen: t("hiit.cues.voice_listen"),
                // What the coach says at the start of a round: the sample sounds like the session
                sample: `${t("bag_rounds.get_ready")}. ${comboSpeech("1-2-3", locale)}.`,
                iosHint: t("hiit.cues.voice_ios_hint"),
                androidHint: t("hiit.cues.voice_android_hint"),
                androidSettingsHint: t("hiit.cues.voice_android_settings_hint"),
                previewFailed: t("hiit.cues.voice_preview_failed"),
                premium: t("hiit.cues.voice_premium"),
                enhanced: t("hiit.cues.voice_enhanced"),
                recommended: (name) => t("hiit.cues.voice_recommended", { name }),
                numbered: (language, number) => t("hiit.cues.voice_numbered", { language, number }),
                standard: (language) => t("hiit.cues.voice_standard", { language }),
                online: (name) => t("hiit.cues.voice_online", { name }),
              }}
              language={SPEECH_LANG[locale]}
              locale={locale}
            />
          )}
        </div>
        <button
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] px-5 py-4 text-lg font-bold text-amber-950 shadow-md"
          onClick={start}
          type="button"
        >
          <Play className="h-6 w-6 fill-current" />
          {t("bag_rounds.start")}
        </button>
        <p className="text-center text-xs text-slate-500 dark:text-slate-400">{t("bag_rounds.legend")}</p>
        <TechniqueDialog onClose={() => setTechnique(null)} token={technique} videoIds={videoIds} />
        <PremiumDialog feature="bag_levels" onOpenChange={setPaywall} open={paywall} />
      </div>
    );
  }

  if (phase === "done") {
    return (
      <div className={`${section} text-center`}>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{t("bag_rounds.done_title")}</h2>
        <p className="mt-2 text-slate-600 dark:text-slate-300">
          {t("bag_rounds.done_summary", { rounds: roundsDone, minutes: Math.round((roundsDone * settings.roundSeconds) / 60) })}
        </p>
        <div className="mt-6 flex flex-col gap-3">
          {roundsDone > 0 && guest && <GuestSavePrompt back={`/${locale}/tools/bag-rounds`} />}
          {roundsDone > 0 && !guest && saved !== "saved" && (
            <button
              className="rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] px-5 py-3 font-bold text-amber-950 disabled:opacity-60"
              disabled={saved === "saving"}
              onClick={saveSession}
              type="button"
            >
              {t("bag_rounds.save")}
            </button>
          )}
          {saved === "saved" && <p className="font-medium text-emerald-600 dark:text-emerald-400">{t("bag_rounds.saved")}</p>}
          {saved === "error" && <p className="font-medium text-red-600 dark:text-red-400">{t("bag_rounds.save_error")}</p>}
          <button
            className="rounded-xl border border-slate-300 px-5 py-3 font-semibold dark:border-slate-600"
            onClick={() => setPhase("setup")}
            type="button"
          >
            {t("bag_rounds.again")}
          </button>
        </div>
      </div>
    );
  }

  const isRound = phase === "round";
  return (
    <div
      className={cn(
        "flex min-h-[70vh] flex-col items-center justify-between rounded-2xl p-6 text-center text-white transition-colors",
        isRound
          ? "bg-gradient-to-b from-[#b45309] to-[#f59e0b]"
          : phase === "rest"
            ? "bg-gradient-to-b from-emerald-800 to-emerald-600"
            : "bg-slate-800",
      )}
    >
      <div>
        <p className="text-sm font-semibold uppercase tracking-widest opacity-80">
          {phase === "prepare"
            ? t("bag_rounds.get_ready")
            : phase === "rest"
              ? t("bag_rounds.rest")
              : t("bag_rounds.round_n", { n: round, total: settings.rounds })}
        </p>
        <p className="mt-2 font-mono text-7xl font-black tabular-nums sm:text-8xl">{format(remaining)}</p>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center py-4">
        {/* The fighter throws the called combo in a loop (blue = lead side, red = rear side); in guard otherwise */}
        <FighterFigure
          className={cn("text-white", isRound ? "h-48 w-48 sm:h-64 sm:w-64" : "h-40 w-40 sm:h-52 sm:w-52")}
          code={isRound ? combo : null}
          label={isRound && combo ? String(t("bag_rounds.demo_label", { combo: comboLabel(combo, locale) })) : t("bag_rounds.guard_hint")}
          onStep={setStep}
        />
        {isRound && combo && (
          <ol aria-label={comboLabel(combo, locale)} className="mt-2 flex flex-wrap justify-center gap-2">
            {comboTokens(combo).map((token, index) => (
              <li key={`${combo}-${index}`}>
                <button
                  aria-label={String(t("bag_rounds.show_technique", { name: techniqueName(token, locale) }))}
                  className={cn(
                    "flex min-w-[3.75rem] flex-col items-center rounded-2xl border-2 border-white/40 bg-black/15 px-2.5 py-1.5 transition",
                    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none",
                    index === step && "scale-110 border-white bg-white text-amber-900 shadow-lg",
                  )}
                  onClick={() => setTechnique(token)}
                  type="button"
                >
                  <span className="flex items-center gap-1.5 text-3xl font-black leading-none">
                    <SideDot side={TECHNIQUES[token].side} />
                    {token}
                  </span>
                  <span className="mt-1 max-w-[7rem] text-[11px] font-semibold leading-tight">{techniqueName(token, locale)}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
        {isRound && !combo && <p className="mt-2 text-2xl font-bold opacity-80">{t("bag_rounds.fight")}</p>}
        {isRound && remaining <= 10 && <p className="mt-4 animate-pulse text-xl font-bold">{t("bag_rounds.finish_strong")}</p>}
        {phase === "prepare" && <p className="mt-2 max-w-xs text-sm font-medium opacity-90">{t("bag_rounds.guard_hint")}</p>}
        {phase === "rest" && <p className="mt-2 text-xl opacity-90">{t("bag_rounds.next_round", { n: round + 1 })}</p>}
      </div>

      <div className="flex w-full gap-3">
        <button
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white/20 px-4 py-3 font-bold backdrop-blur"
          onClick={() => setPaused((p) => !p)}
          type="button"
        >
          {paused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
          {paused ? t("bag_rounds.resume") : t("bag_rounds.pause")}
        </button>
        <button className="flex items-center justify-center gap-2 rounded-xl bg-black/30 px-4 py-3 font-bold" onClick={stop} type="button">
          <Square className="h-5 w-5" />
          {t("bag_rounds.stop")}
        </button>
      </div>
      <TechniqueDialog inRound onClose={() => setTechnique(null)} token={technique} videoIds={videoIds} />
    </div>
  );
}
