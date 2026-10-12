# Application Android (Capacitor)

L'application SahaFit pour Android est une coque Capacitor 8 qui ouvre **saha-fit.com** : les pages, les Server Actions
et la connexion restent celles du site, donc chaque mise en ligne du site met aussi l'application à jour. Seules les
fonctions qu'une page web ne peut pas faire passent par des modules natifs.

**Elle n'est plus sur Google Play** : Google a résilié le compte développeur, et c'est définitif. L'application se
télécharge sur **[saha-fit.com/android](https://saha-fit.com/android)** (un fichier APK signé par SahaFit), plus tard
peut-être aussi sur le Galaxy Store de Samsung.

> **Ne jamais recréer de compte Google Play Console**, ni personnel ni organisation : les règles de Google interdisent
> d'en ouvrir un nouveau après une résiliation, et Google ferme aussi les comptes qu'il relie à un compte résilié.

| Fonction | Module | Code |
|---|---|---|
| GPS écran verrouillé (course) | `@capgo/background-geolocation` | `src/features/running/service/native-location-provider.ts` |
| Abonnements et crédits IA | Stripe, comme sur le site (Google Play Billing n'existe pas hors Google Play) | `src/features/billing` |
| Notifications | `@capacitor/push-notifications` + Firebase Cloud Messaging | `src/features/push/ui/native-push.ts`, `server/fcm.server.ts` |
| Connexion Google | onglet Chrome (`@capacitor/browser`) + retour par `com.software4u.sahafit://auth` | `src/features/auth/lib/app-google-handoff.ts`, `app/api/app/google/*` |
| Annonces vocales (course, HIIT, sac de frappe) | `@capacitor-community/text-to-speech` : la synthèse vocale du téléphone (la WebView Android n'en a pas ; une version de l'application sans ce module ne fait que des bips) | `src/shared/lib/speech/native-engine.ts`, `src/shared/lib/speech/speech.ts` |
| Mises à jour | `@capacitor/app` (version installée) + `@capacitor/browser` (téléchargement de l'APK) | `src/features/android-app/ui/android-update-banner.tsx` |

- Configuration : `capacitor.config.ts` (racine). Projet Android : `mobile/android` (package
  `com.software4u.sahafit`, **définitif** : les téléphones reconnaissent l'application à ce nom).
- Le site reconnaît l'application à son user agent (`SahaFitApp/android`) : elle paie avec Stripe comme le site.
- L'application iPhone, elle, reste uniquement sur l'App Store (règle Apple 3.1.1) : jamais de Stripe, de prix du site,
  de lien ou de texte sur le paiement sur le site, ni de mention de l'APK. La page saha-fit.com/android la renvoie à
  l'accueil avant d'envoyer quoi que ce soit.
- Les abonnements pris sur le site restent valables dans l'application, et inversement (même compte).

## Comment l'APK arrive chez les membres

1. GitHub Actions (**android-release**) compile l'APK de production (`assembleRelease`), signé avec la clé SahaFit, et
   vérifie la signature avec `apksigner`.
2. `scripts/publish-android-apk.mjs` dépose l'APK dans le store Vercel Blob du site
   (`android/sahafit-<version>-<numéro>.apk`, une adresse par version) puis écrit `android/latest.json` : version,
   numéro (versionCode), version minimale, adresse, SHA-256 du fichier, taille, empreinte du certificat, date.
3. Le site lit ce fichier (`src/features/android-app/server/latest-release.server.ts`, gardé 5 minutes) :
   - **saha-fit.com/android** : pourquoi l'application, le bouton de téléchargement (version, taille, date), les
     empreintes SHA-256, les étapes d'installation telles que Chrome les affiche, les réglages de batterie, en 7 langues.
     Tant que rien n'est publié : « Bientôt disponible » et l'application web à installer depuis Chrome ;
   - **/api/android/apk** : redirige vers l'APK de la dernière version (le lien à partager) ;
   - **/api/android/latest** : ce que l'application lit pour savoir s'il y a une nouvelle version.

   Si le store Blob ne répond pas (panne passagère), le site ne dit pas « rien de publié » : /api/android/latest
   répond 503 (jamais mis en cache) et l'application garde ce qu'elle savait, mise à jour obligatoire comprise ;
   saha-fit.com/android et /api/android/apk proposent de réessayer au lieu de « Bientôt disponible ».
4. L'application vérifie au lancement et à chaque retour à l'écran, au plus toutes les 6 heures. Version plus récente :
   un bandeau « Nouvelle version de SahaFit » (le membre peut le fermer jusqu'à la version suivante). Version installée
   sous la version minimale : un écran bloquant jusqu'à la mise à jour, sauf pendant une course ou une séance HIIT (il
   cacherait Pause et Terminer) : le bandeau d'abord, l'écran bloquant à la fin de la séance. Une séance en pause ne
   compte qu'une heure après son dernier signe de vie (une séance HIIT laissée en pause il y a des jours, reprise à
   chaque lancement, ne retient plus la mise à jour) ; ce bandeau fermé ne l'est que jusqu'au prochain lancement (jamais
   enregistré dans le téléphone). « Mettre à jour » ouvre
   l'APK dans un onglet, qui le télécharge ; le membre ouvre le fichier et touche « Mettre à jour » : Android l'installe
   par-dessus, données et connexion gardées. Une copie installée depuis Google Play ne peut pas recevoir cet APK (voir
   plus bas) : elle affiche à la place « Réinstalle SahaFit depuis le site », jamais d'écran bloquant. Les APK de test
   (nommés exactement `debug-<numéro>`) n'affichent rien.
5. Dans l'application, **Profil → « Version de l'app · Vérifier les mises à jour »** ouvre saha-fit.com/android, qui
   montre la version installée et le bouton « Vérifier les mises à jour » (le site cache ses autres liens vers cette
   page dans l'application). Rien de tout cela sur le site ni dans l'application iPhone.

La page de partage (`/share`) présente l'application Android en premier sur un téléphone Android (le GPS de Chrome
s'arrête écran éteint), l'application web restant l'autre option. Rien ne change sur iPhone ni sur ordinateur.

## Réglages à faire une seule fois

Tout se fait **sur l'ordinateur**. Aucune clé ne doit être collée dans une conversation : elles vont uniquement dans
Vercel ou dans les secrets GitHub.

### 1. Secret GitHub `BLOB_READ_WRITE_TOKEN` (publication)

Le workflow dépose l'APK dans le même store Vercel Blob que les médias de l'admin (la médiathèque de l'admin ne montre
pas le dossier `android/` et refuse d'en supprimer un fichier).

1. Sur l'ordinateur : Vercel → **Storage** → le store Blob de SahaFit → onglet **.env.local** (ou le projet → Settings
   → Environment Variables) → copie la valeur de `BLOB_READ_WRITE_TOKEN`.
2. Sur l'ordinateur : GitHub → Settings → Secrets and variables → Actions → **New repository secret**
   `BLOB_READ_WRITE_TOKEN` : colle la valeur.

Côté Vercel, rien à ajouter : la variable y est déjà (médias de l'admin). Sans elle, saha-fit.com/android affiche
« Bientôt disponible ».

### 2. Clé de signature (déjà créée pour Google Play)

La clé d'envoi créée pour Google Play (`sahafit-upload.jks`, secrets `SAHAFIT_UPLOAD_KEYSTORE_BASE64`,
`SAHAFIT_UPLOAD_KEYSTORE_PASSWORD`, `SAHAFIT_UPLOAD_KEY_ALIAS`, `SAHAFIT_UPLOAD_KEY_PASSWORD`) signe désormais les APK
que les membres installent. **Android n'installe une mise à jour que si elle est signée avec la même clé** : sans elle,
plus aucune mise à jour possible, et chaque membre devrait désinstaller l'application puis la réinstaller.

- Sur l'ordinateur : garde deux copies du fichier `.jks` hors ligne (par exemple une clé USB chiffrée et une
  sauvegarde chiffrée dans un autre lieu), et ses deux mots de passe et l'alias dans le gestionnaire de mots de passe.
  Jamais dans le dépôt, jamais dans un e-mail ni une conversation.
- Sur l'ordinateur : note aussi l'empreinte SHA-256 du certificat dans le gestionnaire de mots de passe : le résumé de
  chaque exécution d'android-release et le bloc « Empreintes SHA-256 » de saha-fit.com/android l'affichent.
- Le script de publication refuse un APK signé avec une autre clé que la version publiée.

Si la clé n'existait pas encore (premier poste), sur l'ordinateur, avec `keytool` (fourni avec Android Studio :
`C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe`, ou avec un JDK Temurin 21) :

```
keytool -genkeypair -v -keystore sahafit-upload.jks -alias sahafit -keyalg RSA -keysize 2048 -validity 10000
```

Puis, sur l'ordinateur, dans PowerShell, copie le fichier en base64 pour le secret `SAHAFIT_UPLOAD_KEYSTORE_BASE64` :

```
[Convert]::ToBase64String([IO.File]::ReadAllBytes("sahafit-upload.jks")) | Set-Clipboard
```

### 3. Firebase (notifications)

1. Sur l'ordinateur : [console.firebase.google.com](https://console.firebase.google.com) → projet **SahaFit** →
   application Android `com.software4u.sahafit` → télécharger `google-services.json`.
2. Sur l'ordinateur : GitHub → Settings → Secrets and variables → Actions → **New repository secret**
   `GOOGLE_SERVICES_JSON` : colle le contenu du fichier. Les APK compilés ensuite savent recevoir les notifications.
3. Sur l'ordinateur : Firebase → Paramètres du projet → **Comptes de service** → Générer une nouvelle clé privée → dans
   Vercel, variable `FIREBASE_SERVICE_ACCOUNT` = le contenu du fichier JSON.

### 4. Google Cloud (connexion Google dans l'application)

Rien à configurer : l'application ouvre la connexion Google **du site** dans un onglet Chrome (même ID client web,
même adresse de retour `https://saha-fit.com/api/auth/callback/google`), puis le site rend la session à l'application
par un ticket à usage unique (voir `src/features/auth/lib/app-google-handoff.ts`). Elle ne dépend donc pas de la clé
de signature. Seul impératif, sur l'ordinateur : dans Google Auth Platform → **Audience**, l'application doit être
**« En production »**.

### 5. Paiements

Rien de plus que pour le site : l'application Android passe par Stripe (variables Stripe de Vercel). RevenueCat ne sert
plus qu'à l'App Store (voir [app-ios.md](app-ios.md)).

## Publier une version

1. Sur l'ordinateur : GitHub → **Actions** → **android-release** → *Run workflow*, avec **Use workflow from : main**
   (seul `main` publie ; depuis une autre branche, l'exécution s'arrête tout de suite si *publish* est coché).
2. Sur l'ordinateur : **version_name** : la version que voient les membres (`1.1.0`, puis `1.1.1`, `1.2.0`…), jamais
   avec le mot `debug` (celui des APK de test : le workflow, le script de publication et le site le refusent). Le
   numéro de version Android (versionCode) est le numéro de l'exécution : il augmente tout seul (les numéros 1 à 4
   étaient les versions Google Play, le script de publication les refuse).
3. Sur l'ordinateur : **force_update** (décoché par défaut) : à cocher seulement pour une correction que tous les
   membres doivent avoir. Les versions plus anciennes affichent alors un écran bloquant jusqu'à la mise à jour (après
   la séance en cours), et ce minimum reste pour les versions suivantes.
