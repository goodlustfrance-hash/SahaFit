# SahaFit — Plan de développement

Dernière mise à jour : 21 octobre 2026

## 1. Point de départ

SahaFit est en ligne sur https://saha-fit.com. Le socle existe déjà :

| Brique | État |
|---|---|
| Site Next.js 16, base PostgreSQL (Neon), Prisma, authentification BetterAuth (e-mail, Google) | En production |
| Créateur de séance en 3 étapes, suivi des séries, historique, statistiques par exercice | En production |
| 876 exercices en français, photos de démonstration animées, vidéos YouTube validées | En production |
| Programmes (semaines, séances, exercices, séries suggérées), inscription et progression | En production, aucun programme créé |
| Administration (programmes, utilisateurs) | En production |
| API JSON pour une application mobile (`/api/...`) | En production |
| Application installable sur Android et iOS depuis le navigateur (PWA) | En production |
| Préférences d'entraînement (`/api/user/preferences`) | API prête, pas d'écran web avant le jalon 1 |

## 2. Décisions à prendre par le propriétaire

Ces deux décisions changent le plan. Tant qu'elles ne sont pas prises, le développement suit l'hypothèse indiquée.

### 2.1 Application native ou application web installable

- **Hypothèse retenue : tout construire d'abord dans l'application web existante**, pensée pour le mobile et installable sur Android et iOS (PWA). Elle fonctionne dès aujourd'hui, sans compte développeur ni validation des boutiques.
- Choix fait fin septembre 2026 : les applications Android et iPhone sont des coques **Capacitor 8** (dossier `mobile/` de ce dépôt) qui ouvrent saha-fit.com. Elles gardent le serveur, les données et les écrans du site, sans second code à écrire, et n'ajoutent que ce qu'une page web ne sait pas faire (jalon 6).
- L'application native arrive au jalon 6, quand les fonctions sont stabilisées. Elle apporte ce que le web ne sait pas faire : Apple Santé, Google Fit / Health Connect, notifications fiables sur iOS, présence dans les boutiques.
- Coûts à prévoir pour les boutiques : compte Apple Developer (99 USD par an), compte Google Play (25 USD une fois).

### 2.2 Gratuit ou freemium — décidé le 28 septembre 2026 : freemium

Le propriétaire a choisi le freemium, avec des abonnements payés par Stripe (paiement web, application installable).
Grille de départ (`src/features/billing/model/plans.ts`). Depuis le 29 septembre 2026, les prix et la durée d'essai
(aucun, 24 h ou 2 à 7 jours) se changent sur la page Administration → Paiements : Stripe devient la source des prix, le
site affiche ses prix aussitôt, et les abonnés en cours gardent le leur. La même page crée les codes promo.
Choix d'octobre 2026 : Premium mensuel à 9,99 € et essai de 3 jours partout (site, Google Play, App Store, où 3 jours
est le minimum).

| Offre | Prix TTC | Essai | Contenu |
|---|---|---|---|
| Gratuit | 0 € | — | Séance sur mesure, minuteurs Tabata / HIIT / rounds, calculateurs, programmes et vidéos Débutant, 2 analyses « Chef IA », coach IA 20 messages / jour |
| Premium mensuel | 9,99 € / mois | 3 jours (réglable) | Tous niveaux, course GPS, rounds guidés tous niveaux, Chef IA 30 analyses ou menus / mois, pouls par caméra, coach IA 100 messages / mois (essai : 10 et 30) |
| Premium annuel | 89,99 € / an | 3 jours (réglable) | Idem (-25 %) |
| Coach Starter | 29,99 € / mois | 3 jours (réglable) | Premium inclus, logo, envoi de programmes, alertes du coach IA, 5 élèves |
| Coach Pro | 59,99 € / mois | 3 jours (réglable) | Idem, 30 élèves, -20 % sur Premium pour les élèves |
| Coach Elite | 119,99 € / mois | 3 jours (réglable) | Idem, élèves illimités, -20 % pour les élèves |

