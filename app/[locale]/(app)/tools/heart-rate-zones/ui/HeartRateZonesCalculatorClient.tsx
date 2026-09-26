"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, UserRound } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { calculateHeartRateZones, isValidRestingHeartRate } from "../lib/utils";
import "./styles.css";

import type { Sex } from "@/features/heart-rate/model/heart-assessment";
import type { HeartRateResults } from "../lib/utils";

import { cn } from "@/shared/lib/utils";
import { HeartCheck } from "@/features/heart-rate/ui/heart-check";
import { assessEffort, bodyMassIndex } from "@/features/heart-rate/model/heart-assessment";
import { getFitnessProfileAction } from "@/features/fitness-profile/model/fitness-profile.action";
import { useSession } from "@/features/auth/lib/auth-client";

interface SEOFriendlyHeartRateCalculatorProps {
  defaultAge?: number;
  defaultResults?: HeartRateResults;
}

/** What the page needs of the person: from the SahaFit profile when signed in, or typed here (kept on this device). */
interface BodyProfile {
  age: number;
  sex: Sex;
  heightCm: number | null;
  weightKg: number | null;
}

const RESTING_STORAGE_KEY = "sahafit.resting-heart-rate";
const PROFILE_STORAGE_KEY = "sahafit.heart-profile";
const SEX_OPTIONS = ["male", "female", null] as const;

const validAge = (age: number) => Number.isInteger(age) && age >= 10 && age <= 100;
const validHeight = (height: number | null) => height !== null && height >= 100 && height <= 250;
const validWeight = (weight: number | null) => weight !== null && weight >= 30 && weight <= 300;

function readStored<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function store(key: string, value: unknown) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable (private browsing): not kept for next time
  }
}

/** A number field of the profile card: empty or out of range gives null. */
function NumberField({
  label,
  unit,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  unit: string;
  value: number | null;
  min: number;
  max: number;
  onChange: (value: number | null) => void;
}) {
  const [text, setText] = useState(value?.toString() ?? "");
  useEffect(() => {
    if (value !== null) setText(value.toString());
  }, [value]);

  return (
    <label className="block min-w-0">
      <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">{label}</span>
      <span className="mt-1 flex items-center gap-1.5">
        <input
          className="w-full min-w-0 rounded-xl border border-gray-300 bg-white px-3 py-2 text-center text-base font-bold text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
          inputMode="decimal"
          max={max}
          min={min}
          onChange={(event) => {
            setText(event.target.value);
            const number = Number(event.target.value.replace(",", "."));
            onChange(event.target.value.trim() !== "" && number >= min && number <= max ? Math.round(number) : null);
          }}
          type="number"
          value={text}
        />
        <span className="text-sm text-gray-500 dark:text-gray-400">{unit}</span>
      </span>
    </label>
  );
}

