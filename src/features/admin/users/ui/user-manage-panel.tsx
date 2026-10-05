"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, Coins, Crown, MailCheck, ShieldCheck, Trash2, UserCog, Users } from "lucide-react";

import {
  BAN_DURATION_LABELS,
  BAN_DURATIONS,
  COACH_GRANT_LABELS,
  isBanActive,
  PREMIUM_GRANT_LABELS,
  PREMIUM_GRANTS,
  premiumGrantOf,
  premiumStatus,
  type BanDuration,
} from "../model/user-admin";
import {
  banUserAction,
  deleteUserAction,
  giveAiCreditsAction,
  setAccountTypeAction,
  setCoachGrantAction,
  setPremiumAccessAction,
  setUserRoleAction,
  unbanUserAction,
  verifyEmailAction,
} from "../actions/manage-user.action";

import { cn } from "@/shared/lib/utils";
import { COACH_PLAN_ORDER, PLANS, type CoachPlanKey } from "@/features/billing/model/plans";

export interface ManagedUser {
  id: string;
  email: string;
  role: "admin" | "user";
  accountType: "individual" | "coach";
  emailVerified: boolean;
  isPremium: boolean;
  /** ISO dates: the props cross the server/client boundary */
  premiumUntil: string | null;
  /** Coach plan offered for life (billing/model/coach-grant.ts), or null */
  coachGrant: CoachPlanKey | null;
  banned: boolean;
  banReason: string | null;
  banExpires: string | null;
  ownedPrograms: number;
  /** AI credit balance (Coach IA and Chef IA beyond the free allowance) */
  aiCredits: number;
}

interface UserManagePanelProps {
  user: ManagedUser;
  /** Why role, ban and deletion are locked for this account (your own, or the owner's), or null */
  lockedReason: string | null;
}

type ActionResult = { data?: unknown; serverError?: string; validationErrors?: unknown } | undefined;

const longDate = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" }).format(new Date(iso));