- Paiement et résiliation : pages hébergées par Stripe (Checkout, portail client). Le webhook `/api/stripe/webhook` tient
  à jour la table `stripe_subscriptions` ; l'app ne décide jamais seule qu'un paiement a eu lieu.
- Mise en place : page Administration → Paiements (clés, webhook, création du catalogue, abonnés, revenu mensuel).
- Pas encore construit (à ne pas vendre) : suivi des calories des élèves par leurs photos, statistiques GPS des élèves
  pour le coach (demande le consentement de l'élève).
- Application native (jalon 6) : Apple et Google imposent leurs propres achats intégrés pour un abonnement numérique ;
  les tables `subscriptions` / RevenueCat existantes serviront à ce moment-là.

## 3. Jalons

Chaque jalon est livrable et testable seul. Les durées supposent un développement assisté, avec des retours réguliers du propriétaire.

### Jalon 1 — Profil sportif du particulier — livré le 21 septembre 2026

- Écran « Mon profil sportif » : sexe, année de naissance, taille, poids, niveau, objectif, disciplines, fréquence et durée des séances.
- Résumé du profil sur la page Profil, modification à tout moment.
- Même format de données pour le web et la future application mobile.
- Données sensibles (poids, santé) : consentement explicite, suppression possible.

### Jalon 2 — Générateur de programme guidé — première version livrée le 22 septembre 2026

Livré :

- Choix « Particulier » ou « Coach » à l'inscription et dans le profil sportif.
- Page « Générer mon programme » : discipline, niveau, objectif, matériel, fréquence, durée des séances, durée du programme, nom libre.
- Moteur de génération : séances types par discipline, séries, répétitions ou rounds, progression sur un cycle de 4 semaines.
- 16 exercices de combat ajoutés à la bibliothèque (shadow boxing, sac de frappe, sprawl, crevette, relevé technique…), sans photo pour l'instant.
- Catalogue de 11 programmes publics, recréé par `pnpm run seed:programs`.
- Pilates (ajouté le 5 octobre 2026) : discipline du générateur, page `/pilates`, 36 mouvements au tapis (`scripts/pilates-drills.ts`) et 3 programmes du débutant à l'avancé, créés par `pnpm run seed:pilates`.
- « Mes programmes » : programmes personnels, accessibles par lien, supprimables. Un programme créé par un coach affiche son nom.
- Tableau de bord des statistiques : séances, temps, volume, régularité, exercices les plus travaillés.

Ajouté le 22 septembre 2026 :

- 29 exercices techniques (garde, jab, direct, crochet, uppercut, esquives, teep, low kick, genou, coude, clinch, changement de niveau, double leg, single leg, rétention de garde, balayage, passage de garde…) rédigés dans `scripts/technique-drills.ts`. Chaque programme de combat commence par des séances techniques.
- Éditeur de programme pour le propriétaire (`/programs/<slug>/edit`) : semaines, séances, exercices, séries. Création d'un programme vierge.
- Espace coach sur la page Profil : logo, liste des clients. Envoi d'un programme à un client par e-mail ; le client le retrouve dans « Programmes de mon coach ».
- Page de séance : photo, consigne et instructions dépliables pour chaque exercice.

Reste à faire :

- Faire valider le contenu des séances par un coach de chaque discipline (`generator-templates.ts` et `technique-drills.ts`).
- Photos, GIF ou vidéos pour les 45 exercices SahaFit : soit une clé YouTube (`pnpm run videos:find` les cherche en premier), soit un tournage maison, soit une licence de banque d'images. Aucune source gratuite et libre de droits n'existe pour les techniques de combat.
- Espace coach complet (jalon 3) : fiche client, notes, import/export, exercices personnalisés avec vidéos du coach.

Cahier des charges initial :

- À partir du profil : proposition d'un programme de plusieurs semaines (fréquence, durée, niveau, objectif, matériel).
- Disciplines : fitness général, boxe, MMA, boxe thaï, grappling. Chaque discipline a ses séances types (préparation physique, cardio, renforcement spécifique).
- Le programme généré utilise le modèle Programme existant, donc le suivi et la progression fonctionnent sans travail supplémentaire.
- Contenu à produire : séances types par discipline, validées par un coach.

### Jalon 3 — Espace coach (3 semaines)

- Rôle « coach » distinct du rôle administrateur.
- Profil coach : photo, logo, certifications, présentation.
- Clients : invitation par lien ou e-mail, liste, fiche client (objectif, antécédents médicaux déclarés, notes), import et export CSV.
- Création et modification de programmes pour un client ou un groupe, à partir de la bibliothèque d'exercices, avec exercices personnalisés et vidéos du coach.
- Conseils nutritionnels rattachés à un programme ou à un client.

### Jalon 4 — Suivi et rapports (2 semaines)

- Tableau de bord du particulier : graphiques de progression, records, régularité, poids corporel.
- Rapport de progression par client pour le coach, exportable en PDF.
- Rappels d'entraînement : notifications web (Android et ordinateur), e-mail en solution de repli. Les notifications iOS fiables arrivent avec l'application native.

### Jalon 5 — Communauté (2 semaines)

- Fil de questions et de partages, par discipline.
- Modération : signalement, masquage, bannissement (le bannissement existe déjà).
- Classement existant mis en avant.

### Jalon 6 — Application native Android et iOS (4 semaines)

- Capacitor 8 (`mobile/android`, `mobile/ios`) : l'application ouvre saha-fit.com et ajoute des modules natifs (GPS et
  pas écran verrouillé, achats dans l'application, connexion Google et Apple, annonces vocales). Voir
  `docs/app-android.md` et `docs/app-ios.md`.
- Connexion Apple Santé et Health Connect (pas, calories, poids, séances).
- Notifications push, mode hors connexion pour la séance en cours.
- Tests : TestFlight pour l'iPhone ; l'APK Android est publié sur saha-fit.com/android (le compte Google Play a été
  résilié), puis publication.

### Jalon 7 — Monétisation

- Abonnements Premium et coach : livrés le 28 septembre 2026 (voir 2.2). CGV : `/legal/sales`.
- Reste : vente de programmes et de séminaires par les coachs avec commission (Stripe Connect), TVA (Stripe Tax et
  enregistrement OSS), médiateur de la consommation à désigner dans les CGV.

## 4. Conformité et sécurité (en continu)

- RGPD : registre des données, consentement pour les données de santé, export et suppression du compte, durée de conservation, mentions légales au nom du véritable éditeur.
- Les mentions légales et la politique de confidentialité actuelles portent encore l'identité de l'ancien éditeur : à corriger avant toute diffusion publique.
- Sauvegardes de la base Neon : chaque dimanche par GitHub Actions (`db-backup`), chiffrées, gardées 30 jours, avec un
  test de restauration ([securite-production.md](securite-production.md)). Secrets uniquement dans Vercel et dans les
  secrets GitHub, dépôt GitHub privé.

## 5. Déploiement et tests

- Déploiement automatique : chaque envoi sur la branche `main` du dépôt GitHub met le site à jour sur Vercel.
- Avant chaque envoi : vérification TypeScript, tests, build de production.
- Migrations de base : créées avec Prisma, appliquées à la main avec `node scripts/migrate-neon.mjs` avant l'envoi sur
  `main` qui en dépend (Vercel ne fait pas les migrations).
- Alpha : le propriétaire et quelques proches. Bêta : 20 à 50 utilisateurs, dont au moins deux coachs. Retours par formulaire intégré (le modèle Feedbacks existe déjà).

## 6. Design

- Identité en place : ambre `#f59e0b`, doré `#fbbf24`, logo monogramme SF, thème sombre par défaut.
- Avant le jalon 3, prévoir des maquettes pour l'espace coach (tableau de bord, fiche client, éditeur de programme). C'est l'écran le plus complexe et celui où un designer apporte le plus.
