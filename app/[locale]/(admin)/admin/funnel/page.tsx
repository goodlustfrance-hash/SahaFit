import { redirect } from "next/navigation";
import Link from "next/link";
import { headers } from "next/headers";
import { Funnel } from "lucide-react";
import { UserRole } from "@prisma/client";

import { cn } from "@/shared/lib/utils";
import { storeBillingPlatformFromUserAgent } from "@/shared/lib/native/store-app";
import { CounterList, FunnelSection, FunnelStepRow, formatCount, formatPercent, OTHERS_ROW_LABEL } from "@/features/admin/funnel/ui/funnel-parts";
import { getMemberFunnel, getUsageTotals } from "@/features/admin/funnel/server/member-funnel.server";
import {
  foldLabels,
  guestWorkouts,
  isHiddenInIosApp,
  MAX_SOURCE_LABELS,
  MIN_SOURCE_COUNT,
  OTHERS_ROW,
  usageByLabel,
  type UsageRow,
} from "@/features/admin/funnel/model/usage-totals";
import { FUNNEL_MODULE_LABELS, FUNNEL_STEP_LABELS, FUNNEL_STEPS, RETURN_DAYS, type FunnelStepKey } from "@/features/admin/funnel/model/member-funnel";
import { FUNNEL_PERIOD_LABELS, FUNNEL_PERIODS, funnelPeriodStart, parseFunnelPeriod } from "@/features/admin/funnel/model/funnel-period";
import { serverRequiredUser } from "@/entities/user/model/get-server-session-user";

export const dynamic = "force-dynamic";

interface AdminFunnelPageProps {
  searchParams: Promise<{ period?: string | string[] }>;
}

const day = (date: Date) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "UTC" }).format(date);

/** What each step counts, under its bar. */
const STEP_HINTS: Partial<Record<FunnelStepKey, string>> = {
  verified: "État actuel : la date de confirmation n'est pas gardée.",
  profile: "État actuel : niveau, objectif et disciplines renseignés.",
  activity: "Séance terminée (sur mesure, Pilates, HIIT, rounds), course terminée ou séance de programme validée.",
  returned: `Une 2e activité terminée dans les ${RETURN_DAYS} jours qui suivent la 1re (le même jour compte).`,
  trial: "Un essai sur un abonnement, en cours ou passé (achats de test des boutiques exclus).",
  paying: "Un abonnement payant en cours aujourd'hui (actif, ou paiement en cours de relance).",
};

const SIGNUP_METHOD_LABELS: Record<string, string> = { email: "E-mail", google: "Google", apple: "Apple", other: "Autre" };
const GUEST_LABELS: Record<string, string> = { builder: "Séance sur mesure", rounds: "Rounds (sac, shadow)" };
const FEATURE_LABELS: Record<string, string> = {
  gps: "Course avec GPS",
  heart_live: "Pouls par la caméra",
  bag_levels: "Niveaux des rounds",
  programs: "Programmes",
  fridge: "Chef IA",
  coach: "Formules coach",
  direct: "Sans verrou (lien direct, menu)",
};
const SOURCE_LABELS: Record<string, string> = { direct: "Direct (sans lien ni site d'origine)", other: "Autre (valeur illisible)" };

/**
 * The counters as shown: the visit and sign-up sources only for the MAX_SOURCE_LABELS largest counted at least
 * MIN_SOURCE_COUNT times (a single sign-up cannot be tied to its source), every other one summed in one "Autres" row;
 * in the iPhone app, a label naming Android, the APK, Stripe or Google Play is summed there too, in every list.
 */
function usageCounters(usage: readonly UsageRow[], iosApp: boolean) {
  const hide = iosApp ? isHiddenInIosApp : undefined;
  const sources = { max: MAX_SOURCE_LABELS, min: MIN_SOURCE_COUNT, hide };
  return {
    visits: foldLabels(usageByLabel(usage, "visit"), sources),
    signupMethods: foldLabels(usageByLabel(usage, "signup"), { hide }),
    signupSources: foldLabels(usageByLabel(usage, "signup_source"), sources),
    guests: guestWorkouts(usage, hide),
    paywall: foldLabels(usageByLabel(usage, "paywall"), { hide }),
    offers: foldLabels(usageByLabel(usage, "offers"), { hide }),
  };
}