4. Sur l'ordinateur : **publish** (coché par défaut) : décoché, l'APK est seulement compilé, à télécharger dans les
   **Artifacts** de l'exécution pour l'essayer sur le téléphone avant de le publier (voir « À vérifier sur un vrai
   téléphone », puis une nouvelle exécution, cochée, depuis `main`).
5. Sur l'ordinateur : compte 10 à 15 minutes. Le résumé de l'exécution donne l'empreinte du certificat, le SHA-256 de
   l'APK et son adresse. saha-fit.com/android montre la nouvelle version en quelques minutes ; les applications la
   voient à leur prochaine vérification (au plus 6 heures). Sur le téléphone Android, pour la voir tout de suite :
   Profil → « Version de l'app · Vérifier les mises à jour », puis « Vérifier les mises à jour » sur la page ouverte.

L'artefact (gardé 30 jours) contient l'APK et `mapping.txt`, le fichier qui décode un rapport de plantage de cette
version (le code est réduit et obscurci par R8) : télécharge-le et garde-le avec la version si tu en as besoin plus tard.
Une règle R8 manquante ne se voit qu'à l'usage, d'où l'essai sur un vrai téléphone (plus bas) avant de publier.

Une nouvelle version de l'application n'est nécessaire que pour ce qui est natif (modules, icônes, autorisations,
`capacitor.config.ts`) : le reste arrive avec le site.

