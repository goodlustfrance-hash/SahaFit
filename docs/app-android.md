# Application Android (Capacitor)

L'application SahaFit du Google Play Store est une coque Capacitor 8 qui ouvre **saha-fit.com** : les pages, les
Server Actions et la connexion restent celles du site, donc chaque mise en ligne du site met aussi l'application à
jour. Seules les fonctions qu'une page web ne peut pas faire passent par des modules natifs :

| Fonction | Module | Code |
|---|---|---|
| GPS écran verrouillé (course) | `@capgo/background-geolocation` | `src/features/running/service/native-location-provider.ts` |
| Achats Google Play | RevenueCat (`@revenuecat/purchases-capacitor`) | `src/features/billing/ui/use-store-purchases.ts`, `server/store.server.ts` |
| Notifications | `@capacitor/push-notifications` + Firebase Cloud Messaging | `src/features/push/ui/native-push.ts`, `server/fcm.server.ts` |
| Connexion Google | onglet Chrome (`@capacitor/browser`) + retour par `com.software4u.sahafit://auth` | `src/features/auth/lib/app-google-handoff.ts`, `app/api/app/google/*` |
| Annonces vocales (course, HIIT, sac de frappe) | `@capacitor-community/text-to-speech` : la synthèse vocale du téléphone (la WebView Android n'en a pas ; une version de l'application sans ce module ne fait que des bips) | `src/shared/lib/speech/native-engine.ts`, `src/shared/lib/speech/speech.ts` |

- Configuration : `capacitor.config.ts` (racine). Projet Android : `mobile/android` (package
  `com.software4u.sahafit`, **définitif** une fois l'application publiée).
- Le site reconnaît l'application à son user agent (`SahaFitApp/android`) : la page des abonnements y montre les
  offres Google Play et plus rien ne mène à Stripe.
- Les abonnements pris sur le site restent valables dans l'application, et inversement (même compte).

## Tester l'application sans Android Studio

Chaque modification de l'application (`mobile/**`, `capacitor.config.ts`, dépendances) fait compiler un APK de test par
GitHub Actions :

1. GitHub → **Actions** → workflow **android** → dernière exécution verte → **Artifacts** → `sahafit-android-debug`.
2. Dézippe, copie `app-debug.apk` sur le téléphone Android, ouvre-le (autorise l'installation depuis cette source).
3. L'application ouvre saha-fit.com : les nouveautés côté site ne s'y voient qu'une fois `main` mis en ligne.

L'APK de test est signé avec une clé de test commune (`mobile/android/app/debug.keystore`, jamais utilisée pour le
Play Store) dont le SHA-1 est :
`96:90:1C:4A:4A:9B:12:18:45:06:02:37:94:BC:26:AA:F4:2D:B6:0A`.

## Réglages à faire une seule fois

Aucune clé ne doit être collée dans une conversation : elles vont uniquement dans Vercel ou dans les secrets GitHub.

### 1. Google Play Console

1. Compte développeur **Organisation** au nom de Software4u LLC (numéro D-U-N-S demandé), 25 $ une fois.
2. Créer l'application **SahaFit** (application, gratuite avec achats).
3. **Monétiser → Abonnements** : créer 5 abonnements, chacun avec une offre de base renouvelable :

   | ID de l'abonnement | Offre de base | Durée |
   |---|---|---|
   | `sahafit_premium_monthly` | `monthly` | 1 mois |
   | `sahafit_premium_yearly` | `yearly` | 1 an |
   | `sahafit_coach_starter` | `monthly` | 1 mois |
   | `sahafit_coach_pro` | `monthly` | 1 mois |
   | `sahafit_coach_elite` | `monthly` | 1 mois |

   Un essai gratuit se crée comme « offre » avec une phase gratuite de **3 jours** (le minimum de Google, et l'essai
   choisi partout : App Store et site aussi) : l'application l'affiche toute seule. Les prix et essais du Play Store se règlent dans la Play Console, pas dans l'admin SahaFit.
   Les 3 packs de crédits IA (produits intégrés consommables `sahafit_credits_100`, `_300`, `_1000`) : voir
   [credits-ia.md](credits-ia.md).
4. **Paramètres → Test de licence** : ajoute ton adresse Gmail pour tester les achats sans être débité.
5. **Fiche du Store et Contenu de l'application** (confidentialité, accès pour les testeurs, classification, public
   cible, sécurité des données, service de premier plan…) : tout est détaillé dans [play-store.md](play-store.md).

### 2. Firebase (notifications)

