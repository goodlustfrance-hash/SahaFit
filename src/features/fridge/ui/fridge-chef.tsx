"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Camera, Check, ChefHat, Clock, Flame, ImagePlus, Loader2, Plus, Refrigerator, RotateCcw, Salad, ShoppingBasket, Sparkles, Trash2, X } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { FRIDGE_DIETS, FRIDGE_GOALS, FRIDGE_LIMITS, FRIDGE_LOCALES } from "../model/fridge-schema";
import { chefReportKey, dishesReportText, menuReportText, plateReportText } from "../model/fridge-report";
import { canUse, FREE_FRIDGE_USES, FRIDGE_CREDIT_COST, PREMIUM_FRIDGE_MONTHLY_USES } from "../model/fridge-quota";
import { preparePhoto } from "./resize-photo";
import { FridgeProgress } from "./fridge-progress";
import { FridgeConsentCard } from "./fridge-consent-card";

import type { ReactNode } from "react";
import type { Detection, Dish, FridgeDiet, FridgeGoal, FridgeLocale, MealPlan, MealType, Nutrition, PlateConfidence, PlateEstimate } from "../model/fridge-schema";
import type { FridgeAllowance } from "../model/fridge-quota";
import type { PreparedPhoto } from "./resize-photo";

import { cn } from "@/shared/lib/utils";
import { PremiumLockCard } from "@/features/billing/ui/premium-lock";
import { useSession } from "@/features/auth/lib/auth-client";
import { AiReportButton } from "@/features/ai-report/ui/ai-report-button";

/** "plate": the estimate of a plate, after its photos. */
type Step = "photos" | "ingredients" | "results" | "plate";
type Busy = "detect" | "cook" | "plate" | null;
/** What the photos are of: the ingredients (dishes and a menu) or a ready plate (its calories). */
const MODES = ["ingredients", "plate"] as const;
type Mode = (typeof MODES)[number];
type ErrorKey =
  | "unauthorized"
  | "not_configured"
  | "rate_limited"
  | "busy"
  | "refused"
  | "generic"
  | "timeout"
  | "no_food"
  | "no_plate"
  | "image"
  | "too_big"
  | "offline"
  | "max_photos"
  | "max_plate_photos"
  | "quota";
/** A message, and for a server failure the status and code to quote when asking for help. */
type FridgeError = { key: ErrorKey; code?: string };

const API = "/api/nutrition/fridge";
const CONSENT_API = "/api/nutrition/fridge/consent";

const card = "rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800/60 sm:p-5";
const chip = (selected: boolean) =>
  cn(
    "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold transition-colors",
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500",
    selected
      ? "border-emerald-500 bg-emerald-500 text-emerald-950"
      : "border-slate-300 text-slate-700 hover:border-emerald-400 dark:border-slate-600 dark:text-slate-200",
  );
const primaryButton =
  "flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 px-5 text-base font-black text-emerald-950 shadow-lg shadow-emerald-500/25 transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 rtl:bg-gradient-to-l";
const secondaryButton =
  "flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-slate-300 px-4 font-semibold text-slate-800 transition hover:border-emerald-400 dark:border-slate-600 dark:text-slate-100";

/** Error code of the API → message key. */
/** Arabic-Indic and Persian digits (an Arabic keypad) as 0-9. */
const westernDigits = (value: string) => value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) % 16));

/** A detected ingredient as one chip, "name (quantity)", within the length a menu request accepts. */
function ingredientChip(name: string, quantity: string | null | undefined): string {
  const max = FRIDGE_LIMITS.maxIngredientLength;
  if (!quantity) return name.slice(0, max);
  const amount = quantity.slice(0, Math.floor(max / 2)).trim();
  return `${name.slice(0, Math.max(1, max - amount.length - 3)).trim()} (${amount})`;
}

function errorKey(status: number, code: unknown): ErrorKey {
  if (status === 401) return "unauthorized";
  if (status === 402) return "quota";
  if (status === 413) return "too_big";
  // The platform cut the function (its time limit) or a proxy gave up waiting
  if (status === 504 || status === 408) return "timeout";
  if (code === "NOT_CONFIGURED") return "not_configured";
  if (code === "RATE_LIMITED") return "rate_limited";
  if (code === "BUSY") return "busy";
  if (code === "REFUSED") return "refused";
  return "generic";
}

/** What is left of the free allowance, as sent back by the API (absent from some errors). */
function readAllowance(value: unknown): FridgeAllowance | undefined {
  const allowance = (value as { allowance?: Partial<FridgeAllowance> } | null)?.allowance;
  if (!allowance || typeof allowance.unlimited !== "boolean") return undefined;
  if (typeof allowance.analysesLeft !== "number" || typeof allowance.menusLeft !== "number") return undefined;
  const credits = typeof allowance.credits === "number" ? allowance.credits : 0;
  const month = allowance.monthly;
  const monthly = month && typeof month.left === "number" && typeof month.limit === "number" ? { left: month.left, limit: month.limit } : null;
  return { unlimited: allowance.unlimited, analysesLeft: allowance.analysesLeft, menusLeft: allowance.menusLeft, credits, monthly };
}