function Section({ icon: Icon, title, children }: { icon: typeof Crown; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-base-300 bg-base-100 p-4 sm:p-5">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-black">
        <Icon aria-hidden className="h-5 w-5 text-amber-500" />
        {title}
      </h2>
      {children}
    </section>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  disabled: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-semibold text-base-content/70">{label}</p>
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-base-200 p-1" role="radiogroup">
        {options.map((option) => (
          <button
            aria-checked={option.value === value}
            className={cn(
              "min-h-11 rounded-xl px-3 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60",
              option.value === value ? "bg-amber-500 text-amber-950 shadow" : "text-base-content/80 hover:bg-base-100",
            )}
            disabled={disabled || option.value === value}
            key={option.value}
            onClick={() => onChange(option.value)}
            role="radio"
            type="button"
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const CREDIT_GIFTS = [20, 100, 300] as const;

/**
 * The admin's controls on one account: role, account type, premium access, coach plan, AI credits, e-mail, ban and
 * deletion.
 */
export function UserManagePanel({ user, lockedReason }: UserManagePanelProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [running, setRunning] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [customUntil, setCustomUntil] = useState("");
  const [banDuration, setBanDuration] = useState<BanDuration>("7d");
  const [banReason, setBanReason] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");

  const now = new Date();
  const premium = premiumStatus({ isPremium: user.isPremium, premiumUntil: user.premiumUntil ? new Date(user.premiumUntil) : null }, now);
  // The button of the access in force is the highlighted one (it was "À vie" whatever the access)
  const currentGrant = premiumGrantOf(premium, now);
  const banActive = isBanActive({ banned: user.banned, banExpires: user.banExpires ? new Date(user.banExpires) : null }, now);
  const busy = pending || running !== null;

  const run = (key: string, success: string, call: () => Promise<ActionResult>, after?: () => void) => {
    setRunning(key);
    setNotice(null);
    call()
      .catch(() => undefined)
      .then((result) => {
        if (result && "data" in result && result.data !== undefined) {
          setNotice({ tone: "ok", text: success });
          if (after) after();
          else startTransition(() => router.refresh());
        } else {
          setNotice({ tone: "error", text: result?.serverError ?? "L'opération a échoué. Réessaie." });
        }
      })
      .finally(() => setRunning(null));
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-4">
      {notice && (
        <p
          aria-live="polite"
          className={cn(
            "rounded-2xl px-4 py-3 text-sm font-semibold",
            notice.tone === "ok" ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200" : "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-200",
          )}
        >
          {notice.text}
        </p>
      )}

      <Section icon={UserCog} title="Rôle et type de compte">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Segmented
            disabled={busy || lockedReason !== null}
            label="Rôle"
            onChange={(role) =>
              run("role", role === "admin" ? "Ce compte est maintenant administrateur." : "Ce compte est maintenant membre.", () =>
                setUserRoleAction({ userId: user.id, role }),
              )
            }
            options={[
              { value: "user", label: "Membre" },
              { value: "admin", label: "Administrateur" },
            ]}
            value={user.role}
          />
          <Segmented
            disabled={busy}
            label="Type de compte"
            onChange={(accountType) =>
              run("type", accountType === "coach" ? "C'est maintenant un compte coach." : "C'est maintenant un compte particulier.", () =>
                setAccountTypeAction({ userId: user.id, accountType }),
              )
            }
            options={[
              { value: "individual", label: "Particulier" },
              { value: "coach", label: "Coach" },
            ]}
            value={user.accountType}
          />
        </div>
        <p className="mt-3 text-xs text-base-content/60">
          Un administrateur a accès à cet espace. Un coach crée des programmes et les envoie par e-mail ; un particulier suit
          ceux qu&apos;il reçoit.
        </p>
        {lockedReason && <p className="mt-2 text-xs font-semibold text-amber-700 dark:text-amber-300">{lockedReason}</p>}
      </Section>

      <Section icon={Crown} title="Accès premium">
        <p className="font-semibold">
          {premium.kind === "none" && "Aucun accès premium."}
          {premium.kind === "lifetime" && "Premium à vie ✨"}
          {premium.kind === "until" && `Premium jusqu'au ${longDate(premium.until.toISOString())}.`}
          {premium.kind === "expired" && `Accès premium terminé le ${longDate(premium.until.toISOString())}.`}
        </p>
        <p className="mt-1 text-xs text-base-content/60">
          Débloque tout Premium, dont chaque mois 100 messages au Coach IA et 30 analyses photo ou menus du Chef IA (ensuite
          les crédits IA). Une durée part d&apos;aujourd&apos;hui.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PREMIUM_GRANTS.map((grant) => (
            <button
              aria-pressed={grant === currentGrant}
              className={cn("btn min-h-11", grant === currentGrant ? "btn-warning" : "btn-outline")}
              disabled={busy}
              key={grant}
              onClick={() =>
                run(
                  `premium-${grant}`,
                  grant === "lifetime" ? "Accès premium à vie donné." : `Accès premium donné pour ${PREMIUM_GRANT_LABELS[grant]}.`,
                  () => setPremiumAccessAction({ userId: user.id, grant }),
                )
              }
              type="button"
            >
              {running === `premium-${grant}` ? <span className="loading loading-spinner loading-sm" /> : PREMIUM_GRANT_LABELS[grant]}
            </button>
          ))}
        </div>
        <form
          className="mt-3 flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!customUntil) return;
            run("premium-custom", `Accès premium donné jusqu'au ${longDate(`${customUntil}T12:00:00Z`)}.`, () =>
              setPremiumAccessAction({ userId: user.id, grant: "custom", until: customUntil }),
            );
          }}
        >
          <label className="form-control min-w-0 flex-1">
            <span className="label-text text-sm">Ou jusqu&apos;à une date précise</span>
            <input
              className="input input-bordered w-full"
              min={today}
              onChange={(event) => setCustomUntil(event.target.value)}
              required
              type="date"
              value={customUntil}
            />
          </label>
          <button className="btn btn-outline min-h-11" disabled={busy || !customUntil} type="submit">
            Valider
          </button>
        </form>
        {(premium.kind === "lifetime" || premium.kind === "until") && (
          <button
            className="btn btn-ghost btn-sm mt-3 text-red-600"
            disabled={busy}
            onClick={() => run("premium-none", "Accès premium retiré.", () => setPremiumAccessAction({ userId: user.id, grant: "none" }))}
            type="button"
          >
            Retirer l&apos;accès premium
          </button>
        )}
      </Section>

      <Section icon={Users} title="Formule Coach offerte">
        <p className="font-semibold">
          {user.coachGrant ? `${COACH_GRANT_LABELS[user.coachGrant]} offert à vie ✨` : "Aucune formule Coach offerte."}
        </p>
        <p className="mt-1 text-xs text-base-content/60">
          Comme un abonnement Coach, sans paiement : Premium inclus, envoi de programmes et alertes des élèves. Utile pour le compte
          de test des stores. Passe aussi le compte en type « Coach » pour qu&apos;il voie les outils coach.
        </p>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {COACH_PLAN_ORDER.map((plan) => {
            const students = PLANS[plan].maxStudents;
            return (
              <button
                className={cn("btn min-h-11", user.coachGrant === plan ? "btn-warning" : "btn-outline")}
                disabled={busy || user.coachGrant === plan}
                key={plan}
                onClick={() =>
                  run(`coach-${plan}`, `${COACH_GRANT_LABELS[plan]} offert à vie.`, () => setCoachGrantAction({ userId: user.id, plan }))
                }
                type="button"
              >
                {running === `coach-${plan}` ? (
                  <span className="loading loading-spinner loading-sm" />
                ) : (
                  `${COACH_GRANT_LABELS[plan]} · ${students === null ? "élèves illimités" : `${students} élèves`}`
                )}
              </button>
            );
          })}
        </div>
        {user.coachGrant && (
          <button
            className="btn btn-ghost btn-sm mt-3 text-red-600"
            disabled={busy}
            onClick={() => run("coach-none", "Formule Coach retirée.", () => setCoachGrantAction({ userId: user.id, plan: "none" }))}
            type="button"
          >
            Retirer la formule Coach
          </button>
        )}
      </Section>

      <Section icon={Coins} title="Crédits IA">
        <p className="font-semibold">
          Solde : {user.aiCredits} crédit{user.aiCredits > 1 ? "s" : ""}
        </p>
        <p className="mt-1 text-xs text-base-content/60">
          Utilisés après les messages et analyses offerts (ou ceux du mois avec Premium) : 1 crédit par message au Coach IA, 5
          par analyse ou menu du Chef IA. Les crédits offerts s&apos;ajoutent au solde et n&apos;expirent pas.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {CREDIT_GIFTS.map((credits) => (
            <button
              className="btn btn-outline min-h-11"
              disabled={busy}
              key={credits}
              onClick={() =>
                run(`credits-${credits}`, `${credits} crédits offerts.`, () => giveAiCreditsAction({ userId: user.id, credits }))
              }
              type="button"
            >
              {running === `credits-${credits}` ? <span className="loading loading-spinner loading-sm" /> : `+${credits}`}
            </button>
          ))}
        </div>
      </Section>

      {!user.emailVerified && (
        <Section icon={MailCheck} title="Adresse e-mail">
          <p className="text-sm text-base-content/70">
            Cette personne n&apos;a pas encore cliqué sur le lien de confirmation : elle ne peut pas se connecter avec son mot de passe.
          </p>
          <button
            className="btn btn-outline mt-3 min-h-11"
            disabled={busy}
            onClick={() => run("verify", "Adresse e-mail confirmée : la personne peut se connecter.", () => verifyEmailAction({ userId: user.id }))}
            type="button"
          >
            Confirmer l&apos;e-mail à sa place
          </button>
        </Section>
      )}

      <Section icon={Ban} title="Bannissement">
        {banActive ? (
          <>
            <p className="font-semibold text-red-700 dark:text-red-300">
              {user.banExpires ? `Banni jusqu'au ${longDate(user.banExpires)}.` : "Banni définitivement."}
            </p>
            {user.banReason && <p className="mt-1 text-sm text-base-content/70">Motif : {user.banReason}</p>}
            <button
              className="btn btn-outline mt-3 min-h-11"
              disabled={busy}
              onClick={() => run("unban", "Bannissement levé : la personne peut se reconnecter.", () => unbanUserAction({ userId: user.id }))}
              type="button"
            >
              <ShieldCheck aria-hidden className="h-4 w-4" />
              Lever le bannissement
            </button>
          </>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!window.confirm(`Bannir ${user.email} (${BAN_DURATION_LABELS[banDuration].toLowerCase()}) ?`)) return;
              run("ban", "Compte banni : la personne est déconnectée et ne peut plus se connecter.", () =>
                banUserAction({ userId: user.id, duration: banDuration, reason: banReason || undefined }),
              );
            }}
          >
            <p className="text-sm text-base-content/70">
              La personne est déconnectée tout de suite (web et appli) et ne peut plus se connecter jusqu&apos;à la fin du bannissement.
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
              <input
                className="input input-bordered w-full min-w-0"
                disabled={lockedReason !== null}
                maxLength={300}
                onChange={(event) => setBanReason(event.target.value)}
                placeholder="Motif (facultatif)"
                value={banReason}
              />
              <select
                aria-label="Durée"
                className="select select-bordered w-full"
                disabled={lockedReason !== null}
                onChange={(event) => setBanDuration(event.target.value as BanDuration)}
                value={banDuration}
              >
                {(Object.keys(BAN_DURATIONS) as BanDuration[]).map((duration) => (
                  <option key={duration} value={duration}>
                    {BAN_DURATION_LABELS[duration]}
                  </option>
                ))}
              </select>
            </div>
            <button className="btn btn-error min-h-11" disabled={busy || lockedReason !== null} type="submit">
              {running === "ban" ? <span className="loading loading-spinner loading-sm" /> : <Ban aria-hidden className="h-4 w-4" />}
              Bannir
            </button>
            {lockedReason && <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">{lockedReason}</p>}
          </form>
        )}
      </Section>

      <Section icon={Trash2} title="Supprimer le compte">
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            run(
              "delete",
              "Compte supprimé.",
              () => deleteUserAction({ userId: user.id, confirmEmail }),
              () => {
                router.push("/admin/users");
                router.refresh();
              },
            );
          }}
        >
          <p className="text-sm text-base-content/70">
            Définitif : le compte, ses séances, ses courses
            {user.ownedPrograms > 0 && `, ses ${user.ownedPrograms} programme${user.ownedPrograms > 1 ? "s" : ""} (et les inscriptions de ses élèves)`}{" "}
            sont effacés. Pour confirmer, tape son adresse e-mail.
          </p>
          <input
            autoComplete="off"
            className="input input-bordered w-full min-w-0"
            disabled={lockedReason !== null}
            onChange={(event) => setConfirmEmail(event.target.value)}
            placeholder={user.email}
            type="email"
            value={confirmEmail}
          />
          <button
            className="btn btn-error btn-outline min-h-11"
            disabled={busy || lockedReason !== null || confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()}
            type="submit"
          >
            {running === "delete" ? <span className="loading loading-spinner loading-sm" /> : <Trash2 aria-hidden className="h-4 w-4" />}
            Supprimer définitivement
          </button>
          {lockedReason && <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">{lockedReason}</p>}
        </form>
      </Section>
    </div>
  );
}
