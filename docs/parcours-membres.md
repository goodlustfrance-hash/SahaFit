# Parcours des membres (admin)

La page **Admin → Parcours des membres** (`/admin/funnel`) montre ce que font les comptes créés sur une période : de
l'inscription à la première séance, au retour et à l'abonnement. Elle n'utilise que SahaFit lui-même : aucun outil
d'une autre société, aucun cookie, aucun identifiant, aucune donnée personnelle nouvelle. La politique de
confidentialité (section « Les statistiques du service ») et les déclarations des boutiques restent donc exactes.

- Page : `app/[locale]/(admin)/admin/funnel/page.tsx` (français seulement, comme le reste de l'admin ; réservée aux
  admins, par le layout et par la page).
- Règles pures et testées : `src/features/admin/funnel/model/` (périodes, classement des activités, calculs).
- Requêtes : `src/features/admin/funnel/server/member-funnel.server.ts` (quelques colonnes, par lots de 5 000 comptes).
- Compteurs anonymes : `src/features/usage/` (envoi depuis les pages, enregistrement) et `app/api/usage/route.ts`.

## Les périodes

7, 30 ou 90 jours (aujourd'hui compris), ou **depuis le 28 septembre 2026** (ouverture des paiements), choisies dans
l'adresse (`?period=7`, `30`, `90`, `launch`). Les jours sont des jours UTC, comme les compteurs.

## Ce que veut dire chaque chiffre

La **cohorte** : les comptes créés sur la période, sans les comptes admin. Les pourcentages sont ceux de la cohorte.

| Étape | Ce qui est compté |
|---|---|
| Inscriptions | Les comptes de la cohorte. |
| E-mail confirmé | `emailVerified` aujourd'hui (la date de confirmation n'est pas gardée). |
| Profil sportif rempli | Niveau, objectif et au moins une discipline dans `onboardingPreferences`, aujourd'hui. |
| 1re activité terminée | Une séance terminée (`WorkoutSession.endedAt`), une course terminée (`RunSession`, statut `finished`, non supprimée) ou une séance de programme validée (`UserSessionProgress.completedAt`). |
| Revenu sous 7 jours | Une 2e activité terminée dans les 7 jours après la 1re (le même jour compte). |
| Essai commencé | Un abonnement du site ou d'une boutique avec une fin d'essai, ou en essai (achats de test des boutiques exclus). |
| Abonné payant | Un abonnement `active` ou `past_due` aujourd'hui (site ou boutique, achats de test exclus). |
| Coach IA utilisé | Au moins un message du membre au Coach IA. |
| Chef IA utilisé | Au moins une analyse ou un menu dans les compteurs (`FridgeUsage` gratuits, `AiUsageDay.chefUses` Premium et essai). |

**Module de la 1re activité** : une séance de programme (ou la séance liée à un programme) est « Programme » ; un id
`hiit-…` est « HIIT / Tabata » ; un id `local-…`, ou une séance faite seulement de `sf-heavy-bag-punches` ou
`sf-shadow-boxing`, est « Rounds / combat » ; une séance faite seulement de mouvements `sf-pilates-*` est « Pilates » ;
une course est « Course » ; le reste est « Séance sur mesure ». Le revenu est aussi donné par module de départ.

Le revenu mensuel reste sur la page **Paiements**.

## Les compteurs anonymes du site

Table `usage_counters` : un total par jour (UTC), événement et étiquette, rien d'autre.

| Événement | Envoyé par | Étiquette |
|---|---|---|
| `visit` | L'accueil des visiteurs et `/decouvrir`, une fois par chargement de page | `?ref=` ou `?utm_source=` du lien, sinon le site d'origine (`google.com`…), sinon `direct` |
| `guest_start`, `guest_finish` | La séance sur mesure et les rounds sans compte | `builder`, `rounds` |
| `paywall` | Une carte ou une fenêtre « réservé à Premium » affichée | La fonction (`gps`, `heart_live`, `bag_levels`, `programs`, `fridge`, `coach`) |
| `offers` | La page `/abonnement` | Son `?from=` (le verrou d'origine), sinon `direct` |
| `signup` | Le serveur, à la création de chaque compte | `email`, `google`, `apple` |
| `signup_source` | Le serveur, à l'inscription par e-mail sur le site | Le `?ref=` porté par les liens d'inscription de l'accueil, sinon vide |

- Une étiquette est en minuscules, `[a-z0-9_.-]`, 40 caractères au plus ; toute autre valeur devient `other`.
- `signup` et `signup_source` ne sont jamais acceptés de `POST /api/usage` : seul le serveur les compte.
- `POST /api/usage` répond toujours 204 et ne compte que les pages de SahaFit dans un navigateur : ni les applications
  (agent utilisateur `SahaFitApp/`, et les pages n'envoient rien dans l'app), ni les robots, ni un autre site
  (`Sec-Fetch-Site: same-origin` ou une origine de confiance), et au plus 60 comptes par connexion et par heure.
- Rien n'est gardé sur l'appareil : la source d'une visite ne passe que dans les liens d'inscription de la même page
  (`?ref=`), jusqu'au champ caché du formulaire.

Pour suivre une campagne, partage l'accueil avec `?ref=nom-de-la-campagne` (par exemple
`https://saha-fit.com/fr?ref=instagram`). Un lien vers le domaine seul (`https://saha-fit.com/?ref=instagram`) garde
aussi sa source : la redirection vers la langue du visiteur conserve le `?ref=`. Sur la page, une source vue moins de
3 fois sur la période, ou au-delà des 15 premières, est rangée dans « Autres ».

## Les limites

- **Non mesurés** : les vidéos guidées et la mesure du pouls n'enregistrent rien sur le serveur.
- **Comptes supprimés** : ils disparaissent avec leurs données, ils ne sont plus dans les chiffres.
- **Séances faites sans compte** : elles n'arrivent sur le serveur qu'après l'inscription (et peuvent alors être la 1re
  activité, datée d'avant le compte) ; celles qui ne sont jamais rattachées à un compte ne sont que dans les compteurs.
- **Fenêtre de retour** : pour les inscrits des 7 derniers jours, elle n'est pas finie.
- **Essais en boutique** : la fin d'essai d'un abonnement de boutique disparaît une fois l'abonnement payant.
- **Chef IA** : les usages payés en crédits IA ne laissent pas de compteur.
- **Compteurs anonymes** : des ordres de grandeur. Un robot qui exécute les pages peut passer, un navigateur peut
  bloquer l'envoi, les limites sont gardées par instance du serveur.

## Mise en place (migration)

La table vient de la migration `prisma/migrations/20261021120000_usage_counters`. Vercel n'applique pas les migrations :
lance `node scripts/migrate-neon.mjs` **avant** d'envoyer le code sur `main`. Le code supporte la table absente : les
comptes sont alors perdus (un seul avertissement dans les journaux) et la page dit que la migration manque.