export function HeartRateZonesCalculatorClient({ defaultAge = 30, defaultResults }: SEOFriendlyHeartRateCalculatorProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const { data: session, isPending: isSessionPending } = useSession();
  const [profile, setProfile] = useState<BodyProfile>({ age: defaultAge, sex: null, heightCm: null, weightKg: null });
  // "account": the values come from the SahaFit profile; "incomplete": signed in, but the profile lacks them
  const [source, setSource] = useState<"account" | "incomplete" | null>(null);
  const [restingHeartRate, setRestingHeartRate] = useState<number | null>(null);
  const [effortHeartRate, setEffortHeartRate] = useState<number | null>(null);
  const [openZone, setOpenZone] = useState<string | null>(null);

  const results = validAge(profile.age) ? calculateHeartRateZones(profile.age, t, restingHeartRate) : (defaultResults ?? null);
  const maxForAge = 220 - (validAge(profile.age) ? profile.age : defaultAge);
  const effortZone = results && effortHeartRate !== null ? assessEffort(effortHeartRate, results.maxHeartRate, results.zones).zone : null;

  // What was typed on this device last time (a convenience: nothing is sent anywhere)
  useEffect(() => {
    const stored = Number(readStored<number>(RESTING_STORAGE_KEY));
    if (stored) setRestingHeartRate(stored);
    const storedProfile = readStored<Partial<BodyProfile>>(PROFILE_STORAGE_KEY);
    if (storedProfile) setProfile((current) => ({ ...current, ...storedProfile }));
  }, []);

  // Signed in: the age, sex, height and weight of the SahaFit profile (those given with the consent to keep them)
  const userId = session?.user?.id;
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    getFitnessProfileAction()
      .then((result) => {
        const saved = result?.data;
        if (cancelled || !saved) return;
        const age = saved.birthYear ? new Date().getFullYear() - saved.birthYear : null;
        const fromAccount: Partial<BodyProfile> = {
          ...(age !== null && validAge(age) ? { age } : {}),
          ...(saved.sex ? { sex: saved.sex } : {}),
          ...(validHeight(saved.heightCm) ? { heightCm: saved.heightCm } : {}),
          ...(validWeight(saved.weightKg) ? { weightKg: saved.weightKg } : {}),
        };
        setProfile((current) => ({ ...current, ...fromAccount }));
        setSource(Object.keys(fromAccount).length > 0 ? "account" : "incomplete");
      })
      .catch(() => setSource(null));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const changeProfile = (change: Partial<BodyProfile>) => {
    setProfile((current) => {
      const next = { ...current, ...change };
      store(PROFILE_STORAGE_KEY, next);
      return next;
    });
  };

  const changeRestingHeartRate = (bpm: number | null) => {
    setRestingHeartRate(bpm);
    store(RESTING_STORAGE_KEY, bpm);
  };

  const bmi = validHeight(profile.heightCm) && validWeight(profile.weightKg) ? bodyMassIndex(profile.heightCm!, profile.weightKg!) : null;
  const signInHref = `/${locale}/auth/signin?${new URLSearchParams({ redirect: `/${locale}/tools/heart-rate-zones` })}`;

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Profile: age (for the maximum), sex, height and weight (for the resting ranges and the calories) */}
      <section aria-labelledby="profile-title" className="bg-white dark:bg-gray-800 rounded-3xl shadow-xl p-4 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
            <UserRound aria-hidden className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white sm:text-2xl" id="profile-title">
              {t("heart_rate.profile.title")}
            </h2>
            {source === "account" && (
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">✓ {t("heart_rate.profile.from_account")}</p>
            )}
          </div>
        </div>

        {/* Age slider */}
        <div className="mt-6">
          <div className="flex items-baseline justify-center gap-2">
            <span className="text-sm font-semibold text-gray-600 dark:text-gray-300">{t("tools.heart-rate-zones.age")}</span>
            <span className="text-5xl font-bold text-amber-600">{profile.age}</span>
          </div>
          <input
            aria-label={t("tools.heart-rate-zones.age")}
            className="mt-3 w-full h-4 bg-gray-200 rounded-lg appearance-none cursor-pointer slider"
            max="100"
            min="10"
            onChange={(event) => changeProfile({ age: parseInt(event.target.value) })}
            style={{
              background: `linear-gradient(to right, #f59e0b 0%, #f59e0b ${((profile.age - 10) / 90) * 100}%, #E5E7EB ${((profile.age - 10) / 90) * 100}%, #E5E7EB 100%)`,
            }}
            type="range"
            value={profile.age}
          />
          <div className="flex justify-between text-sm text-gray-500 mt-2" dir="ltr">
            <span>10</span>
            <span>100</span>
          </div>
        </div>

        <div className="mt-5">
          <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">{t("heart_rate.profile.sex")}</span>
          <div className="mt-1 grid grid-cols-3 gap-1 rounded-2xl bg-gray-100 p-1 dark:bg-gray-900">
            {SEX_OPTIONS.map((option) => (
              <button
                aria-pressed={profile.sex === option || (option === null && profile.sex === "other")}
                className={cn(
                  "min-h-10 rounded-xl px-1 text-sm font-semibold transition",
                  profile.sex === option || (option === null && profile.sex === "other")
                    ? "bg-amber-500 text-amber-950 shadow"
                    : "text-gray-600 dark:text-gray-300",
                )}
                key={option ?? "unspecified"}
                onClick={() => changeProfile({ sex: option })}
                type="button"
              >
                {option === null ? t("heart_rate.profile.unspecified") : t(`heart_rate.profile.${option}`)}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <NumberField
            label={t("heart_rate.profile.height")}
            max={250}
            min={100}
            onChange={(heightCm) => changeProfile({ heightCm })}
            unit={t("heart_rate.profile.cm")}
            value={profile.heightCm}
          />
          <NumberField
            label={t("heart_rate.profile.weight")}
            max={300}
            min={30}
            onChange={(weightKg) => changeProfile({ weightKg })}
            unit={t("heart_rate.profile.kg")}
            value={profile.weightKg}
          />
        </div>
        {bmi !== null && (
          <p className="mt-3 text-sm text-gray-600 dark:text-gray-300">
            <Link className="font-semibold text-amber-700 underline underline-offset-4 dark:text-amber-300" href={`/${locale}/tools/bmi-calculator`}>
              {t("heart_rate.profile.bmi", { value: bmi.toLocaleString(locale) })}
            </Link>
          </p>
        )}

        <p className="mt-4 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
          {!isSessionPending && !userId && (
            <>
              {t("heart_rate.profile.signin")}{" "}
              <Link className="font-semibold text-amber-700 underline underline-offset-4 dark:text-amber-300" href={signInHref}>
                {t("heart_rate.profile.signin_cta")}
              </Link>{" "}
            </>
          )}
          {source === "incomplete" && (
            <>
              {t("heart_rate.profile.complete")}{" "}
              <Link className="font-semibold text-amber-700 underline underline-offset-4 dark:text-amber-300" href={`/${locale}/onboarding`}>
                {t("heart_rate.profile.complete_cta")}
              </Link>{" "}
            </>
          )}
          {t("heart_rate.profile.manual_note")}
        </p>
      </section>

      {results && (
        <HeartCheck
          age={profile.age}
          effort={effortHeartRate}
          isValidRest={(bpm) => isValidRestingHeartRate(bpm, maxForAge)}
          maxHeartRate={results.maxHeartRate}
          onEffort={setEffortHeartRate}
          onRest={changeRestingHeartRate}
          rest={results.restingHeartRate}
          sex={profile.sex}
          weightKg={validWeight(profile.weightKg) ? profile.weightKg : null}
          zones={results.zones}
        />
      )}

      {/* Results section - always visible */}
      {results && (
        <div className="space-y-6 animate-fade-in-up">
          {/* Max heart rate display */}
          <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-xl p-3 sm:p-8 text-center">
            <div className="text-5xl mb-4 animate-heartbeat">💓</div>
            <h3 className="text-xl font-semibold text-gray-600 dark:text-gray-300 mb-2">
              {t("tools.heart-rate-zones.results.max_heart_rate")}
            </h3>
            <div className="text-6xl font-bold text-red-500">{results.maxHeartRate}</div>
            <div className="text-2xl text-gray-500">{t("heart_rate.unit")}</div>
          </div>

          {/* Heart rate zones */}
          <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-xl p-3 sm:p-8">
            <h3 className="text-2xl font-bold text-center mb-8 text-gray-900 dark:text-white">
              {t("tools.heart-rate-zones.results.target_zones")} 🎯
            </h3>

            {/* Global zones visualization, with the pulses measured */}
            <div className="mb-8 p-4 bg-gray-50 dark:bg-gray-700 rounded-2xl">
              <div className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-300">
                {t("tools.heart-rate-zones.results.overview")}
              </div>
              <div className={cn("relative", (results.restingHeartRate !== null || effortHeartRate !== null) && "mt-8")} dir="ltr">
                {[
                  { bpm: results.restingHeartRate, label: t("heart_rate.marker_rest") },
                  { bpm: effortHeartRate, label: t("heart_rate.marker_effort") },
                ].map(({ bpm, label }) =>
                  bpm === null ? null : (
                    <div
                      className="absolute -top-7 flex -translate-x-1/2 flex-col items-center"
                      key={label}
                      style={{ left: `${Math.max(6, Math.min(94, (bpm / results.maxHeartRate) * 100))}%` }}
                    >
                      <span className="whitespace-nowrap rounded-full bg-gray-900 px-2 py-0.5 text-[11px] font-bold text-white dark:bg-white dark:text-gray-900">
                        {label} {bpm}
                      </span>
                      <span aria-hidden className="h-0 w-0 border-x-[6px] border-t-[6px] border-x-transparent border-t-gray-900 dark:border-t-white" />
                    </div>
                  ),
                )}
                <div className="relative h-8 bg-white dark:bg-gray-600 rounded-full overflow-hidden">
                  {results.zones.map((zone) => (
                    <div
                      className={`absolute h-full ${zone.barColor} opacity-80`}
                      key={zone.name}
                      style={{
                        left: `${(zone.minHR / results.maxHeartRate) * 100}%`,
                        width: `${((zone.maxHR - zone.minHR) / results.maxHeartRate) * 100}%`,
                      }}
                      title={`${zone.name}: ${zone.minHR}-${zone.maxHR}`}
                    />
                  ))}
                </div>
              </div>
              {/* Each value under its place on the bar */}
              <div className="relative mt-1 h-4 text-xs text-gray-500" dir="ltr">
                <span className="absolute start-0">0</span>
                {[results.zones[0].minHR, results.zones[2].minHR].map((value) => (
                  <span className="absolute -translate-x-1/2" key={value} style={{ left: `${(value / results.maxHeartRate) * 100}%` }}>
                    {value}
                  </span>
                ))}
                <span className="absolute end-0">{results.maxHeartRate}</span>
              </div>
            </div>

            <div className="space-y-4">
              {results.zones.map((zone, index) => {
                const open = openZone === zone.key;
                const here = effortZone === index;
                return (
                  <div className={cn(zone.bgColor, "rounded-2xl", here && "ring-4 ring-gray-900 dark:ring-white")} key={zone.key}>
                    <button
                      aria-expanded={open}
                      className="block w-full p-4 text-start sm:p-6"
                      onClick={() => setOpenZone(open ? null : zone.key)}
                      type="button"
                    >
                      {here && (
                        <span className="mb-2 inline-block rounded-full bg-gray-900 px-2.5 py-0.5 text-xs font-bold text-white">
                          {t("heart_rate.you_are_here")} · {effortHeartRate} {t("heart_rate.unit")}
                        </span>
                      )}
                      <div className="flex items-start gap-3 sm:gap-4">
                        <div aria-hidden className="flex-none text-4xl sm:text-5xl">
                          {zone.emoji}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                            <h4 className={`text-lg font-bold leading-tight sm:text-xl ${zone.color}`}>{zone.name}</h4>
                            <p className="whitespace-nowrap" dir="ltr">
                              <span className={`text-2xl font-bold tabular-nums sm:text-3xl ${zone.color}`}>
                                {zone.minHR}–{zone.maxHR}
                              </span>{" "}
                              <span className="text-sm text-gray-500">{t("heart_rate.unit")}</span>
                            </p>
                          </div>
                          <p className="mt-1 text-sm text-gray-600">{zone.description}</p>
                        </div>
                      </div>

                      {/* Visual progress bar */}
                      <div className="mt-4">
                        <div className="bg-gray-200 rounded-full h-3 overflow-hidden" dir="ltr">
                          <div className={`h-full ${zone.barColor} transition-all`} style={{ width: `${zone.high}%` }} />
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2 text-xs text-gray-500">
                          <span className={cn("flex items-center gap-1 font-semibold", zone.color)}>
                            <ChevronDown aria-hidden className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
                            {open ? t("heart_rate.zone_hide") : t("heart_rate.zone_show")}
                          </span>
                          <span>
                            {t(results.restingHeartRate === null ? "heart_rate.zone_percent_max" : "heart_rate.zone_percent_reserve", {
                              low: zone.low,
                              high: zone.high,
                            })}
                          </span>
                        </div>
                      </div>
                    </button>

                    {open && (
                      <dl className="grid gap-3 border-t border-black/10 px-4 pb-4 pt-3 text-sm text-gray-800 sm:grid-cols-3 sm:px-6">
                        <div>
                          <dt className="font-bold">{t("heart_rate.zone_benefits")}</dt>
                          <dd className="mt-0.5">{t(`tools.heart-rate-zones.zones.${zone.key}.benefits`)}</dd>
                        </div>
                        <div>
                          <dt className="font-bold">{t("heart_rate.zone_example")}</dt>
                          <dd className="mt-0.5">{t(`tools.heart-rate-zones.zones.${zone.key}.example`)}</dd>
                        </div>
                        <div>
                          <dt className="font-bold">{t("heart_rate.zone_duration")}</dt>
                          <dd className="mt-0.5">{t(`tools.heart-rate-zones.zones.${zone.key}.duration`)}</dd>
                        </div>
                      </dl>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          {/* Simple tips */}
          <div className="bg-amber-50 dark:bg-amber-900/20 rounded-3xl p-3 sm:p-8">
            <div className="text-center mb-6">
              <div className="text-5xl mb-2">💡</div>
              <h3 className="text-2xl font-bold text-gray-900 dark:text-white">{t("tools.heart-rate-zones.tips.title")}</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 flex items-start gap-3">
                <span className="text-2xl">✅</span>
                <p className="text-gray-700 dark:text-gray-300">{t("tools.heart-rate-zones.tips.tip1")}</p>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 flex items-start gap-3">
                <span className="text-2xl">⏱️</span>
                <p className="text-gray-700 dark:text-gray-300">{t("tools.heart-rate-zones.tips.tip2")}</p>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 flex items-start gap-3">
                <span className="text-2xl">📈</span>
                <p className="text-gray-700 dark:text-gray-300">{t("tools.heart-rate-zones.tips.tip3")}</p>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 flex items-start gap-3">
                <span className="text-2xl">🏥</span>
                <p className="text-gray-700 dark:text-gray-300">{t("tools.heart-rate-zones.tips.tip4")}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
