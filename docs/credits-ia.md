# Crédits IA (Coach IA et Chef IA)

Les crédits servent quand les utilisations gratuites sont épuisées :

- **Coach IA** : 1 crédit par message, une fois les messages offerts utilisés (20 avec le compte gratuit, une seule
  fois ; 100 par mois avec Premium) ;
- **Chef IA** : 5 crédits par analyse photo (frigo ou assiette) ou par menu, une fois les utilisations offertes
  utilisées (2 analyses et 2 menus avec le compte gratuit ; 30 par mois avec Premium).

Un crédit pris pour une demande qui échoue est rendu tout seul. Les crédits n'expirent pas. Le solde se voit sur la
page **Profil → Mes crédits IA**, avec les 3 packs à acheter.

| Pack | Prix sur le site | Identifiant du produit dans les stores |
|---|---|---|
| 100 crédits | 2,99 € | `sahafit_credits_100` |
| 300 crédits | 6,99 € | `sahafit_credits_300` |
| 1 000 crédits | 19,99 € | `sahafit_credits_1000` |

Les prix du site sont dans le code (`src/features/ai-credits/model/credits.ts`). Le site et l'application Android
paient avec Stripe à ces prix ; seule l'application iPhone vend les packs dans l'App Store, au prix réglé dans App Store
Connect (voir [billing.md](billing.md)).

L'administrateur peut aussi offrir des crédits : **Admin → Inscrits → (le membre) → Crédits IA** (+20, +100 ou +300).

## 1. Site et application Android (Stripe)

Rien à créer dans Stripe : le paiement unique est créé à chaque achat, au prix du pack. Dans l'application Android, la
page de paiement s'ouvre dans un onglet Chrome puis ramène le membre dans l'application ([billing.md](billing.md)).

Une seule chose à vérifier : dans Stripe → **Développeurs → Webhooks** → le webhook
`https://saha-fit.com/api/stripe/webhook` → **Événements écoutés**, ajoute
`checkout.session.async_payment_succeeded` s'il n'y est pas déjà (à côté de `checkout.session.completed` et des
`customer.subscription.*`). Il crédite les paiements confirmés plus tard (virement, certains moyens de paiement).

## 2. Google Play Console (plus utilisé)

Le compte Google Play a été fermé : l'application Android s'installe depuis saha-fit.com et paie avec Stripe. Rien n'est
à créer dans Google Play. La procédure ci-dessous reste pour mémoire ; le serveur lit toujours, via RevenueCat, les
packs achetés sur Google Play avant la fermeture.

1. **Monétiser avec Play → Produits → Produits ponctuels** (anciennement « Produits intégrés à l'application ») →
   **Créer un produit ponctuel**, trois fois :

   | ID du produit | Nom | Description | Prix (France) |
   |---|---|---|---|
   | `sahafit_credits_100` | 100 crédits IA | 100 messages au Coach IA ou 20 analyses du Chef IA | 2,99 € |
   | `sahafit_credits_300` | 300 crédits IA | 300 messages au Coach IA ou 60 analyses du Chef IA | 6,99 € |
   | `sahafit_credits_1000` | 1 000 crédits IA | 1 000 messages au Coach IA ou 200 analyses du Chef IA | 19,99 € |

   **Icône** (facultative, sans texte ni logo comme Google le demande) : `docs/play-store/credits/credits-100.png`,
   `credits-300.png` et `credits-1000.png` (PNG 32 bits, 1024 × 1024).
2. Pour chacun : ajoute une **option d'achat** « Acheter », avec le prix, disponible dans tous les pays, puis
   **Activer** l'option d'achat **et** le produit (les deux doivent être « Actif »). Ce sont des produits
   **consommables** : on peut en acheter plusieurs fois (l'application les consomme, RevenueCat s'en charge).
3. Un produit tout juste activé peut mettre quelques heures à apparaître dans l'application. Tant qu'il manque, sa
   carte reste grisée avec un trait à la place du prix, et la ligne « Détail » dit lesquels Google n'a pas renvoyés
   (« 0/3 · sahafit_credits_100, … »).

## 3. App Store Connect

1. **SahaFit → Monétisation → Achats intégrés** → **+** → type **Consommable**, trois fois, avec ces identifiants :

   | Nom de référence | Identifiant du produit | Prix |
   |---|---|---|
   | 100 crédits IA | `sahafit_credits_100` | 2,99 € |
   | 300 crédits IA | `sahafit_credits_300` | 6,99 € |
   | 1000 crédits IA | `sahafit_credits_1000` | 19,99 € |

2. Pour chacun :
   - **Localisation de l'App Store** → français : nom affiché (« 100 crédits IA ») et description (« 100 messages au
     Coach IA ou 20 analyses du Chef IA »).
   - **Informations pour la vérification** : la capture `credits-ia` (carte « My AI credits » du profil, prise sur
     l'iPhone en TestFlight) et la note de chaque pack, dans le § 4.4 de [app-store.md](app-store.md).
3. Les trois packs partent avec la **version 1.0**, en même temps que les 5 abonnements : dans la section **Achats
   intégrés et abonnements** de la version 1.0, coche les 8 produits ([app-store.md](app-store.md), § 4.4), pour qu'ils
   soient vérifiés avec elle. Sans eux, l'équipe d'Apple voit la carte « Mes crédits IA » avec des packs qu'elle ne peut
   pas acheter, et refuse la version.

## 4. RevenueCat

1. **Products** → **+ New** → importe les 3 produits App Store.
   Pas besoin d'*entitlement* ni d'*offering* : l'application demande ces produits par leur identifiant.
2. Le webhook RevenueCat est déjà en place (celui des abonnements) : à chaque achat, le site relit les achats du membre
   chez RevenueCat et crédite chaque transaction une seule fois. L'application le fait aussi juste après l'achat.

## Remboursements

Un remboursement accordé par Apple (ou autrefois par Google) ne retire pas les crédits tout seul ; un remboursement
complet ou un litige Stripe les reprend automatiquement. Si besoin, signale-le
au support : les crédits peuvent être corrigés dans la base (`user.aiCredits`), chaque achat est enregistré dans
`ai_credit_purchases` (source, identifiant du paiement, pack, montant).
