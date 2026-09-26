"use client";

import { z } from "zod";
import { useForm } from "react-hook-form";
import { useState, useEffect } from "react";
import { useI18n } from "locales/client";
import { zodResolver } from "@hookform/resolvers/zod";

import { calculateHeartRateZones, isValidRestingHeartRate } from "../lib/utils";
import "./styles.css";

import type { HeartRateResults } from "../lib/utils";

import { PulseMeasure } from "@/features/heart-rate/ui/pulse-measure";

const simpleHeartRateSchema = z.object({
  age: z.coerce.number().min(1).max(120),
});

type SimpleHeartRateFormData = z.infer<typeof simpleHeartRateSchema>;

interface SEOFriendlyHeartRateCalculatorProps {
  defaultAge?: number;
  defaultResults?: HeartRateResults;
}

const RESTING_STORAGE_KEY = "sahafit.resting-heart-rate";

export function HeartRateZonesCalculatorClient({ defaultAge = 30, defaultResults }: SEOFriendlyHeartRateCalculatorProps) {
  const t = useI18n();
  const [restingHeartRate, setRestingHeartRate] = useState<number | null>(null);

  const { watch, setValue } = useForm<SimpleHeartRateFormData>({
    resolver: zodResolver(simpleHeartRateSchema),
    defaultValues: {
      age: defaultAge,
    },
  });

  const age = watch("age");
  const validAge = age >= 1 && age <= 120;
  const results = validAge ? calculateHeartRateZones(age, t, restingHeartRate) : (defaultResults ?? null);
  const maxForAge = 220 - (validAge ? age : defaultAge);

  // The resting pulse measured on this device last time (a convenience: nothing is sent anywhere)
  useEffect(() => {
    try {
      const stored = Number(window.localStorage.getItem(RESTING_STORAGE_KEY));
      if (stored) setRestingHeartRate(stored);
    } catch {
      // Storage unavailable (private browsing): the pulse is measured again
    }
  }, []);

  const changeRestingHeartRate = (bpm: number | null) => {
    setRestingHeartRate(bpm);
    try {
      if (bpm === null) window.localStorage.removeItem(RESTING_STORAGE_KEY);
      else window.localStorage.setItem(RESTING_STORAGE_KEY, String(bpm));
    } catch {
      // Not kept for next time
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Age input section - always visible */}
      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-xl p-3 sm:p-8">
        <div className="text-center mb-6">
          <div className="text-6xl mb-4 animate-heartbeat">🎂</div>
          <h2 className="text-2xl font-bold mb-2 text-gray-900 dark:text-white">{t("tools.heart-rate-zones.age")}</h2>
          <p className="text-gray-600 dark:text-gray-300">{t("tools.heart-rate-zones.age_placeholder")}</p>
        </div>

        {/* Age slider */}
        <div className="mb-4">
          <div className="text-6xl font-bold text-amber-600 mb-4 text-center">{age}</div>
          <input
            className="w-full h-4 bg-gray-200 rounded-lg appearance-none cursor-pointer slider"
            max="120"
            min="1"
            onChange={(e) => setValue("age", parseInt(e.target.value))}
            style={{
              background: `linear-gradient(to right, #f59e0b 0%, #f59e0b ${(age / 120) * 100}%, #E5E7EB ${(age / 120) * 100}%, #E5E7EB 100%)`,
            }}
            type="range"
            value={age}
          />
          <div className="flex justify-between text-sm text-gray-500 mt-2">
            <span>1</span>
            <span>120</span>
          </div>
        </div>
      </div>

      <PulseMeasure
        isValid={(bpm) => isValidRestingHeartRate(bpm, maxForAge)}
        onChange={changeRestingHeartRate}
        restingHeartRate={results?.restingHeartRate ?? null}
      />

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

            {/* Global zones visualization */}
            <div className="mb-8 p-4 bg-gray-50 dark:bg-gray-700 rounded-2xl">
              <div className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-300">
                {t("tools.heart-rate-zones.results.overview")}
              </div>
              <div className="relative h-8 bg-white dark:bg-gray-600 rounded-full overflow-hidden" dir="ltr">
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
              {results.zones.map((zone) => (
                <div className={`${zone.bgColor} rounded-2xl p-4 sm:p-6`} key={zone.name}>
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
                    <div className="bg-gray-200 dark:bg-gray-600 rounded-full h-3 overflow-hidden">
                      <div className={`h-full ${zone.barColor} transition-all`} style={{ width: `${zone.high}%` }} />
                    </div>
                    <div className="text-xs text-gray-500 mt-1 text-end">
                      {t(results.restingHeartRate === null ? "heart_rate.zone_percent_max" : "heart_rate.zone_percent_reserve", {
                        low: zone.low,
                        high: zone.high,
                      })}
                    </div>
                  </div>
                </div>
              ))}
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