Si l'exécution échoue (tout se corrige sur l'ordinateur) :

- **Only main publishes on saha-fit.com** : relance avec *Use workflow from : main*, ou avec *publish* décoché pour
  seulement compiler la branche.
- **The BLOB_READ_WRITE_TOKEN secret is missing** : étape 1 des réglages, ou relance avec *publish* décoché.
- **version_name must not contain "debug"** : relance avec un autre nom (`1.3.1`, pas `1.3.1-debugfix`) : une
  application qui porterait ce nom pourrait passer pour un APK de test et ne plus jamais proposer de mise à jour.
- **versionCode … is not above the published …** ou **… is already published** : un *Re-run jobs* garde le numéro de
  l'exécution ; lance une nouvelle exécution avec *Run workflow*.
- **signed with another key** : les secrets `SAHAFIT_UPLOAD_*` ne sont plus ceux de la clé SahaFit ; remets la bonne
  clé (copies de sauvegarde), ne publie jamais avec une autre.
- **No Android SDK build-tools / apksigner not found** : l'image du runner GitHub a changé ; ajoute une étape
  `android-actions/setup-android` avant la vérification.
- **the published android/latest.json is not a valid release** : le fichier publié a été abîmé ou remplacé à la main ;
  rien n'est publié, car le script ne peut plus vérifier le numéro ni la clé. Regarde le fichier dans Vercel →
  Storage → le store Blob → `android/latest.json`. Pour le remplacer quand même (la version minimale repart à 1), lance
  le script à la main sur l'ordinateur avec `--replace-invalid-latest` et l'APK de l'exécution (option absente du
  workflow, exprès).

