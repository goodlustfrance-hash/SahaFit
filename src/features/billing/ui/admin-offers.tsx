"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Save } from "lucide-react";

import { updatePlanPriceAction, updateTrialDaysAction } from "../server/admin-billing.action";
import { PLAN_KEYS, PLANS } from "../model/plans";
import { parseEuros, TRIAL_DAYS_MAX, trialDaysLabel } from "../model/offers";

import type { PlanKey } from "../model/plans";
import type { Offers, TrialAudience } from "../model/offers";

type Notice = { tone: "ok" | "error"; text: string } | null;

const PLAN_LABELS: Record<PlanKey, string> = {
  premium_monthly: "Premium mensuel",
  premium_yearly: "Premium annuel",
  coach_starter: "Coach Starter",
  coach_pro: "Coach Pro",
  coach_elite: "Coach Elite",
};
const TRIAL_AUDIENCES: Array<{ audience: TrialAudience; label: string; plan: PlanKey }> = [
  { audience: "athlete", label: "Premium (mensuel et annuel)", plan: "premium_monthly" },
  { audience: "coach", label: "Formules coach", plan: "coach_starter" },
];

const euros = (cents: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);
const typed = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

/**
 * Admin "Paiements": the price of each plan and the length of the free trials, changed in Stripe and shown at once on
 * the subscriptions page. Current subscribers keep the price they pay.
 */
export function AdminOffers({ offers, disabled }: { offers: Offers; disabled: boolean }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [prices, setPrices] = useState(() => Object.fromEntries(PLAN_KEYS.map((plan) => [plan, typed(offers[plan].amountCents)])));
  const [trials, setTrials] = useState<Record<TrialAudience, number>>({
    athlete: offers.premium_monthly.trialDays,
    coach: offers.coach_starter.trialDays,
  });
  const [running, setRunning] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const savePrice = async (plan: PlanKey) => {
    const amountCents = parseEuros(prices[plan]);
    if (amountCents === null) {
      setNotice({ tone: "error", text: `${PLAN_LABELS[plan]} : prix invalide (de 0,50 € à 999,99 €, par exemple 14,99).` });
      return;
    }
    setRunning(plan);
    setNotice(null);
    const result = await updatePlanPriceAction({ plan, amountCents }).catch(() => undefined);
    if (result?.data) {
      setNotice({
        tone: "ok",
        text: result.data.changed
          ? `${PLAN_LABELS[plan]} : ${euros(amountCents)} pour les nouveaux abonnés, visible tout de suite sur le site. ` +
            "Les abonnés actuels gardent leur prix."
          : `${PLAN_LABELS[plan]} était déjà à ${euros(amountCents)}.`,
      });
      startTransition(() => router.refresh());
    } else setNotice({ tone: "error", text: result?.serverError ?? "Le prix n'a pas été changé." });
    setRunning(null);
  };

  const saveTrial = async (audience: TrialAudience, label: string) => {
    setRunning(audience);
    setNotice(null);
    const result = await updateTrialDaysAction({ audience, days: trials[audience] }).catch(() => undefined);
    if (result?.data) {
      setNotice({ tone: "ok", text: `${label} : essai gratuit « ${trialDaysLabel(result.data.days)} » pour les nouveaux abonnés.` });
      startTransition(() => router.refresh());
    } else setNotice({ tone: "error", text: result?.serverError ?? "L'essai n'a pas été changé." });
    setRunning(null);
  };

  const busy = disabled || running !== null;
  return (
    <section className="rounded-3xl border border-base-300 bg-base-100 p-4 sm:p-5">
      <h2 className="text-lg font-black">Prix et essai gratuit</h2>
      <p className="mb-4 text-sm text-base-content/70">
        Prix TTC. Un nouveau prix s&apos;affiche tout de suite sur la page des abonnements et s&apos;applique aux nouveaux abonnés ; les
        abonnés actuels gardent le leur.
      </p>

      <ul className="divide-y divide-base-300">
        {PLAN_KEYS.map((plan) => {
          const changed = parseEuros(prices[plan]) !== offers[plan].amountCents;
          return (
            <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2" key={plan}>
              <span className="min-w-36 flex-1 text-sm">
                <strong>{PLAN_LABELS[plan]}</strong>
                <span className="block text-xs text-base-content/60">
                  Actuel : {euros(offers[plan].amountCents)} / {PLANS[plan].interval === "year" ? "an" : "mois"}
                </span>
              </span>
              <label className="input input-bordered input-sm flex w-32 items-center gap-1">
                <input
                  aria-label={`Nouveau prix ${PLAN_LABELS[plan]}`}
                  className="w-full min-w-0"
                  disabled={busy}
                  inputMode="decimal"
                  onChange={(event) => setPrices((current) => ({ ...current, [plan]: event.target.value }))}
                  value={prices[plan]}
                />
                <span className="text-base-content/60">€</span>
              </label>
              <button className="btn btn-primary btn-sm" disabled={busy || !changed} onClick={() => savePrice(plan)} type="button">
                {running === plan ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <Save aria-hidden className="h-4 w-4" />}
                Enregistrer
              </button>
            </li>
          );
        })}
      </ul>

      <h3 className="mt-5 text-base font-black">Essai gratuit</h3>
      <p className="mb-2 text-sm text-base-content/70">Une seule fois par compte ; rien n&apos;est prélevé pendant l&apos;essai.</p>
      <ul className="divide-y divide-base-300">
        {TRIAL_AUDIENCES.map(({ audience, label, plan }) => (
          <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2" key={audience}>
            <span className="min-w-36 flex-1 text-sm">
              <strong>{label}</strong>
              <span className="block text-xs text-base-content/60">Actuel : {trialDaysLabel(offers[plan].trialDays)}</span>
            </span>
            <select
              aria-label={`Essai gratuit ${label}`}
              className="select select-bordered select-sm w-36"
              disabled={busy}
              onChange={(event) => setTrials((current) => ({ ...current, [audience]: Number(event.target.value) }))}
              value={trials[audience]}
            >
              {Array.from({ length: TRIAL_DAYS_MAX + 1 }, (_, days) => (
                <option key={days} value={days}>
                  {trialDaysLabel(days)}
                </option>
              ))}
            </select>
            <button
              className="btn btn-primary btn-sm"
              disabled={busy || trials[audience] === offers[plan].trialDays}
              onClick={() => saveTrial(audience, label)}
              type="button"
            >
              {running === audience ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <Save aria-hidden className="h-4 w-4" />}
              Enregistrer
            </button>
          </li>
        ))}
      </ul>

      {notice && (
        <p className={notice.tone === "ok" ? "mt-3 text-sm font-semibold text-emerald-700 dark:text-emerald-400" : "mt-3 text-sm font-semibold text-red-600 dark:text-red-400"} role="status">
          {notice.text}
        </p>
      )}
    </section>
  );
}