/** consentRequired: the member has not accepted the Chef IA card (on another device it may have been never shown). */
type ApiResult<T> =
  | { ok: true; value: T; allowance?: FridgeAllowance }
  | { ok: false; error: FridgeError; allowance?: FridgeAllowance; consentRequired?: boolean };

async function callApi<T>(body: object): Promise<ApiResult<T>> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { ok: false, error: { key: "offline" } };
  try {
    const response = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
    const allowance = readAllowance(json);
    if (response.status === 403 && json?.error === "CONSENT_REQUIRED") return { ok: false, error: { key: "generic" }, consentRequired: true };
    if (!response.ok || !json) {
      const code = [response.status, typeof json?.error === "string" ? json.error : ""].filter(Boolean).join(" ");
      // The allowance used up is not a failure to quote: no code
      const key = errorKey(response.status, json?.error);
      return { ok: false, error: key === "quota" ? { key } : { key, code }, allowance };
    }
    return { ok: true, value: json, allowance };
  } catch {
    return { ok: false, error: { key: navigator.onLine === false ? "offline" : "generic", code: "network" } };
  }
}

function Section({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn(card, className)}>
      <h2 className="mb-3 text-lg font-black text-slate-900 dark:text-white">{title}</h2>
      {children}
    </section>
  );
}

/** Protein, carbs and fat of a serving, as three coloured pills. */
function Macros({ value }: { value: Nutrition }) {
  const t = useI18n();
  const items = [
    { label: t("fridge.protein"), grams: value.proteinG, className: "bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-100" },
    { label: t("fridge.carbs"), grams: value.carbsG, className: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100" },
    { label: t("fridge.fat"), grams: value.fatG, className: "bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-100" },
  ];
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <li className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", item.className)} key={item.label}>
          {item.label} {t("fridge.grams", { n: item.grams })}
        </li>
      ))}
    </ul>
  );
}

/**
 * What the photos are of, at the top of the first step: a radio group with one tab stop. With two options, any arrow key
 * goes to the other one, whatever the reading direction.
 */
