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

   Un essai gratuit se crée comme « offre » avec une phase gratuite (3 jours, 1 semaine…) : l'application l'affiche
   toute seule. Les prix et essais du Play Store se règlent dans la Play Console, pas dans l'admin SahaFit.
4. **Paramètres → Test de licence** : ajoute ton adresse Gmail pour tester les achats sans être débité.
5. **Contenu de l'application** :
   - Politique de confidentialité : `https://saha-fit.com/fr/legal/privacy`
   - Suppression du compte : `https://saha-fit.com/fr/legal/delete-account` (et dans l'app : Profil → Supprimer mon
     compte)
   - Sécurité des données : position précise (course), photos (Chef IA, envoyées pour l'analyse), e-mail, achats,
     données de santé/forme (séances, fréquence cardiaque)
   - **Services de premier plan** : type « Localisation », avec une courte vidéo montrant le démarrage d'une course
     dans l'application puis l'écran verrouillé. L'application ne demande pas la position en arrière-plan : la course
     démarre toujours application ouverte.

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

## À vérifier sur un vrai téléphone avant la publication

- **Course** : 30 minutes écran verrouillé sur un parcours connu ; la notification « SahaFit · course en cours »
  reste affichée ; la distance et le tracé sont complets. Si le tracé a des trous, le plan B est le module
  Transistorsoft (licence payante), branché au même endroit.
- **Achat** avec un compte testeur de licence : essai, achat, changement de formule, « Restaurer mes achats », accès
  Premium immédiat, puis résiliation dans Google Play.
- **Notifications** : activer dans le profil, « Envoyer un test », toucher la notification ouvre la bonne page.
- **Connexion Google**, caméra (Chef IA, fréquence cardiaque), minuteur HIIT (bips écran verrouillé), mode hors ligne.

## iOS (étape suivante)

Même projet Capacitor (`npx cap add ios`), compilé sur un Mac ou par GitHub Actions (macOS). À prévoir : compte Apple
Developer (99 $/an, D-U-N-S), clé APNs dans Firebase et jeton FCM côté iOS, « Se connecter avec Apple » (obligatoire
avec Google), clé RevenueCat `REVENUECAT_IOS_API_KEY`.