1. [console.firebase.google.com](https://console.firebase.google.com) → nouveau projet **SahaFit** → ajouter une
   application Android `com.software4u.sahafit` → télécharger `google-services.json`.
2. GitHub → Settings → Secrets and variables → Actions → **New repository secret** `GOOGLE_SERVICES_JSON` : colle le
   contenu du fichier. Les APK compilés ensuite savent recevoir les notifications.
3. Firebase → Paramètres du projet → **Comptes de service** → Générer une nouvelle clé privée → dans Vercel, variable
   `FIREBASE_SERVICE_ACCOUNT` = le contenu du fichier JSON.

### 3. RevenueCat (achats)

1. [app.revenuecat.com](https://app.revenuecat.com) → projet **SahaFit** → ajouter une application **Google Play**
   (`com.software4u.sahafit`) et relier la Play Console en suivant leur guide « Google Play service credentials ».
2. **Products** : importer les 5 abonnements. **Offerings** : une offre `default` (marquée *Current*) avec un package par
   abonnement.
3. **API keys** : la clé publique Google (`goog_…`) → Vercel `REVENUECAT_ANDROID_API_KEY` ; la clé secrète (`sk_…`)
   → Vercel `REVENUECAT_SECRET_KEY`.
4. **Integrations → Webhooks** : URL `https://saha-fit.com/api/billing/store/webhook`, en-tête *Authorization* = un long
   mot de passe choisi par toi → le même dans Vercel `REVENUECAT_WEBHOOK_AUTH`.

### 4. Google Cloud (connexion Google dans l'application)

Rien à configurer : l'application ouvre la connexion Google **du site** dans un onglet Chrome (même ID client web,
même adresse de retour `https://saha-fit.com/api/auth/callback/google`), puis le site rend la session à l'application
par un ticket à usage unique (voir `src/features/auth/lib/app-google-handoff.ts`). Seul impératif : dans Google Auth
Platform → **Audience**, l'application doit être **« En production »** (en « Test », seuls les utilisateurs test peuvent
se connecter, sur le site comme dans l'application).

Les versions 1.0.0 (sans le module d'onglet) gardent l'ancienne connexion par le sélecteur de compte du téléphone, qui
exige un ID client Android avec le SHA-1 de la clé de signature (Protégé avec Play → Signature d'application).

### 5. Vercel et base de données

- Variables : `REVENUECAT_ANDROID_API_KEY`, `REVENUECAT_SECRET_KEY`, `REVENUECAT_WEBHOOK_AUTH`,
  `FIREBASE_SERVICE_ACCOUNT` (sans elles, le site marche comme avant ; l'application n'affiche simplement pas d'offres
  ni de notifications).
- Migration Neon (tables des abonnements Play et des téléphones) : `node scripts/migrate-neon.mjs` avant
  `git push origin main`.

## Publier sur Google Play

### Clé d'envoi (une seule fois, sur ton PC)

Avec `keytool` (fourni avec Android Studio : `C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe`, ou avec un
JDK Temurin 21) :

```
keytool -genkeypair -v -keystore sahafit-upload.jks -alias sahafit -keyalg RSA -keysize 2048 -validity 10000
```

Garde `sahafit-upload.jks` et ses mots de passe en lieu sûr (gestionnaire de mots de passe + sauvegarde). Puis, dans
PowerShell, copie le fichier en base64 :

```
[Convert]::ToBase64String([IO.File]::ReadAllBytes("sahafit-upload.jks")) | Set-Clipboard
```

Secrets GitHub à créer : `SAHAFIT_UPLOAD_KEYSTORE_BASE64` (le presse-papiers), `SAHAFIT_UPLOAD_KEYSTORE_PASSWORD`,
`SAHAFIT_UPLOAD_KEY_ALIAS` (`sahafit`), `SAHAFIT_UPLOAD_KEY_PASSWORD`.

### Fichier à envoyer (AAB)

GitHub → Actions → **android-release** → *Run workflow* → version (`1.0.0`) → l'artefact contient `app-release.aab`, à
déposer dans la Play Console (Tester et publier → Test interne). Le numéro de version augmente tout seul à chaque
exécution. La règle des 12 testeurs pendant 14 jours vise les comptes **personnels** récents : un compte
Organisation ne devrait pas y être soumis (la Play Console l'indique à la création de l'application).

Une nouvelle version de l'application n'est nécessaire que pour ce qui est natif (modules, icônes, autorisations,
`capacitor.config.ts`) : le reste arrive avec le site.

**R8** (depuis la 1.0.3) : la version Google Play est réduite et obscurcie (`minifyEnabled true`), comme le demande la
Play Console. Le fichier de correspondance (`mapping.txt`) et les symboles natifs sont inclus dans l'AAB, et Google
Play s'en sert pour lire les rapports de plantage. Une copie de `mapping.txt` est dans l'artefact. Si la Play Console
le demande quand même : Explorateur d'app bundle → la version → Téléchargements → Fichier de désobscurcissement. La
version de test (`assembleDebug`) n'est pas réduite : une nouvelle version passe donc par le **test interne** avant
la production (liste ci-dessous), car une règle R8 manquante ne se voit qu'à l'usage.

## À vérifier sur un vrai téléphone avant la publication

- **Course** : 30 minutes écran verrouillé sur un parcours connu ; la notification « SahaFit · course en cours »
  reste affichée ; la distance et le tracé sont complets. Si le tracé a des trous, le plan B est le module
  Transistorsoft (licence payante), branché au même endroit.
- **Achat** avec un compte testeur de licence : essai, achat, changement de formule, « Restaurer mes achats », accès
  Premium immédiat, puis résiliation dans Google Play.
- **Notifications** : activer dans le profil, « Envoyer un test », toucher la notification ouvre la bonne page.
- **Connexion Google**, caméra (Chef IA, fréquence cardiaque), minuteur HIIT (bips écran verrouillé), mode hors ligne.
- **Barres du système** : fond sombre et icônes claires en haut (heure, batterie) et en bas ; rien du site caché
  dessous, clavier ouvert compris (Coach IA).

## iOS

Même projet Capacitor, compilé par GitHub sur ses Mac : voir [app-ios.md](app-ios.md) (réglages, envoi sur TestFlight)
et [app-store.md](app-store.md) (fiche et déclarations App Store Connect).