function ModeSwitch({ value, disabled, onChange }: { value: Mode; disabled: boolean; onChange: (mode: Mode) => void }) {
  const t = useI18n();
  const buttons = useRef<Partial<Record<Mode, HTMLButtonElement | null>>>({});
  const options: Record<Mode, { label: string; hint: string; Icon: typeof Salad }> = {
    ingredients: { label: t("fridge.mode.ingredients"), hint: t("fridge.mode.ingredients_hint"), Icon: Refrigerator },
    plate: { label: t("fridge.mode.plate"), hint: t("fridge.mode.plate_hint"), Icon: Salad },
  };
  return (
    <div
      aria-label={t("fridge.mode.label")}
      className="grid grid-cols-2 gap-1.5 rounded-3xl border border-slate-200 bg-white p-1.5 shadow-sm dark:border-slate-700 dark:bg-slate-800/60"
      role="radiogroup"
    >
      {MODES.map((mode) => {
        const { label, hint, Icon } = options[mode];
        const selected = value === mode;
        return (
          <button
            aria-checked={selected}
            className={cn(
              "flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-2 text-center transition-colors",
              "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500",
              selected
                ? "bg-gradient-to-r from-emerald-500 to-teal-400 text-emerald-950 shadow-md shadow-emerald-500/25 rtl:bg-gradient-to-l"
                : "text-slate-700 hover:bg-emerald-50 dark:text-slate-200 dark:hover:bg-emerald-500/10",
            )}
            disabled={disabled}
            key={mode}
            onClick={() => onChange(mode)}
            onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
              event.preventDefault();
              const other = mode === "plate" ? "ingredients" : "plate";
              onChange(other);
              buttons.current[other]?.focus();
            }}
            ref={(node) => {
              buttons.current[mode] = node;
            }}
            role="radio"
            tabIndex={selected ? 0 : -1}
            type="button"
          >
            <Icon aria-hidden className={cn("h-5 w-5 flex-none", !selected && "text-emerald-600 dark:text-emerald-400")} />
            <span className="max-w-full break-words text-sm font-black leading-tight">{label}</span>
            <span className={cn("max-w-full break-words text-xs leading-tight", selected ? "text-emerald-950/80" : "text-slate-500 dark:text-slate-400")}>
              {hint}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Colour of the confidence of a plate estimate. */
const CONFIDENCE_TONE: Record<PlateConfidence, string> = {
  high: "bg-emerald-500 text-emerald-950",
  medium: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100",
  low: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100",
};

function DishCard({ dish, mealLabel }: { dish: Dish; mealLabel: string }) {
  const t = useI18n();
  const difficulty = dish.difficulty === "hard" ? t("fridge.difficulty.hard") : dish.difficulty === "medium" ? t("fridge.difficulty.medium") : t("fridge.difficulty.easy");
  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700">
      <div className="bg-gradient-to-br from-emerald-50 to-amber-50 p-4 dark:from-emerald-500/10 dark:to-amber-500/10">
        <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">{mealLabel}</p>
        <h3 className="mt-0.5 text-lg font-black leading-snug text-slate-900 dark:text-white" dir="auto">
          {dish.name}
        </h3>
        {dish.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{dish.description}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span className="rounded-full bg-emerald-500 px-3 py-1 text-sm font-black text-emerald-950">
            {t("fridge.kcal", { n: dish.calories })} <span className="font-semibold">{t("fridge.per_serving")}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock aria-hidden className="h-3.5 w-3.5" />
            {t("fridge.minutes", { n: dish.prepMinutes })}
          </span>
          <span>· {difficulty}</span>
          <span>· {t("fridge.servings", { n: dish.servings })}</span>
        </div>
        <div className="mt-2">
          <Macros value={dish} />
        </div>
      </div>
      <details className="group p-4">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-bold text-slate-800 dark:text-slate-100">
          {t("fridge.ingredients_list")} · {t("fridge.steps")}
          <Plus aria-hidden className="h-5 w-5 text-emerald-600 transition-transform group-open:rotate-45" />
        </summary>
        <ul className="mt-2 space-y-1 text-sm">
          {dish.ingredients.map((item) => (
            <li className="flex items-start gap-2" key={`${item.name}-${item.quantity}`}>
              {item.fromFridge ? (
                <Check aria-hidden className="mt-0.5 h-4 w-4 flex-none text-emerald-600" />
              ) : (
                <ShoppingBasket aria-hidden className="mt-0.5 h-4 w-4 flex-none text-amber-600" />
              )}
              <span className="text-slate-700 dark:text-slate-200">
                <span className="font-semibold">{item.quantity}</span> {item.name}
                <span className="text-xs text-slate-500 dark:text-slate-400"> ({item.fromFridge ? t("fridge.from_fridge") : t("fridge.to_add")})</span>
              </span>
            </li>
          ))}
        </ul>
        <ol className="mt-3 list-decimal space-y-1.5 ps-5 text-sm leading-relaxed text-slate-700 marker:font-bold marker:text-emerald-600 dark:text-slate-200">
          {dish.steps.map((step, index) => (
            <li key={index}>{step}</li>
          ))}
        </ol>
      </details>
    </article>
  );
}

interface FridgeChefProps {
  initialAllowance: FridgeAllowance | null;
  /** The member accepted the Chef IA card (read on the server; false when unknown) */
  initialConsented: boolean;
}

/**
 * "What's in my fridge": 1. photos of the fridge (or typed ingredients), 2. the ingredients found, editable, with the
 * goal, diet, servings and an optional calorie target, 3. dishes and a day menu with calories and macros, each with a
 * discreet "Report" (Google Play policy on AI-generated content). Or, switched at the top of the first step, 1 or 2
 * photos of a ready plate → the dish, its portion, calories and macros, with its own "Report". Each step is one call to
 * the API; nothing is stored. Before the first one, the member accepts the consent card (FridgeConsentCard).
 */
export function FridgeChef({ initialAllowance, initialConsented }: FridgeChefProps) {
  const t = useI18n();
  const currentLocale = useCurrentLocale();
  const locale: FridgeLocale = (FRIDGE_LOCALES as readonly string[]).includes(currentLocale) ? (currentLocale as FridgeLocale) : "en";
  const session = useSession();
  const [step, setStep] = useState<Step>("photos");
  const [mode, setMode] = useState<Mode>("ingredients");
  const [photos, setPhotos] = useState<PreparedPhoto[]>([]);
  const [ingredients, setIngredients] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState("");
  const [goal, setGoal] = useState<FridgeGoal>("maintain");
  const [diet, setDiet] = useState<FridgeDiet>("none");
  const [servings, setServings] = useState(1);
  const [calories, setCalories] = useState("");
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [estimate, setEstimate] = useState<PlateEstimate | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<FridgeError | null>(null);
  // Free photo analyses and menus left (null: unknown, the server still checks every request)
  const [allowance, setAllowance] = useState<FridgeAllowance | null>(initialAllowance);
  // Nothing is sent before the member accepts the card (the API checks it too)
  const [consented, setConsented] = useState(initialConsented);
  const [consentPending, setConsentPending] = useState(false);
  // The server's answer when the agreement could not be saved (status and code, to quote when asking for help)
  const [consentFailed, setConsentFailed] = useState<string | null>(null);
  const errorBox = useRef<HTMLDivElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  // The server does not know the session: the first render (server and hydration) is the placeholder
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // A message appears next to the button that was tapped, which may be far down the page: it is brought into view
  useEffect(() => {
    if (error) errorBox.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [error]);

  // Leaving the page while the photos are read or the recipes written loses the result: the browser asks first
  useEffect(() => {
    if (!busy) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  // The results as reported, with their key: a new menu is a new item (remounted), the same one stays "already reported"
  const reports = useMemo(() => {
    if (!plan) return null;
    const report = (kind: "dishes" | "menu", text: string) => ({ text, key: chefReportKey(kind, text) });
    return { dishes: report("dishes", dishesReportText(plan)), menu: report("menu", menuReportText(plan.dayMenu)) };
  }, [plan]);
  const plateReport = useMemo(() => {
    if (!estimate) return null;
    const text = plateReportText(estimate);
    return { text, key: chefReportKey("plate", text) };
  }, [estimate]);

  const mealLabel = (meal: MealType) =>
    meal === "breakfast" ? t("fridge.meal.breakfast") : meal === "lunch" ? t("fridge.meal.lunch") : meal === "dinner" ? t("fridge.meal.dinner") : t("fridge.meal.snack");
  const goalLabel: Record<FridgeGoal, string> = { lose: t("fridge.goal.lose"), maintain: t("fridge.goal.maintain"), gain: t("fridge.goal.gain") };
  const dietLabel: Record<FridgeDiet, string> = {
    none: t("fridge.diet.none"),
    vegetarian: t("fridge.diet.vegetarian"),
    vegan: t("fridge.diet.vegan"),
    halal: t("fridge.diet.halal"),
    no_pork: t("fridge.diet.no_pork"),
    gluten_free: t("fridge.diet.gluten_free"),
    lactose_free: t("fridge.diet.lactose_free"),
  };
  const errorText: Record<ErrorKey, string> = {
    unauthorized: t("fridge.error.unauthorized"),
    not_configured: t("fridge.error.not_configured"),
    rate_limited: t("fridge.error.rate_limited"),
    busy: t("fridge.error.busy"),
    refused: t("fridge.error.refused"),
    generic: t("fridge.error.generic"),
    timeout: t("fridge.error.timeout"),
    no_food: t("fridge.error.no_food"),
    no_plate: t("fridge.error.no_plate"),
    image: t("fridge.error.image"),
    too_big: t("fridge.error.too_big"),
    offline: t("fridge.error.offline"),
    max_photos: t("fridge.error.max_photos"),
    max_plate_photos: t("fridge.error.max_plate_photos"),
    quota: allowance?.monthly
      ? t("fridge.quota_month_done_text", { limit: allowance.monthly.limit, cost: FRIDGE_CREDIT_COST })
      : t("fridge.error.quota", { cost: FRIDGE_CREDIT_COST, premium: PREMIUM_FRIDGE_MONTHLY_USES }),
  };
  const confidenceLabel: Record<PlateConfidence, string> = {
    low: t("fridge.plate.confidence.low"),
    medium: t("fridge.plate.confidence.medium"),
    high: t("fridge.plate.confidence.high"),
  };

  if (!mounted || session.isPending) return <div className="h-64 animate-pulse rounded-3xl bg-slate-200 dark:bg-slate-800" />;
  if (!session.data?.user) {
    return (
      <div className={cn(card, "text-center")}>
        <ChefHat aria-hidden className="mx-auto h-12 w-12 text-emerald-500" />
        <h2 className="mt-3 text-xl font-black text-slate-900 dark:text-white">{t("fridge.login_title")}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-300">{t("fridge.login_text")}</p>
        <Link className={cn(primaryButton, "mx-auto mt-5 max-w-xs !no-underline")} href={`/${currentLocale}/auth/signin?callbackUrl=/${currentLocale}/tools/chef-ia`}>
          {t("fridge.login_cta")}
        </Link>
      </div>
    );
  }

  const acceptConsent = async () => {
    setConsentPending(true);
    setConsentFailed(null);
    const response = await fetch(CONSENT_API, { method: "POST" }).catch(() => null);
    setConsentPending(false);
    if (response?.ok) {
      setConsented(true);
      return;
    }
    const body = response ? ((await response.json().catch(() => null)) as { error?: unknown } | null) : null;
    setConsentFailed(response ? [response.status, typeof body?.error === "string" ? body.error : ""].filter(Boolean).join(" ") : "network");
  };

  // The photos and ingredients already chosen stay: the member finds them after accepting
  if (!consented) return <FridgeConsentCard failed={consentFailed} onAccept={() => void acceptConsent()} pending={consentPending} />;

  /** A refused request: the card again when the agreement is missing, the message otherwise. */
  const fail = (result: { error: FridgeError; consentRequired?: boolean }) => {
    if (result.consentRequired) setConsented(false);
    else setError(result.error);
  };

  const addFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    // A plate takes fewer photos than the ingredients
    const maxPhotos = mode === "plate" ? FRIDGE_LIMITS.maxPlateImages : FRIDGE_LIMITS.maxImages;
    const tooMany: FridgeError = { key: mode === "plate" ? "max_plate_photos" : "max_photos" };
    const room = maxPhotos - photos.length;
    if (room <= 0) {
      setError(tooMany);
      return;
    }
    const picked = Array.from(files).slice(0, room);
    const prepared: PreparedPhoto[] = [];
    for (const file of picked) {
      try {
        prepared.push(await preparePhoto(file));
      } catch {
        setError({ key: "image" });
      }
    }
    if (files.length > room) setError(tooMany);
    setPhotos((current) => [...current, ...prepared].slice(0, maxPhotos));
  };

  // Photos of the ingredients are not photos of a plate: another use starts with no photo
  const switchMode = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    setPhotos([]);
    setError(null);
  };

  const analyze = async () => {
    setBusy("detect");
    setError(null);
    const result = await callApi<Detection>({ mode: "detect", locale, images: photos.map(({ mediaType, data }) => ({ mediaType, data })) });
    setBusy(null);
    if (result.allowance) setAllowance(result.allowance);
    if (!result.ok) {
      fail(result);
      return;
    }
    // One chip per ingredient, within the length a menu request accepts: the name is shortened, the quantity kept
    setIngredients(result.value.ingredients.map((item) => ingredientChip(item.name, item.quantity)));
    setNote(result.value.note);
    setStep("ingredients");
    // Nothing recognised: said plainly, the ingredients can still be typed
    if (result.value.ingredients.length === 0) setError({ key: "no_food" });
  };

  const estimatePlate = async () => {
    setBusy("plate");
    setError(null);
    const result = await callApi<PlateEstimate>({ mode: "plate", locale, images: photos.map(({ mediaType, data }) => ({ mediaType, data })) });
    setBusy(null);
    if (result.allowance) setAllowance(result.allowance);
    if (!result.ok) {
      fail(result);
      return;
    }
    // No food on the photos: said plainly, next to the photos to take again
    if (result.value.components.length === 0) {
      setError({ key: "no_plate" });
      return;
    }
    setEstimate(result.value);
    setStep("plate");
    requestAnimationFrame(() => document.getElementById("fridge-plate")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const addIngredient = () => {
    const value = draft.trim().slice(0, FRIDGE_LIMITS.maxIngredientLength);
    if (!value || ingredients.length >= FRIDGE_LIMITS.maxIngredients) return;
    if (!ingredients.some((item) => item.toLocaleLowerCase() === value.toLocaleLowerCase())) setIngredients([...ingredients, value]);
    setDraft("");
  };

  const calorieValue = Number.parseInt(calories, 10);
  const calorieTarget =
    Number.isFinite(calorieValue) && calorieValue >= FRIDGE_LIMITS.minCalories && calorieValue <= FRIDGE_LIMITS.maxCalories ? calorieValue : null;
  // A target typed outside the range is said, never silently replaced by the goal's
  const calorieOutOfRange = calories !== "" && calorieTarget === null;

  const cook = async () => {
    // Whatever the button: an out-of-range target is never replaced by the goal's
    if (calorieOutOfRange || ingredients.length === 0) return;
    setBusy("cook");
    setError(null);
    const result = await callApi<MealPlan>({ mode: "cook", locale, ingredients, goal, diet, servings, calorieTarget });
    setBusy(null);
    if (result.allowance) setAllowance(result.allowance);
    if (!result.ok) {
      fail(result);
      return;
    }
    setPlan(result.value);
    setStep("results");
    requestAnimationFrame(() => document.getElementById("fridge-results")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const restart = () => {
    setStep("photos");
    setPhotos([]);
    setIngredients([]);
    setNote("");
    setPlan(null);
    setEstimate(null);
    setError(null);
  };

  const errorNotice = error ? (
    <div
      className="mt-3 rounded-2xl border border-rose-300 bg-rose-50 p-3 text-sm font-semibold text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-100"
      ref={errorBox}
      role="alert"
    >
      {errorText[error.key]}
      {error.code && <span className="mt-1 block text-xs font-normal opacity-75">{t("fridge.error.code", { code: error.code })}</span>}
    </div>
  ) : null;

  // What is left: the uses offered with the account, or Premium's of the month (nothing is shown to an admin)
  const canAnalyze = allowance === null || canUse(allowance, "analyses");
  const canCook = allowance === null || canUse(allowance, "menus");
  const quotaLine =
    allowance !== null && !allowance.unlimited ? (
      <p className="mt-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
        {allowance.monthly
          ? t("fridge.quota_month", { left: allowance.monthly.left, limit: allowance.monthly.limit })
          : t("fridge.quota_left", { analyses: allowance.analysesLeft, menus: allowance.menusLeft, total: FREE_FRIDGE_USES.analyses })}
        {allowance.credits > 0 && (
          <span className="mt-0.5 block">{t("fridge.credits_left", { credits: allowance.credits, cost: FRIDGE_CREDIT_COST })}</span>
        )}
      </p>
    ) : null;
  // A Premium member who used the month's uses goes on with credits (the offers would sell them what they have)
  const quotaCard = allowance?.monthly ? (
    <div className="mt-4 rounded-3xl border border-amber-400/40 bg-amber-50 p-5 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100" role="status">
      <p className="text-base font-black">{t("fridge.quota_month_done_title")}</p>
      <p className="mt-1 text-sm leading-relaxed">
        {t("fridge.quota_month_done_text", { limit: allowance.monthly.limit, cost: FRIDGE_CREDIT_COST })}
      </p>
      <Link
        className="mt-4 flex min-h-12 w-full items-center justify-center rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 text-sm font-black text-amber-950 !no-underline shadow-md rtl:bg-gradient-to-l"
        href={`/${currentLocale}/profile#credits`}
      >
        {t("fridge.buy_credits")}
      </Link>
    </div>
  ) : (
    <PremiumLockCard
      className="mt-4"
      feature="fridge"
      secondary={{ href: `/${currentLocale}/profile#credits`, label: t("fridge.buy_credits") }}
      text={t("fridge.quota_done_text", { total: FREE_FRIDGE_USES.analyses, cost: FRIDGE_CREDIT_COST, premium: PREMIUM_FRIDGE_MONTHLY_USES })}
    />
  );

  return (
    <div className="space-y-4">
      {busy && <FridgeProgress mode={busy} />}

      {step === "photos" && <ModeSwitch disabled={busy !== null} onChange={switchMode} value={mode} />}

      {step === "photos" && (
        <Section title={mode === "plate" ? t("fridge.plate.photo_title") : t("fridge.photo_title")}>
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{mode === "plate" ? t("fridge.plate.photo_hint") : t("fridge.photo_hint")}</p>
          <div className="grid grid-cols-2 gap-3">
            <button className={secondaryButton} disabled={busy !== null} onClick={() => cameraInput.current?.click()} type="button">
              <Camera aria-hidden className="h-5 w-5 text-emerald-600" />
              {t("fridge.take_photo")}
            </button>
            <button className={secondaryButton} disabled={busy !== null} onClick={() => galleryInput.current?.click()} type="button">
              <ImagePlus aria-hidden className="h-5 w-5 text-emerald-600" />
              {t("fridge.pick_photos")}
            </button>
          </div>
          {/* capture opens the rear camera on phones; the second input opens the gallery (several photos at once) */}
          <input
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(event) => {
              void addFiles(event.target.files);
              event.target.value = "";
            }}
            ref={cameraInput}
            type="file"
          />
          <input
            accept="image/*"
            className="hidden"
            multiple
            onChange={(event) => {
              void addFiles(event.target.files);
              event.target.value = "";
            }}
            ref={galleryInput}
            type="file"
          />

          {photos.length > 0 && (
            <ul className="mt-4 grid grid-cols-3 gap-2">
              {photos.map((photo, index) => (
                <li className="relative aspect-square overflow-hidden rounded-2xl bg-slate-100 dark:bg-slate-900" key={photo.previewUrl.slice(-40)}>
                  <img alt="" className="h-full w-full object-cover" src={photo.previewUrl} />
                  <button
                    aria-label={String(t("fridge.remove_photo", { n: index + 1 }))}
                    className="absolute end-1 top-1 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white"
                    onClick={() => setPhotos(photos.filter((_, other) => other !== index))}
                    type="button"
                  >
                    <X aria-hidden className="h-5 w-5" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {/* A plate spends a photo analysis, like the ingredients */}
          {!canAnalyze ? (
            quotaCard
          ) : mode === "plate" ? (
            <button className={cn(primaryButton, "mt-4")} disabled={photos.length === 0 || busy !== null} onClick={estimatePlate} type="button">
              {busy === "plate" ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <Flame aria-hidden className="h-5 w-5" />}
              {busy === "plate" ? t("fridge.plate.estimating") : t("fridge.plate.estimate")}
            </button>
          ) : (
            <button className={cn(primaryButton, "mt-4")} disabled={photos.length === 0 || busy !== null} onClick={analyze} type="button">
              {busy === "detect" ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <Sparkles aria-hidden className="h-5 w-5" />}
              {busy === "detect" ? t("fridge.analyzing") : t("fridge.analyze")}
            </button>
          )}
          {quotaLine}
          {errorNotice}
          {mode === "ingredients" && (
            <button
              className="mt-3 w-full text-center text-sm font-semibold text-emerald-700 underline-offset-4 hover:underline dark:text-emerald-300"
              disabled={busy !== null}
              onClick={() => {
                setError(null);
                setStep("ingredients");
              }}
              type="button"
            >
              {t("fridge.no_photo")}
            </button>
          )}
          <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">{t("fridge.photo_privacy")}</p>
        </Section>
      )}

      {step === "plate" && estimate && (
        <div className="scroll-mt-24 space-y-4" id="fridge-plate">
          <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800/60">
            <div className="bg-gradient-to-br from-emerald-50 to-amber-50 p-4 dark:from-emerald-500/10 dark:to-amber-500/10 sm:p-5 rtl:bg-gradient-to-bl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">{t("fridge.plate.result_label")}</p>
                <span className={cn("rounded-full px-3 py-1 text-xs font-bold", CONFIDENCE_TONE[estimate.confidence])}>{confidenceLabel[estimate.confidence]}</span>
              </div>
              <h2 className="mt-1 break-words text-xl font-black leading-snug text-slate-900 dark:text-white" dir="auto">
                {estimate.name}
              </h2>
              {estimate.description && (
                <p className="mt-1 break-words text-sm text-slate-600 dark:text-slate-300" dir="auto">
                  {estimate.description}
                </p>
              )}
              {estimate.portion && (
                <p className="mt-2 break-words text-sm font-semibold text-slate-700 dark:text-slate-200">{t("fridge.plate.portion", { portion: estimate.portion })}</p>
              )}
              <div className="mt-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 p-4 text-emerald-950 rtl:bg-gradient-to-l">
                <p className="text-xs font-bold uppercase tracking-wide">{t("fridge.plate.total")}</p>
                <p className="text-4xl font-black tabular-nums">{t("fridge.kcal", { n: estimate.total.calories })}</p>
              </div>
              <div className="mt-3">
                <Macros value={estimate.total} />
              </div>
            </div>
            <div className="p-4 sm:p-5">
              <h3 className="font-black text-slate-900 dark:text-white">{t("fridge.plate.components_title")}</h3>
              <ul className="mt-1 divide-y divide-slate-100 dark:divide-slate-700/60">
                {estimate.components.map((item, index) => (
                  <li className="flex items-center gap-3 py-2.5" key={`${item.name}-${index}`}>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-semibold text-slate-800 dark:text-slate-100" dir="auto">
                        {item.name}
                      </span>
                      {item.quantity && (
                        <span className="block break-words text-xs text-slate-500 dark:text-slate-400" dir="auto">
                          {item.quantity}
                        </span>
                      )}
                    </span>
                    <span className="flex-none font-black tabular-nums text-slate-900 dark:text-white">{t("fridge.kcal", { n: item.calories })}</span>
                  </li>
                ))}
              </ul>
              {estimate.note && (
                <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-100" dir="auto">
                  {estimate.note}
                </p>
              )}
              {plateReport && (
                <AiReportButton
                  className="mt-2"
                  excerpt={plateReport.text}
                  key={plateReport.key}
                  label={t("fridge.report.label_plate")}
                  namespace="fridge"
                  reportKey={plateReport.key}
                  source="chef"
                />
              )}
            </div>
          </article>
          <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t("fridge.estimate_note")}</p>
          <button className={cn(secondaryButton, "w-full")} disabled={busy !== null} onClick={restart} type="button">
            <Camera aria-hidden className="h-5 w-5" />
            {t("fridge.restart")}
          </button>
        </div>
      )}

      {(step === "ingredients" || step === "results") && (
        <Section title={t("fridge.ingredients_title")}>
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{t("fridge.ingredients_hint")}</p>
          {note && <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">{note}</p>}
          {ingredients.length === 0 ? (
            <p className="mb-3 text-sm font-semibold text-slate-500 dark:text-slate-400">{t("fridge.no_ingredients")}</p>
          ) : (
            <ul className="mb-3 flex flex-wrap gap-2">
              {ingredients.map((item) => (
                <li className="inline-flex min-h-10 items-center gap-1 rounded-full bg-emerald-100 ps-3 text-sm font-semibold text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100" key={item}>
                  <span dir="auto">{item}</span>
                  <button
                    aria-label={String(t("fridge.remove_ingredient", { name: item }))}
                    className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-emerald-200 dark:hover:bg-emerald-500/30"
                    onClick={() => setIngredients(ingredients.filter((other) => other !== item))}
                    type="button"
                  >
                    <X aria-hidden className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              addIngredient();
            }}
          >
            <input
              className="min-h-12 min-w-0 flex-1 rounded-2xl border border-slate-300 bg-transparent px-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-600 dark:text-white"
              maxLength={FRIDGE_LIMITS.maxIngredientLength}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={t("fridge.add_placeholder")}
              value={draft}
            />
            <button className={cn(secondaryButton, "flex-none")} type="submit">
              <Plus aria-hidden className="h-5 w-5" />
              {t("fridge.add")}
            </button>
          </form>

          <div className="mt-5 space-y-4">
            <div>
              <p className="mb-2 text-sm font-bold text-slate-700 dark:text-slate-200">{t("fridge.goal_label")}</p>
              <div className="flex flex-wrap gap-2">
                {FRIDGE_GOALS.map((item) => (
                  <button aria-pressed={goal === item} className={chip(goal === item)} key={item} onClick={() => setGoal(item)} type="button">
                    {goalLabel[item]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-bold text-slate-700 dark:text-slate-200">{t("fridge.diet_label")}</p>
              <div className="flex flex-wrap gap-2">
                {FRIDGE_DIETS.map((item) => (
                  <button aria-pressed={diet === item} className={chip(diet === item)} key={item} onClick={() => setDiet(item)} type="button">
                    {dietLabel[item]}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-sm font-bold text-slate-700 dark:text-slate-200" id="fridge-servings">
                  {t("fridge.servings_label")}
                </p>
                <div aria-labelledby="fridge-servings" className="flex items-center gap-3" role="group">
                  <button
                    aria-label="−"
                    className={cn(secondaryButton, "w-12 flex-none text-xl")}
                    disabled={servings <= 1}
                    onClick={() => setServings(servings - 1)}
                    type="button"
                  >
                    −
                  </button>
                  <span className="min-w-8 text-center text-2xl font-black tabular-nums text-slate-900 dark:text-white">{servings}</span>
                  <button
                    aria-label="+"
                    className={cn(secondaryButton, "w-12 flex-none text-xl")}
                    disabled={servings >= FRIDGE_LIMITS.maxServings}
                    onClick={() => setServings(servings + 1)}
                    type="button"
                  >
                    +
                  </button>
                </div>
              </div>
              <label className="block">
                <span className="mb-2 block text-sm font-bold text-slate-700 dark:text-slate-200">{t("fridge.calories_label")}</span>
                <input
                  className="min-h-12 w-full rounded-2xl border border-slate-300 bg-transparent px-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-600 dark:text-white"
                  inputMode="numeric"
                  max={FRIDGE_LIMITS.maxCalories}
                  min={FRIDGE_LIMITS.minCalories}
                  onChange={(event) => setCalories(westernDigits(event.target.value).replace(/\D/g, "").slice(0, 4))}
                  placeholder={t("fridge.calories_placeholder")}
                  type="text"
                  value={calories}
                />
                {calorieOutOfRange ? (
                  <span className="mt-1 block text-xs font-semibold text-red-600 dark:text-red-400" role="alert">
                    {t("fridge.calories_range", { min: FRIDGE_LIMITS.minCalories, max: FRIDGE_LIMITS.maxCalories })}
                  </span>
                ) : (
                  <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{t("fridge.calories_hint")}</span>
                )}
              </label>
            </div>
          </div>

          {canCook ? (
            <button
              className={cn(primaryButton, "mt-5")}
              disabled={ingredients.length === 0 || busy !== null || calorieOutOfRange}
              onClick={cook}
              type="button"
            >
              {busy === "cook" ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <ChefHat aria-hidden className="h-5 w-5" />}
              {busy === "cook" ? t("fridge.cooking") : t("fridge.cook")}
            </button>
          ) : (
            quotaCard
          )}
          {quotaLine}
          {step === "ingredients" && errorNotice}
          <button className={cn(secondaryButton, "mt-3 w-full")} disabled={busy !== null} onClick={restart} type="button">
            <Camera aria-hidden className="h-5 w-5" />
            {t("fridge.retake")}
          </button>
        </Section>
      )}

      {step === "results" && plan && (
        <div className="scroll-mt-24 space-y-4" id="fridge-results">
          <Section title={t("fridge.menu_title")}>
            <ul className="divide-y divide-slate-100 dark:divide-slate-700/60">
              {plan.dayMenu.meals.map((meal, index) => (
                <li className="flex items-center gap-3 py-2.5" key={`${meal.mealType}-${index}`}>
                  <span className="w-28 flex-none text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">{mealLabel(meal.mealType)}</span>
                  <span className="min-w-0 flex-1 font-semibold text-slate-800 dark:text-slate-100" dir="auto">
                    {meal.dish}
                  </span>
                  <span className="flex-none font-black tabular-nums text-slate-900 dark:text-white">{t("fridge.kcal", { n: meal.calories })}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 p-4 text-emerald-950 rtl:bg-gradient-to-l">
              <p className="text-xs font-bold uppercase tracking-wide">{t("fridge.menu_total")}</p>
              <p className="text-3xl font-black tabular-nums">{t("fridge.kcal", { n: plan.dayMenu.total.calories })}</p>
              <p className="mt-1 text-sm font-semibold">
                {t("fridge.protein")} {t("fridge.grams", { n: plan.dayMenu.total.proteinG })} · {t("fridge.carbs")} {t("fridge.grams", { n: plan.dayMenu.total.carbsG })} ·{" "}
                {t("fridge.fat")} {t("fridge.grams", { n: plan.dayMenu.total.fatG })}
              </p>
            </div>
            {plan.dayMenu.summary && <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{plan.dayMenu.summary}</p>}
            {reports && (
              <AiReportButton
                className="mt-2"
                excerpt={reports.menu.text}
                key={reports.menu.key}
                label={t("fridge.report.label_menu")}
                namespace="fridge"
                reportKey={reports.menu.key}
                source="chef"
              />
            )}
          </Section>

          <Section title={t("fridge.dishes_title")}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {plan.dishes.map((dish, index) => (
                <DishCard dish={dish} key={`${dish.name}-${index}`} mealLabel={mealLabel(dish.mealType)} />
              ))}
            </div>
            {reports && (
              <AiReportButton
                className="mt-2"
                excerpt={reports.dishes.text}
                key={reports.dishes.key}
                label={t("fridge.report.label_dishes")}
                namespace="fridge"
                reportKey={reports.dishes.key}
                source="chef"
              />
            )}
          </Section>

          {plan.shoppingTips.length > 0 && (
            <Section title={t("fridge.tips_title")}>
              <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
                {plan.shoppingTips.map((tip) => (
                  <li className="flex gap-2" key={tip}>
                    <ShoppingBasket aria-hidden className="mt-0.5 h-4 w-4 flex-none text-amber-600" />
                    {tip}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t("fridge.estimate_note")}</p>
          <div className="grid grid-cols-2 gap-3">
            <button className={secondaryButton} disabled={busy !== null || !canCook || calorieOutOfRange || ingredients.length === 0} onClick={cook} type="button">
              {busy === "cook" ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <RotateCcw aria-hidden className="h-5 w-5" />}
              {t("fridge.more_ideas")}
            </button>
            <button className={secondaryButton} disabled={busy !== null} onClick={restart} type="button">
              <Trash2 aria-hidden className="h-5 w-5" />
              {t("fridge.restart")}
            </button>
          </div>
          {errorNotice}
        </div>
      )}
    </div>
  );
}