/** Admin "Parcours des membres": what the accounts created in the period did, and the website's anonymous counters. */
export default async function AdminFunnelPage({ searchParams }: AdminFunnelPageProps) {
  const admin = await serverRequiredUser();
  if (admin.role !== UserRole.admin) redirect("/");

  const period = parseFunnelPeriod((await searchParams).period);
  const now = new Date();
  const start = funnelPeriodStart(period, now);
  const [funnel, usage] = await Promise.all([getMemberFunnel(start), getUsageTotals(start)]);
  // The iPhone app shows nothing about the website's payments (App Store rule 3.1.1), even to an administrator
  const iosApp = storeBillingPlatformFromUserAgent((await headers()).get("user-agent")) === "ios";
  const counters = usage === null ? null : usageCounters(usage, iosApp);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black tracking-tight sm:text-3xl">
          <Funnel aria-hidden className="h-7 w-7 text-amber-500" />
          Parcours des membres
        </h1>
        <p className="text-sm text-base-content/70">
          Ce que font les comptes créés du {day(start)} au {day(now)} (jours UTC), comptes admin exclus. Des totaux seulement, tirés des
          données que le service garde déjà : aucun membre n&apos;est montré un par un.
        </p>
      </div>

      <nav aria-label="Période" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {FUNNEL_PERIODS.map((key) => (
          <Link
            aria-current={key === period ? "page" : undefined}
            className={cn(
              "inline-flex flex-none items-center rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors",
              key === period ? "border-amber-500 bg-amber-500 text-amber-950" : "border-base-300 bg-base-100 text-base-content/80 hover:border-amber-400",
            )}
            href={`/admin/funnel?period=${key}`}
            key={key}
          >
            {FUNNEL_PERIOD_LABELS[key]}
          </Link>
        ))}
      </nav>

      <FunnelSection
        description={`${formatCount(funnel.total)} compte${funnel.total > 1 ? "s" : ""} créé${funnel.total > 1 ? "s" : ""} sur la période. Pourcentages de ces inscriptions.`}
        title="Le parcours"
      >
        <ol className="space-y-4">
          {FUNNEL_STEPS.map((key) => (
            <FunnelStepRow hint={STEP_HINTS[key]} key={key} label={FUNNEL_STEP_LABELS[key]} value={funnel.steps[key]} />
          ))}
        </ol>
        {!iosApp && (
          <p className="mt-4 text-sm">
            Le revenu mensuel est sur la page{" "}
            <Link className="font-semibold text-amber-700 underline underline-offset-2 dark:text-amber-300" href="/admin/billing">
              Paiements
            </Link>
            .
          </p>
        )}
      </FunnelSection>

      <FunnelSection
        description={`Le module de la 1re activité terminée, et la part de ces membres revenus sous ${RETURN_DAYS} jours.`}
        title="Première activité par module"
      >
        <div className="-mx-4 overflow-x-auto px-4">
          <table className="w-full min-w-[480px] text-sm">
            <thead className="text-xs uppercase text-base-content/60">
              <tr>
                <th className="py-2 text-start">Module</th>
                <th className="py-2 text-end">1re activité</th>
                <th className="py-2 text-end">% des inscrits</th>
                <th className="py-2 text-end">Revenus sous {RETURN_DAYS} j</th>
                <th className="py-2 text-end">% du module</th>
              </tr>
            </thead>
            <tbody>
              {funnel.modules.map((row) => (
                <tr className="border-t border-base-300" key={row.module}>
                  <td className="py-2 font-semibold">{FUNNEL_MODULE_LABELS[row.module]}</td>
                  <td className="py-2 text-end tabular-nums">{formatCount(row.first.count)}</td>
                  <td className="py-2 text-end tabular-nums">{formatPercent(row.first.percent)}</td>
                  <td className="py-2 text-end tabular-nums">{formatCount(row.returned.count)}</td>
                  <td className="py-2 text-end tabular-nums">{formatPercent(row.returned.percent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </FunnelSection>

      <FunnelSection title="Outils IA">
        <ul className="space-y-4">
          <FunnelStepRow hint="Au moins un message envoyé au Coach IA." label="Coach IA utilisé" value={funnel.coachAi} />
          <FunnelStepRow
            hint="Au moins une analyse photo ou un menu (compteurs gratuits ou Premium ; les usages payés en crédits ne sont pas comptés)."
            label="Chef IA utilisé"
            value={funnel.chefAi}
          />
        </ul>
      </FunnelSection>

      <FunnelSection
        description="Totaux par jour, sans cookie ni identifiant, envoyés par les pages du site (les applications n'en envoient aucun) ; les inscriptions sont comptées par le serveur à la création du compte."
        title="Compteurs anonymes du site"
      >
        {counters === null ? (
          <p className="rounded-2xl border border-dashed border-amber-400 p-4 text-sm">
            Les compteurs ne sont pas encore lisibles : la migration <code>usage_counters</code> n&apos;est pas appliquée à la base (
            <code>node scripts/migrate-neon.mjs</code>).
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <CounterList labels={SOURCE_LABELS} rows={counters.visits} title="Visites de l'accueil par source" />
            <CounterList labels={SIGNUP_METHOD_LABELS} rows={counters.signupMethods} title="Inscriptions par méthode" />
            <CounterList
              labels={{ ...SOURCE_LABELS, "": "Sans lien suivi (ni ref ni utm_source)" }}
              rows={counters.signupSources}
              title="Inscriptions par e-mail, par source"
            />
            <div className="min-w-0 rounded-2xl border border-base-300 p-3">
              <h3 className="text-sm font-bold">Séances sans compte</h3>
              {counters.guests.length === 0 ? (
                <p className="mt-2 text-sm text-base-content/60">Rien sur la période.</p>
              ) : (
                <ul className="mt-2 space-y-1 text-sm">
                  {counters.guests.map((row) => (
                    <li className="flex min-w-0 items-baseline justify-between gap-3" key={row.label}>
                      <span className="min-w-0 truncate">
                        {row.label === OTHERS_ROW ? OTHERS_ROW_LABEL : (GUEST_LABELS[row.label] ?? (row.label || "(aucune)"))}
                      </span>
                      <span className="flex-none tabular-nums">
                        {formatCount(row.started)} commencée{row.started > 1 ? "s" : ""} · {formatCount(row.finished)} terminée
                        {row.finished > 1 ? "s" : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <CounterList labels={FEATURE_LABELS} rows={counters.paywall} title="Offres verrouillées vues, par fonction" />
            <CounterList labels={FEATURE_LABELS} rows={counters.offers} title="Page des offres, par origine" />
          </div>
        )}
      </FunnelSection>

      <FunnelSection title="À savoir">
        <ul className="list-disc space-y-1 ps-5 text-sm text-base-content/80">
          <li>Non mesurés : les vidéos guidées et la mesure du pouls n&apos;enregistrent rien sur le serveur.</li>
          <li>Les comptes supprimés ont disparu avec leurs données : ils ne sont plus dans ces chiffres.</li>
          <li>
            Une séance faite sans compte n&apos;arrive sur le serveur qu&apos;après l&apos;inscription : elle peut alors être la 1re
            activité, datée d&apos;avant le compte.
          </li>
          <li>
            Pour les inscrits des {RETURN_DAYS} derniers jours, la fenêtre « revenu » n&apos;est pas finie : le chiffre peut encore monter.
          </li>
          <li>Un essai pris dans une boutique d&apos;applications n&apos;est plus visible une fois devenu payant.</li>
          <li>
            Les compteurs anonymes sont des ordres de grandeur : un robot peut passer, un navigateur bloquer l&apos;envoi, et une source
            n&apos;est suivie que par un lien avec ?ref= ou ?utm_source=.
          </li>
          <li>
            Sources : les {MAX_SOURCE_LABELS} plus fréquentes seulement, et une source comptée moins de {MIN_SOURCE_COUNT} fois va dans
            « Autres », pour qu&apos;une inscription ne puisse pas être reliée à sa source.
          </li>
        </ul>
      </FunnelSection>
    </div>
  );
}
