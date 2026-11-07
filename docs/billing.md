# Paiements : site, application Android, application iPhone

Le compte Google Play a été fermé : l'application Android s'installe depuis saha-fit.com (un APK) et ne peut plus
utiliser Google Play Billing. Elle paie donc comme le site, avec Stripe, et sa version Galaxy Store (Samsung) aussi.
L'application iPhone reste dans l'App Store et vend uniquement par achat intégré (règle 3.1.1 d'Apple).

| Où | Abonnements et crédits IA | Gestion de l'abonnement |
|---|---|---|
| Site (navigateur, PWA) | Stripe Checkout, dans la page | Portail client Stripe, dans la page |
| Application Android | Stripe Checkout, dans un onglet Chrome | Portail client Stripe, dans un onglet Chrome |
| Application Android, version Galaxy Store | Stripe Checkout, dans un onglet Chrome | Portail client Stripe, dans un onglet Chrome |
| Application iPhone | App Store (RevenueCat) | Réglages du compte Apple |

## Qui décide

Le serveur reconnaît l'application à son user agent (`SahaFitApp/android` ou `SahaFitApp/ios`, voir
`capacitor.config.ts`) :

- `storeBillingPlatformFromUserAgent` (`src/shared/lib/native/store-app.ts`) répond `"ios"` pour l'application iPhone
  seulement. C'est lui qui ferme Stripe (`/api/billing/checkout`, `/api/billing/credits/checkout`,
  `/api/billing/portal` répondent 403) et qui affiche les offres, les conditions de vente et les textes de l'App Store.
- `storeAppFromUserAgent` répond aussi pour Android : il sert quand la question est seulement « est-ce l'application ? »
  (la langue du téléphone, le retour de Stripe dans l'application).
- `androidStoreFromUserAgent` (même fichier) répond `"galaxy"` pour la version Galaxy Store, dont le user agent ajoute
  `SahaFitStore/galaxy` (écrit à la compilation, voir `capacitor.config.ts`), et `"site"` pour l'APK de saha-fit.com ;
  `isGalaxyStoreApp` en est le raccourci. Il ne change rien au paiement : `storeBillingPlatformFromUserAgent` reste
  `null` pour les deux versions Android, donc Stripe reste ouvert, avec le même retour dans l'application. Il sert à ne
  nommer aucun autre magasin (règle 1.3.7 de Samsung) : un ancien abonnement pris sur Google Play ou l'App Store y est
  « géré là où tu l'as pris », sans nom ni lien (page Abonnement, suppression du compte). Voir
  [app-android.md](app-android.md), « Ce que la version Galaxy ne montre pas ».

L'application Android ne configure jamais RevenueCat (`purchasesFor` refuse sur Android), et les APK compilés depuis le
7 novembre 2026 n'ont plus son module (`android.includePlugins` de `capacitor.config.ts`) : plus aucun code de paiement
Google Play, dans les deux versions. Le serveur continue de lire chez RevenueCat les abonnements et les packs achetés
sur Google Play avant la fermeture du compte.

## Le paiement dans l'application Android

Les deux versions (APK du site et Galaxy Store) suivent le même chemin.

1. Le membre touche « M'abonner », « Gérer mon abonnement » ou un pack de crédits. La page demande l'adresse Stripe au
   serveur, puis l'ouvre dans un onglet Chrome (`src/shared/lib/native/external-page.ts`, `@capacitor/browser`) : le
   bouton redevient utilisable tout de suite.
2. Pour une requête de l'application Android, le serveur donne à Stripe une adresse de retour vers
   `/api/billing/app-return` (`src/features/billing/model/app-return.ts`). Cette page n'a pas besoin de session (l'onglet
   Chrome n'est en général pas connecté) : elle dit, dans la langue du membre, que le paiement est validé ou annulé, et
   rouvre l'application avec `com.software4u.sahafit://auth/billing?…` (le même schéma et le même filtre d'intention que
   la connexion Google), avec un bouton « Revenir dans l'app SahaFit ».
3. De retour dans l'application, la page ouvre la page de retour du site (`/abonnement?checkout=success&session_id=…`
   ou `/profile?credits=success&session_id=…`), qui confirme le paiement tout de suite, comme sur le site. Si le membre
   ferme l'onglet à la main, la page relit ses données. Dans les deux cas, l'accès (`/api/billing/access`) ou le solde de
   crédits (`/api/billing/credits`) est relu pendant une vingtaine de secondes, le temps que le webhook Stripe arrive.

Trois cas particuliers :

- **3-D Secure dans l'application de la banque** : quand une autre application passe devant l'onglet Chrome, le plugin
  Browser envoie quand même `browserFinished`. La visite ne se termine donc que lorsque SahaFit est vraiment revenue au
  premier plan (`resume`, ou `App.getState()` actif) : le lien de retour qui arrive après la validation est bien entendu.
- **Lien de retour en retard** : si le membre est revenu dans l'application sans le lien (onglet fermé, application
  rouverte depuis les applications récentes), le lien de paiement reste écouté une dizaine de minutes et ouvre encore la
  page de confirmation.
- **Application fermée par Android pendant le paiement** : la page qui a ouvert Stripe n'existe plus.
  `NativeAppServices` ouvre alors la page du lien de retour (`src/features/billing/ui/launch-return.ts`) : page de
  confirmation, sinon `/abonnement` ou `/profile#credits`. Capacitor peut donner ce lien plusieurs fois :
  - au vrai démarrage à froid (nouvelle tâche), à la fois comme adresse de lancement (`App.getLaunchUrl()`) et comme
    événement `appUrlOpen` (`BridgeActivity` renvoie son intent de départ comme un nouvel intent, et Capacitor garde
    l'événement pour le premier écouteur) ;
  - quand Android n'avait arrêté que le processus (la tâche reste), comme cet événement gardé seul ;
  - à chaque rechargement de la page : l'adresse de lancement reste la même tant que l'application tourne ;
  - à chaque fois qu'Android recrée l'activité : elle repart avec le même intent, et les deux voies reviennent.

  Un seul garde-fou sert aux deux voies : la page d'un lien n'est ouverte qu'une fois. Un lien traité est mémorisé par
  son paiement (l'identifiant de session Stripe `cs_…`, ou le lien entier quand il n'en a pas : portail, paiement
  annulé) dans la mémoire de la page, dans le `sessionStorage` de la WebView (toute sa vie) et dans le `localStorage`
  pendant 30 minutes (une activité recréée a une nouvelle WebView, au `sessionStorage` vide). Sans stockage (bloqué),
  il n'est ouvert qu'une fois par page. Un lien qu'une visite attend encore (`isReturnClaimed`) reste à sa page.

Aucune adresse de retour ne vient du client : le serveur les construit toutes, et la page de retour ne garde que des
valeurs vérifiées (type, statut, identifiant de session Stripe `cs_…`).

## Ce qu'il n'y a plus

- Plus de produits ni d'abonnements à créer dans Google Play Console, ni de clé RevenueCat Android à fournir.
- Les textes « Google Play » de l'application Android (conditions de vente, FAQ, suppression du compte) ont disparu :
  l'application Android affiche ceux du site.