Android ne revient jamais à une version plus ancienne : pour retirer une mauvaise version, publie une correction.

## Désinstaller d'abord la version Google Play

Les téléphones qui ont installé SahaFit depuis Google Play ont une copie signée par Google (signature d'application
Play), pas par la clé SahaFit : Android refuse d'installer l'APK par-dessus (« Application non installée »). Le membre
désinstalle cette copie, puis installe l'application depuis saha-fit.com/android et se reconnecte : son abonnement et
son historique sont sur son compte. Avant de désinstaller, ouvrir une fois l'ancienne application en ligne envoie les
courses enregistrées hors ligne. La page saha-fit.com/android l'explique.

Ces copies ont un versionCode de 1 à 4 (les exécutions d'android-release envoyées sur Google Play :
`LAST_PLAY_VERSION_CODE` dans `src/features/android-app/model/latest-release.ts`, à ne jamais changer). Elles
n'affichent ni bandeau ni écran bloquant, mais une carte « Réinstalle SahaFit depuis le site » (qu'on peut fermer) dont
le bouton ouvre saha-fit.com/android dans Chrome. Les copies sans le module natif Browser (exécution 1
d'android-release, APK de test d'avant le 1er octobre 2026) ne savent pas ouvrir Chrome, et saha-fit.com resterait dans
l'application, sur la même carte : le bouton y donne l'APK de la version publiée à Chrome (une autre adresse, que
l'application laisse au navigateur), qui le télécharge ; le membre désinstalle la copie puis ouvre le fichier depuis
les téléchargements de Chrome. Sans version connue, la carte montre l'adresse saha-fit.com/android à copier et à ouvrir
dans Chrome.

Même chose avec les APK de test ci-dessous (clé de test) : désinstaller avant de passer de l'un à l'autre.

## Tester l'application sans publier

Chaque modification de l'application (`mobile/**`, `capacitor.config.ts`, dépendances) fait compiler un APK de test par
GitHub Actions :

1. Sur l'ordinateur : GitHub → **Actions** → workflow **android** → dernière exécution verte → **Artifacts** →
   `sahafit-android-debug` : télécharge-le.
2. Sur l'ordinateur : dézippe-le et copie `app-debug.apk` sur le téléphone (câble USB vers le dossier *Download*, ou
   Google Drive).
3. Sur le téléphone Android : ouvre l'application **Fichiers** (*Files by Google*, ou *Mes fichiers* sur Samsung) →
   Téléchargements → `app-debug.apk` → **Installer** (la première fois, autorise l'installation depuis Fichiers).
4. Sur le téléphone Android : l'application ouvre saha-fit.com : les nouveautés côté site ne s'y voient qu'une fois
   `main` mis en ligne.

Son nom de version est `debug-<numéro de l'exécution>` (versionCode 1) : l'application n'y affiche aucun message de
mise à jour, aucun APK publié ne pouvant s'installer par-dessus. Seule cette forme exacte compte comme APK de test
(`isDebugBuild`) : un nom qui contient seulement « debug » est refusé à la publication.

L'APK de test est signé avec une clé de test commune (`mobile/android/app/debug.keystore`, jamais utilisée pour les
versions publiées) dont le SHA-1 est :
`96:90:1C:4A:4A:9B:12:18:45:06:02:37:94:BC:26:AA:F4:2D:B6:0A`. Il n'est pas réduit par R8 : pour essayer la version de
production elle-même, lance android-release avec *publish* décoché.

## À vérifier sur un vrai téléphone

Une règle R8 manquante ou un réglage Android ne se voit qu'à l'usage : deux temps, avant la première publication (avec
l'APK de l'exécution) puis après (le parcours depuis Chrome et une mise à jour).

