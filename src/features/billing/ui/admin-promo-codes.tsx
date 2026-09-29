"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, Dices, LoaderCircle, Plus } from "lucide-react";

import { createPromoCodeAction, setPromoCodeActiveAction } from "../server/admin-billing.action";
import { parseEuros } from "../model/offers";

import type { PromoView } from "../server/promo.server";
import type { PromoInput, PromoTarget } from "../model/promo";

type Notice = { tone: "ok" | "error"; text: string } | null;

const TARGET_LABELS: Record<PromoTarget, string> = { all: "Toutes les offres", premium: "Premium", coach: "Formules coach" };
// No 0/O or 1/I: a code read aloud or copied by hand stays right
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const randomCode = () => {
  const values = crypto.getRandomValues(new Uint32Array(6));
  return `SAHA-${Array.from(values, (value) => CODE_LETTERS[value % CODE_LETTERS.length]).join("")}`;
};
const day = (iso: string) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" }).format(new Date(iso));

/** Admin "Paiements": promo codes for the payment page (create, follow their use, turn them off). */
export function AdminPromoCodes({ codes, disabled }: { codes: PromoView[]; disabled: boolean }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [code, setCode] = useState("");
  const [kind, setKind] = useState<PromoInput["kind"]>("percent");
  const [value, setValue] = useState("20");
  const [duration, setDuration] = useState<PromoInput["duration"]>("once");
  const [months, setMonths] = useState("3");
  const [target, setTarget] = useState<PromoTarget>("all");
  const [maxRedemptions, setMaxRedemptions] = useState("");
  const [lastDay, setLastDay] = useState("");
  const [firstTimeOnly, setFirstTimeOnly] = useState(true);
  const [running, setRunning] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const create = async () => {
    const amount = kind === "percent" ? Number(value.replace(",", ".")) : parseEuros(value);
    if (!amount || amount <= 0 || (kind === "percent" && amount > 100)) {
      setNotice({ tone: "error", text: kind === "percent" ? "Remise en % : de 1 à 100." : "Remise en euros invalide (par exemple 5 ou 4,99)." });
      return;
    }
    setRunning("create");
    setNotice(null);
    const result = await createPromoCodeAction({
      code,
      kind,
      value: amount,
      duration,
      months: duration === "repeating" ? Number(months) || null : null,
      target,
      maxRedemptions: maxRedemptions ? Number(maxRedemptions) : null,
      lastDay: lastDay || null,
      firstTimeOnly,
    }).catch(() => undefined);
    if (result?.data) {
      setNotice({ tone: "ok", text: `Code ${result.data.code} créé : tes membres le saisissent sur la page de paiement.` });
      setCode("");
      startTransition(() => router.refresh());
    } else {
      const invalid = result?.validationErrors ? "Vérifie le code (3 à 30 lettres, chiffres ou tirets) et les champs." : null;
      setNotice({ tone: "error", text: result?.serverError ?? invalid ?? "Le code n'a pas été créé." });
    }
    setRunning(null);
  };

  const toggle = async (promo: PromoView) => {
    setRunning(promo.id);
    setNotice(null);
    const result = await setPromoCodeActiveAction({ id: promo.id, active: !promo.active }).catch(() => undefined);
    if (result?.data) startTransition(() => router.refresh());
    else setNotice({ tone: "error", text: result?.serverError ?? "Le code n'a pas été modifié." });
    setRunning(null);
  };

  const busy = disabled || running !== null;
  const field = "flex flex-col gap-1 text-xs font-bold text-base-content/70";
  return (
    <section className="rounded-3xl border border-base-300 bg-base-100 p-4 sm:p-5">
      <h2 className="text-lg font-black">Codes promo</h2>
      <p className="mb-4 text-sm text-base-content/70">
        Le membre saisit le code dans « Ajouter un code promo » sur la page de paiement. Les élèves qui ont déjà la remise coach de -20 % ne
        peuvent pas en ajouter un.
      </p>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className={field}>
          Code
          <span className="flex gap-2">
            <input
              className="input input-bordered input-sm w-full min-w-0 font-mono uppercase"
              disabled={busy}
              maxLength={30}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="RENTREE20"
              value={code}
            />
            <button aria-label="Générer un code" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setCode(randomCode())} type="button">
              <Dices aria-hidden className="h-4 w-4" />
            </button>
          </span>
        </label>
        <label className={field}>
          Remise
          <span className="flex gap-2">
            <input
              className="input input-bordered input-sm w-full min-w-0"
              disabled={busy}
              inputMode="decimal"
              onChange={(event) => setValue(event.target.value)}
              value={value}
            />
            <select className="select select-bordered select-sm" disabled={busy} onChange={(event) => setKind(event.target.value as PromoInput["kind"])} value={kind}>
              <option value="percent">%</option>
              <option value="amount">€</option>
            </select>
          </span>
        </label>
        <label className={field}>
          Offres concernées
          <select className="select select-bordered select-sm" disabled={busy} onChange={(event) => setTarget(event.target.value as PromoTarget)} value={target}>
            {(Object.keys(TARGET_LABELS) as PromoTarget[]).map((key) => (
              <option key={key} value={key}>
                {TARGET_LABELS[key]}
              </option>
            ))}
          </select>
        </label>
        <label className={field}>
          Durée de la remise
          <span className="flex gap-2">
            <select
              className="select select-bordered select-sm w-full"
              disabled={busy}
              onChange={(event) => setDuration(event.target.value as PromoInput["duration"])}
              value={duration}
            >
              <option value="once">Premier paiement</option>
              <option value="repeating">Plusieurs mois</option>
              <option value="forever">Tant que l&apos;abonnement dure</option>
            </select>
            {duration === "repeating" && (
              <input
                aria-label="Nombre de mois"
                className="input input-bordered input-sm w-20"
                disabled={busy}
                max={24}
                min={1}
                onChange={(event) => setMonths(event.target.value)}
                type="number"
                value={months}
              />
            )}
          </span>
        </label>
        <label className={field}>
          Utilisations maximum (vide = illimité)
          <input
            className="input input-bordered input-sm"
            disabled={busy}
            min={1}
            onChange={(event) => setMaxRedemptions(event.target.value)}
            placeholder="Illimité"
            type="number"
            value={maxRedemptions}
          />
        </label>
        <label className={field}>
          Valable jusqu&apos;au (vide = sans fin)
          <input className="input input-bordered input-sm" disabled={busy} onChange={(event) => setLastDay(event.target.value)} type="date" value={lastDay} />
        </label>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input checked={firstTimeOnly} className="checkbox checkbox-sm" disabled={busy} onChange={(event) => setFirstTimeOnly(event.target.checked)} type="checkbox" />
        Réservé aux nouveaux clients (jamais payé sur SahaFit)
      </label>
      <button className="btn btn-primary btn-sm mt-3" disabled={busy || code.trim().length < 3} onClick={create} type="button">
        {running === "create" ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <Plus aria-hidden className="h-4 w-4" />}
        Créer le code
      </button>

      {notice && (
        <p className={notice.tone === "ok" ? "mt-3 text-sm font-semibold text-emerald-700 dark:text-emerald-400" : "mt-3 text-sm font-semibold text-red-600 dark:text-red-400"} role="status">
          {notice.text}
        </p>
      )}

      {codes.length > 0 && (
        <div className="-mx-4 mt-5 overflow-x-auto px-4">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-xs uppercase text-base-content/60">
              <tr>
                <th className="py-2 text-start">Code</th>
                <th className="py-2 text-start">Remise</th>
                <th className="py-2 text-start">Offres</th>
                <th className="py-2 text-start">Utilisé</th>
                <th className="py-2 text-start">Expire</th>
                <th className="py-2 text-start">État</th>
              </tr>
            </thead>
            <tbody>
              {codes.map((promo) => (
                <tr className="border-t border-base-300" key={promo.id}>
                  <td className="py-2">
                    <span className="inline-flex items-center gap-1 font-mono font-bold">
                      {promo.code}
                      <button
                        aria-label={`Copier ${promo.code}`}
                        className="btn btn-ghost btn-xs"
                        onClick={() => navigator.clipboard?.writeText(promo.code).catch(() => undefined)}
                        type="button"
                      >
                        <Copy aria-hidden className="h-3.5 w-3.5" />
                      </button>
                    </span>
                    {promo.firstTimeOnly && <span className="block text-xs text-base-content/60">nouveaux clients</span>}
                  </td>
                  <td className="py-2">
                    <strong>{promo.discount}</strong>
                    <span className="block text-xs text-base-content/60">{promo.duration}</span>
                  </td>
                  <td className="py-2">{promo.target ? TARGET_LABELS[promo.target] : "—"}</td>
                  <td className="py-2">
                    {promo.redeemed}
                    {promo.maxRedemptions ? ` / ${promo.maxRedemptions}` : ""}
                  </td>
                  <td className="py-2">{promo.expiresAt ? day(promo.expiresAt) : "—"}</td>
                  <td className="py-2">
                    <button className="btn btn-outline btn-xs" disabled={busy} onClick={() => toggle(promo)} type="button">
                      {running === promo.id && <LoaderCircle aria-hidden className="h-3.5 w-3.5 animate-spin" />}
                      {promo.active ? "Actif · désactiver" : "Inactif · réactiver"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