### Avant de publier : l'APK de l'exécution

1. Sur l'ordinateur : GitHub → **Actions** → **android-release** → *Run workflow* avec *publish* **décoché**. À la fin,
   l'exécution → **Artifacts** → `sahafit-android-<version>-<numéro>` : télécharge-le.
2. Sur l'ordinateur : dézippe-le et copie `app-release.apk` sur le téléphone (câble USB vers le dossier *Download*, ou
   Google Drive). Garde `mapping.txt` avec la version.
3. Sur le téléphone Android : désinstalle SahaFit s'il y est (copie Google Play ou APK de test : autre signature,
   Android refuserait l'installation). Ouvre l'application **Fichiers** (*Files by Google*, ou *Mes fichiers* sur
   Samsung) → Téléchargements → `app-release.apk` → **Installer** (la première fois, autorise l'installation depuis
   Fichiers), puis **Ouvrir** et connecte-toi.
4. Sur le téléphone Android : les réglages de la page saha-fit.com/android (batterie « Non restreinte », et sur Samsung
   « Applications jamais mises en veille » ; position « Lorsque vous utilisez l'appli » ; notifications autorisées).
5. Sur le téléphone Android : **course de 30 minutes écran verrouillé**, téléphone dans la poche, sur un parcours
   connu. La notification « SahaFit · course en cours » reste affichée ; la distance et le tracé sont complets. Si le
   tracé a des trous, le plan B est le module Transistorsoft (licence payante), branché au même endroit.
6. Sur le téléphone Android : **achat Stripe depuis l'application** : abonnement Premium (carte réelle, ou code promo à
   100 %), accès Premium immédiat dans l'application ; puis « Gérer mon abonnement » et résiliation. Un pack de crédits
   IA de la même façon. Sur l'ordinateur : l'accès Premium se voit aussi sur le site ; rembourse la carte réelle dans
   Stripe.
7. Sur le téléphone Android : **notifications** : activer dans le profil, « Envoyer un test », toucher la notification
   ouvre la bonne page.
8. Sur le téléphone Android : **connexion Google** : l'onglet Chrome s'ouvre, puis l'application est connectée.
9. Sur le téléphone Android : **voix** : les annonces de la course et du HIIT parlent avec une voix naturelle du
   téléphone, écran verrouillé compris ; le choix de la voix fonctionne.
10. Sur le téléphone Android : caméra (Chef IA, fréquence cardiaque), minuteur HIIT (bips écran verrouillé), mode hors
    ligne, et les **barres du système** : fond sombre et icônes claires en haut (heure, batterie) et en bas ; rien du
    site caché dessous, clavier ouvert compris (Coach IA). Profil → « Version de l'app » montre la version et son
    numéro.

Tout est bon : publie (sur l'ordinateur, nouvelle exécution depuis `main`, *publish* coché).

### Après la première publication : Chrome et la mise à jour

1. Sur le téléphone Android : désinstalle la version installée ci-dessus, puis, dans **Chrome**, ouvre
   saha-fit.com/android → « Télécharger l'app » et vérifie chaque écran décrit sur la page (« Télécharger quand même »,
   « Ouvrir », « Installer des applis inconnues », Play Protect). Note tout libellé différent pour corriger la page (sur
   l'ordinateur, `src/features/android-app/i18n/android-page.*.ts`).
2. Sur le téléphone Android : ouvre SahaFit, connecte-toi : tes courses et ton abonnement sont là.
3. Mise à jour par-dessus la version précédente, à la publication suivante : sur l'ordinateur, publie la nouvelle
   version (nouvelle exécution). Sur le téléphone Android, la version précédente toujours installée : Profil →
   « Version de l'app · Vérifier les mises à jour » ; la page montre « Mettre à jour » (sinon, touche « Vérifier les
   mises à jour ») → ouvre le fichier téléchargé → « Mettre à jour » : il s'installe par-dessus, toujours connecté,
   historique gardé. Le bandeau « Nouvelle version de SahaFit » apparaît aussi au retour dans l'application.
4. Si un téléphone a encore la copie Google Play : sur ce téléphone, la carte « Réinstalle SahaFit depuis le site »
   s'affiche (jamais d'écran bloquant) et son bouton ouvre saha-fit.com/android dans Chrome.

## iOS

Même projet Capacitor, compilé par GitHub sur ses Mac : voir [app-ios.md](app-ios.md) (réglages, envoi sur TestFlight)
et [app-store.md](app-store.md) (fiche et déclarations App Store Connect).
