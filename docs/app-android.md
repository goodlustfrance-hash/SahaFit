# Application Android (Capacitor)

L'application SahaFit pour Android est une coque Capacitor 8 qui ouvre **saha-fit.com** : les pages, les Server Actions
et la connexion restent celles du site, donc chaque mise en ligne du site met aussi l'application à jour. Seules les
fonctions qu'une page web ne peut pas faire passent par des modules natifs.

**Elle n'est plus sur Google Play** : Google a résilié le compte développeur, et c'est définitif. L'application se
télécharge sur **[saha-fit.com/android](https://saha-fit.com/android)** (un fichier APK signé par SahaFit). Elle a
été proposée à **Uptodown** (le même fichier, voir « Uptodown » : refusée, puis bloquée le 19 octobre 2026). Elle ira
aussi au **Galaxy Store** de Samsung, dans une **version à part** : le même package, la même clé et le même site, mais
rien sur l'APK ni sur ses mises à jour. Cette version attend l'accord de Samsung sur le statut de vendeur commercial
(voir « Galaxy Store (Samsung) »).

> **Ne jamais recréer de compte Google Play Console**, ni personnel ni organisation : les règles de Google interdisent
> d'en ouvrir un nouveau après une résiliation, et Google ferme aussi les comptes qu'il relie à un compte résilié.

| Fonction | Module | Code |
|---|---|---|
| GPS écran verrouillé (course) | `@capgo/background-geolocation` | `src/features/running/service/native-location-provider.ts` |
| Pas écran verrouillé (course) | `@capgo/capacitor-pedometer` 8.0.43, avec un correctif SahaFit (voir « Correctif du module de pas ») : le compteur de pas du téléphone (capteur `TYPE_STEP_COUNTER`), qui compte aussi écran éteint ; une version de l'application sans ce module garde l'estimation par les mouvements du téléphone, qui s'arrête écran verrouillé | `src/features/running/service/native-step-provider.ts` |
| Abonnements et crédits IA | Stripe, comme sur le site (Google Play Billing n'existe pas hors Google Play) | `src/features/billing` |
| Notifications | `@capacitor/push-notifications` + Firebase Cloud Messaging | `src/features/push/ui/native-push.ts`, `server/fcm.server.ts` |
| Connexion Google | onglet Chrome (`@capacitor/browser`) + retour par `com.software4u.sahafit://auth` | `src/features/auth/lib/app-google-handoff.ts`, `app/api/app/google/*` |
| Annonces vocales (course, HIIT, sac de frappe) | `@capacitor-community/text-to-speech` : la synthèse vocale du téléphone (la WebView Android n'en a pas ; une version de l'application sans ce module ne fait que des bips) | `src/shared/lib/speech/native-engine.ts`, `src/shared/lib/speech/speech.ts` |
| Mises à jour | `@capacitor/app` (version installée) + `@capacitor/browser` (téléchargement de l'APK) ; rien de tout cela dans la version Galaxy Store, mise à jour par son magasin | `src/features/android-app/ui/android-update-banner.tsx` |

- Configuration : `capacitor.config.ts` (racine). Projet Android : `mobile/android` (package
  `com.software4u.sahafit`, **définitif** : les téléphones reconnaissent l'application à ce nom).
- Le site reconnaît l'application à son user agent (`SahaFitApp/android`) : elle paie avec Stripe comme le site. La
  version Galaxy Store y ajoute `SahaFitStore/galaxy` (voir « Ce que la version Galaxy ne montre pas »).
- L'application iPhone, elle, reste uniquement sur l'App Store (règle Apple 3.1.1) : jamais de Stripe, de prix du site,
  de lien ou de texte sur le paiement sur le site, ni de mention de l'APK. La page saha-fit.com/android la renvoie à
  l'accueil avant d'envoyer quoi que ce soit.
- Les abonnements pris sur le site restent valables dans l'application, et inversement (même compte).
- **Autorisation « Activité physique »** (`ACTIVITY_RECOGNITION`) : elle vient du manifeste du module de pas, rien à
  ajouter dans celui de l'application. Depuis Android 10, le téléphone la demande au membre quand il touche **Préparer
  le GPS** (**Démarrer** pour une course « Tapis / sans GPS »), **avant** la demande de position : une seule fenêtre du
  système à la fois. Avant ce geste, l'écran de préparation affiche « Podomètre du téléphone : autorisation demandée à
  l'étape suivante ». Avant Android 10, elle est accordée à l'installation. Le membre peut la retirer dans Paramètres →
  Applications → SahaFit → Autorisations → Activité physique. Refusée, l'écran affiche « Podomètre non autorisé » et la
  course s'enregistre quand même, avec les pas estimés par les mouvements du téléphone (écran allumé seulement) ;
  SahaFit ne la redemande pas avant la prochaine ouverture de l'application. Accordée, le compteur reste actif écran
  verrouillé (c'est le rôle du correctif ci-dessous) et le nombre de pas inclut ceux faits écran éteint. Les APK publiés
  avant ce module n'ont ni l'autorisation ni le compteur : il faut une nouvelle version.

## Comment l'APK arrive chez les membres

1. GitHub Actions (**android-release**) compile l'APK de production (`assembleRelease`), signé avec la clé SahaFit, et
   vérifie la signature avec `apksigner`.
2. `scripts/publish-android-apk.mjs` dépose l'APK dans le store Vercel Blob du site
   (`android/sahafit-<version>-<numéro>.apk`, une adresse par version) puis écrit `android/latest.json` : version,
   numéro (versionCode), version minimale, adresse, SHA-256 du fichier, taille, empreinte du certificat, date.
3. Le site lit ce fichier (`src/features/android-app/server/latest-release.server.ts`, gardé 5 minutes) :
   - **saha-fit.com/android** : pourquoi l'application, le bouton de téléchargement (version, taille, date), les
     empreintes SHA-256, les étapes d'installation telles que Chrome les affiche, une note neutre pour les téléphones
     Samsung (le « Bloqueur automatique », Auto Blocker, activé d'origine sur les Galaxy neufs depuis One UI 6.1.1, un
     téléphone mis à jour gardant son réglage, n'autorise l'installation et les mises à jour que depuis des sources
     reconnues comme le Galaxy Store et Google Play : où le régler, avec les mots de l'aide Samsung, son conseil de le
     garder activé, et que le couper reste le choix du membre ; ancre `#samsung`, aussi dans l'application), les
     réglages de batterie, en 7 langues. Le message de mise à jour de l'application rappelle en une ligne où se trouve ce
     réglage.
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
   page dans l'application). Rien de tout cela sur le site ni dans l'application iPhone. La version Galaxy Store n'a ni
   ce lien ni le bandeau ou l'écran bloquant de l'étape 4 (voir « Ce que la version Galaxy ne montre pas »).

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
   (seul `main` publie ; depuis une autre branche, l'exécution s'arrête tout de suite si *publish* est coché). Laisse
   **store** sur **site** (la valeur par défaut) : **galaxy** compile la version Galaxy Store, jamais publiée sur
   saha-fit.com (voir « Publier la version Galaxy Store »).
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
6. Sur l'ordinateur : envoie aussi ce nouvel APK sur Uptodown (voir « Uptodown », plus bas), jamais celui de la
   version Galaxy Store.

L'artefact (gardé 30 jours) contient l'APK et `mapping.txt`, le fichier qui décode un rapport de plantage de cette
version (le code est réduit et obscurci par R8) : télécharge-le et garde-le avec la version si tu en as besoin plus tard.
Une règle R8 manquante ne se voit qu'à l'usage, d'où l'essai sur un vrai téléphone (plus bas) avant de publier.

Une nouvelle version de l'application n'est nécessaire que pour ce qui est natif (modules, icônes, autorisations,
`capacitor.config.ts`) : le reste arrive avec le site.

Si l'exécution échoue (tout se corrige sur l'ordinateur) :

- **Only main publishes on saha-fit.com** : relance avec *Use workflow from : main*, ou avec *publish* décoché pour
  seulement compiler la branche.
- **The Galaxy Store build is made from main only** ou **force_update is for the APK of saha-fit.com** (avec
  *store = galaxy*) : relance depuis `main`, *force_update* décoché (voir « Publier la version Galaxy Store »).
- **The GOOGLE_SERVICES_JSON secret is missing** (avec *store = galaxy*) : réglage 3 (« Firebase »), puis relance.
- **… problem(s) in … it is not uploaded** (étape « Check the APK's contents ») : l'APK n'a pas ce qu'il faut (le repère
  du user agent, une autorisation de trop, le code natif) ; les annotations disent quoi. Rien n'est publié ni gardé :
  ne contourne pas ce contrôle, signale le message.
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

## Vérification des développeurs Android (Android Developer Console)

Google exige peu à peu que chaque application Android soit liée à un développeur vérifié : depuis le 30 septembre 2026
pour les installations depuis certains magasins (dont le Galaxy Store) au Brésil, en Indonésie, à Singapour et en
Thaïlande, puis partout et pour tous les canaux, APK de saha-fit.com compris, au cours de 2027. Une application non
enregistrée ne s'installe plus et ne se met plus à jour qu'après un parcours avancé (mode développeur, un jour
d'attente) ou par ADB. Pour une application distribuée hors de Google Play, l'enregistrement se fait dans l'**Android
Developer Console** (ADC), un service distinct de la Play Console.

Le 21 octobre 2026, le support de la vérification des développeurs Android (George B.) a confirmé par écrit que
Software4u LLC peut créer un compte ADC malgré la résiliation du compte Play, et y enregistrer `com.software4u.sahafit`
avec sa propre clé : garder cet e-mail.

- Inscription : [android.google.com/developerconsole/developers](https://android.google.com/developerconsole/developers)
  (l'adresse que donne developer.android.com ; jamais l'ancienne `get.google.com/adc-early-access`). Compte
  **Full distribution**, type **Organization**, au nom exact de la société chez Dun & Bradstreet ; 25 $ par carte.
  Répondre honnêtement aux questions sur l'expérience Android passée (compte Play résilié).
- À avoir prêt : le D-U-N-S (nombre d'essais limité), un profil de paiement Google « organisation » aux États-Unis avec
  le nom et l'adresse du D-U-N-S, un document officiel de la société (lettre EIN ou statuts du Wyoming), la pièce
  d'identité du dirigeant, un e-mail et un téléphone qui reçoivent un code, et saha-fit.com validé dans Google Search
  Console. Les documents vont seulement à Google.
- Fait le 21 octobre 2026 : compte créé avec contact@software4u.cloud (Full distribution, Organization, Entreprise),
  avec le profil de paiement existant « Software4u LLC » (celui de l'ancien compte Play, déjà vérifié avec le
  D-U-N-S) ; documents envoyés : la lettre CP 575 de l'IRS pour la société, le passeport du dirigeant (pays
  d'émission : Morocco, type : Passport ; une première photo a été refusée, refaite nette et sans reflet). Google
  répond par e-mail sous quelques jours ; le téléphone se valide après. Le 23 octobre 2026, l'onglet **Identité** de l'ADC est
  entièrement validé : il ne reste rien à faire dans cette console.
- Site web : propriété **Domaine** `saha-fit.com` dans Google Search Console (couvre aussi www), validée par un
  enregistrement TXT `google-site-verification=…` ajouté à la zone DNS de saha-fit.com. Cette zone est dans le
  **cPanel de PawnHoster** (serveurs de noms par défaut ; le « Gestionnaire DNS » des Ajouts n'est pas activé, ne pas
  le commander) : ne jamais toucher aux enregistrements existants (A de saha-fit.com et CNAME www vers Vercel, MX et
  mail). Puis, dans l'ADC, **Valider le site Web** et accepter la demande dans Search Console.
- Enregistrer le package : onglet des packages → **Register package name** → `com.software4u.sahafit` → choisir
  l'empreinte SHA-256 du certificat SahaFit (résumé d'android-release, ou bloc « Empreintes SHA-256 » de
  saha-fit.com/android) ; si elle n'est pas proposée, **Show another way to register** et une justification (revue sous
  24 h). Les copies Google Play (versionCode 1 à 4) sont signées par une autre clé, celle de Google.
- Preuve de propriété : **Upload APK** donne un texte à placer dans
  `mobile/android/app/src/main/assets/adi-registration.properties` ; puis une exécution d'android-release **sans**
  « Publish on saha-fit.com » (APK signé, seulement dans les Artifacts), et téléverser cet `app-release.apk`. Cette
  exécution consomme un numéro (versionCode) : la version publiée suivante a un numéro plus haut, sans conséquence. Ne
  pas distribuer cet APK de preuve. La clé et son mot de passe ne sont jamais demandés.
- Fait le 21 octobre 2026 : `com.software4u.sahafit` demandé avec l'empreinte SHA-256 `18:23:46…FA:90` (par « une autre
  méthode », avec justification) ; APK de preuve venu d'android-release n° 10 (1.2.1, versionCode 10, non publié, branche
  `claude/happy-planck-3p4eec`). La prochaine version publiée aura le versionCode 11 ou plus.
- **Enregistré le 23 octobre 2026** (e-mail de noreply-android-developer-console@google.com, « Votre nom de package a
  bien été enregistré dans Android Developer Console ») : SahaFit, `com.software4u.sahafit`, avec la clé `18:23:46…FA:90`.
  Les APK signés par cette clé restent installables sur les appareils Android certifiés après l'obligation. Le fichier
  de preuve `adi-registration.properties` a ensuite été retiré : il ne sert qu'une fois. Une nouvelle clé de signature
  (on ne la change jamais sans raison) devrait d'abord être ajoutée au package dans l'ADC.

## Uptodown

SahaFit a été proposée à **Uptodown** (console : [uptodown.dev](https://uptodown.dev), fiche au nom de la société
américaine) ; elle n'y est pas publiée (voir « Package bloqué », plus bas). C'est gratuit, sans SDK ni moyen de
paiement imposé (Stripe reste tel quel), et c'est le **même APK** que saha-fit.com, sans rien changer. Uptodown
vérifie la signature du développeur : une copie installée depuis Uptodown se met à jour avec l'APK du site, et
l'inverse (même fichier, même clé). Le client Uptodown et le bandeau de l'application proposeront parfois la même mise
à jour : c'est sans danger. Première version envoyée en vérification le 16 octobre 2026 : 1.2.1 (versionCode 9).

- Une version oubliée sur Uptodown n'empêche rien : l'application lit la dernière version sur saha-fit.com, donc les
  membres venus d'Uptodown voient le bandeau et l'écran bloquant comme les autres. Seule la page Uptodown reste en
  retard.
- Sur un Samsung dont le « Bloqueur automatique » est activé, Uptodown est bloqué comme l'APK du site (voir la note
  `#samsung` de saha-fit.com/android).

### La fiche

Les textes sont dans `docs/uptodown/listing/<langue>.md`, en 7 langues : ceux de la fiche Google Play, avec le
paiement par carte (Stripe) à la place de Google Play. Copie-les sans les titres `##`. Si une fonction, une offre ou un
prix qu'ils décrivent change, corrige les 7 fichiers puis l'onglet **DESCRIPTIONS**.

Les onglets de la console, sur l'ordinateur :

- **INFORMATION** : icône `docs/play-store/icon-512.png`, catégorie Health & Fitness, site `https://saha-fit.com`,
  PEGI 18, aucune restriction de pays ; Nationality : United States, Developer's name : le nom exact de la société
  (affiché sur la page publique). Puis **SAVE**.
- **SCREENSHOTS** (langue **French**) : les 8 captures `docs/play-store/screenshots/fr/01-accueil.png` à
  `08-espace-coach.png` (1080 × 1920), dans l'ordre ; la bannière `docs/play-store/feature-graphic.png`, qui doit faire
  exactement 1024 × 500 (sinon « Width must be 1024. Height must be 500 ») ; la vidéo YouTube, seulement une vidéo de
  SahaFit ou de Software4u (jamais celle d'un autre créateur), sous la forme
  `https://www.youtube.com/watch?v=<code de 11 caractères>` (une adresse `/shorts/…` est refusée : « Youtube URL has
  not YoutubeID »), puis **INSERT VIDEO**. Les images restent « Pending approval » jusqu'à la vérification.
- **DESCRIPTIONS** : une langue à la fois (**Select language**, puis le bouton **SAVE <LANGUE> DESCRIPTION** en haut à
  droite). « Short description » : **70 caractères au plus** ; « Full body text description » : **50 mots au moins**
  (Uptodown en conseille 100). Après chaque collage, relis le compteur et la fin du texte : il ne doit rien manquer.
  Le texte portugais est celui du Portugal (**Portuguese**, pas le Brésil) et le chinois est simplifié (pas
  « Traditional »).
- **FILES** : l'APK. La console y lit la version, le versionCode, le package `com.software4u.sahafit`,
  **Min. SDK Version** 7.0 (`minSdkVersion` 24) et **Max. SDK Version** 16 (`targetSdkVersion` 36) : n'y touche pas.
  **Development Stage** : Final Release ; **File languages** : les 7 langues ; puis **SAVE FILE INFORMATION**. Le
  bouton rouge (poubelle) supprime l'APK.

Puis **SUBMIT FOR REVIEW** (bouton jaune, en haut à droite). La réponse arrive par e-mail et dans l'onglet
**Notifications** de la console.

Premier envoi refusé le 19 octobre 2026 : « your app doesn't meet the minimum quality standards », sans autre détail.
Les captures envoyées étaient celles du 3 octobre, avec des miniatures YouTube d'autres créateurs et des écrans
dépassés : elles ont été refaites (`docs/play-store/screenshots/fr/`, 17 octobre). Pour renvoyer : **Apps** → SahaFit
→ **Edit** → onglet **SCREENSHOTS** : supprime les 8 anciennes images, dépose les nouvelles dans l'ordre, vérifie la
vidéo, puis **SUBMIT FOR REVIEW**. La même version 1.2.1 convient : un nouvel APK n'est utile que si Uptodown signale
un problème dans l'application (même package, versionCode plus haut).

### Package bloqué

Le 19 octobre 2026, le renvoi a été refusé par la console elle-même : « Packagename com.software4u.sahafit is
blocked. » La notification (onglet **Notifications**) ne dit rien de plus que l'e-mail de refus. Uptodown ne documente
pas ce message : d'après son aide, une application refusée reste modifiable et peut être renvoyée, donc le blocage va
au-delà d'un refus ordinaire, et seul son support peut dire pourquoi et le lever. Rien ne le relie à la résiliation du
compte Google Play.

- Écrire au support depuis la console : **Contact Us** (en bas du menu), ticket de type « Issue » s'il est proposé, en
  anglais, avec la capture du message rouge. Demander pourquoi le package est bloqué et quoi changer pour une nouvelle
  vérification, et rappeler les fonctions natives (GPS et pas écran verrouillé, annonces vocales, notifications) :
  Uptodown refuse aussi les « low-quality webviews », les applications qui ne font qu'afficher un site. La réponse
  arrive à l'adresse du profil développeur, sans délai promis. Ticket envoyé le 19 octobre 2026 ; sans réponse au
  2 novembre 2026, relance envoyée ce jour-là par **Contact Us** (type « Issue », en citant le ticket du 19 octobre).
  Toujours sans réponse le 9 novembre 2026 (courriers indésirables compris) : attendre, puis une seule nouvelle relance
  de la même façon vers le 16 novembre, en citant les deux envois précédents. Troisième message envoyé le
  19 novembre 2026 (ticket « Issue », objet « SahaFit - Packagename com.software4u.sahafit is blocked (third
  message) »). L'e-mail d'Uptodown reçu entre-temps sur ses nouvelles conditions (en vigueur le 19 décembre 2026) est
  un envoi général, sans rapport avec le ticket.
- **Réponse d'Uptodown du 19 novembre 2026** (Alberto García, demande 138537) : l'application « does not meet these
  requirements, and thus will not be published », avec un renvoi général vers leurs critères de publication, sans dire
  lequel. Uptodown est donc fermé pour SahaFit : ne rien renvoyer, pas d'autre compte, pas d'autre package.
- En attendant : ne pas recliquer sur **SUBMIT FOR REVIEW**, ne pas créer d'autre compte Uptodown, ne pas changer le
  package. Les règles d'Uptodown ferment définitivement le compte de qui contourne leurs critères, et un autre package
  serait une autre application, sur laquelle les téléphones déjà équipés ne se mettent pas à jour.
- L'APK de saha-fit.com n'est pas concerné.

### À chaque nouvelle version

Après une exécution d'android-release publiée (« Publier une version » plus haut), tout se fait sur l'ordinateur :

1. saha-fit.com/android → **Télécharger l'app** : c'est l'APK publié (ou `app-release.apk` dans les **Artifacts** de
   l'exécution). Jamais un APK de test (`debug-<numéro>`, clé de test).
2. [uptodown.dev](https://uptodown.dev) → **Apps** → SahaFit → onglet **FILES** → **+ ADD NEW VERSION** → choisis le
   fichier.
3. Vérifie la nouvelle version dans « App version » et le bloc « INFO » en bas : la version et le Version Code de
   l'exécution, le package `com.software4u.sahafit`, et le **SHA256**, qui doit être celui de l'APK : « APK SHA-256 »
   dans le résumé de l'exécution, ou « Fichier APK » dans le bloc « Empreintes SHA-256 » de saha-fit.com/android.
   Différent : supprime cette version (bouton rouge) et recommence avec le bon fichier.
4. **Development Stage** : Final Release ; **File languages** : les 7 langues. Dans « Description for each language
   version », pour chaque langue (au moins French et English) : « New features in the updated version », deux ou trois
   lignes sur ce qui change pour les membres, puis **SAVE <LANGUE> NOVELTIES**. Enfin **SAVE FILE INFORMATION**.
5. **SUBMIT FOR REVIEW** en haut à droite.

## Galaxy Store (Samsung)

Compte vendeur **Corporate Seller** créé le 3 novembre 2026 (Software4u LLC, United States) ; statut commercial
demandé le 7 novembre 2026 (voir plus bas). Samsung demande le statut de vendeur commercial (*commercial seller*) même
pour une application gratuite (depuis décembre 2022, malgré le message « You can now register free applications » de
fin d'inscription), et pour une application Android un compte **Corporate Seller** (une société, même à un seul
associé : Software4u LLC, avec son numéro D-U-N-S). Un numéro D-U-N-S ne sert qu'à un seul compte Seller Portal.

Le pays du compte vendeur n'est pas choisi dans le Seller Portal : il vient du compte Samsung, qui le fixe tout seul
d'après l'endroit où l'on se connecte. Le compte Samsung de la société (adresse de la société) a ainsi été créé le
19 octobre 2026 avec **Morocco**, grisé sur le formulaire d'inscription (étape 2, « Basic Information »). Or Samsung
exige, pour le statut commercial, une banque dans le même pays que le compte vendeur, et la banque de la LLC est
américaine. Une fois le compte vendeur créé, le pays ne change plus qu'en supprimant ce compte puis en se réinscrivant,
et un compte Samsung ne change de pays qu'une fois tous les 180 jours.

- Ne pas cliquer sur **Confirm** avant la réponse écrite de Samsung : quel pays pour une société américaine dont le
  dirigeant vit au Maroc, et quels documents. Demande à envoyer depuis le lien **Support** en bas des pages du Seller
  Portal, ou depuis account.samsung.com (profil → **Contact us**).
- Jamais de VPN ni de fausse adresse pour obtenir un autre pays : Samsung contrôle les papiers (il demande parfois
  une preuve de résidence) et peut fermer le compte.
- Ne pas supprimer ni recréer le compte Samsung sans la réponse de Samsung (des développeurs n'ont pas pu réutiliser
  la même adresse).
- Le forum ([forum.developer.samsung.com](https://forum.developer.samsung.com)), où l'équipe développeurs de Samsung
  répond aux questions de pays, demande d'être membre du **Samsung Developer Portal**, distinct du Seller Portal :
  compte Business « Software4u LLC » créé le 19 octobre 2026 (pays de la société : United States). En navigation
  privée, autoriser les cookies tiers (l'œil barré de la barre d'adresse), sinon l'inscription finit sur « Internal
  Server Error ». Le lien **Support** du Seller Portal et **Nous contacter** du compte Samsung mènent au service client
  des téléphones (Afrique du Nord), qui ne traite pas le Galaxy Store. Question publiée le 19 octobre 2026 dans la
  rubrique **Galaxy Store Seller Portal** du forum (compte « SahaFitDev », sans nom de société ni numéro) : « Country/
  Region for a Corporate Seller: US company, owner living in Morocco ». Sans réponse au 2 novembre 2026 : relance
  postée ce jour-là en réponse sous la même question (jamais un nouveau sujet ni un nouveau compte) ; **TRACKING** du
  sujet pour être prévenu par e-mail d'une réponse.
- **Réponse le 3 novembre 2026** (Shamima, sur le forum) : le pays se change dans le **compte Samsung** ; le Seller
  Portal le reprend tout seul et ne permet pas de le changer lui-même. C'est aussi ce que dit l'aide officielle de
  Samsung ([samsung.com/uk/support](https://www.samsung.com/uk/support/apps-services/how-to-change-your-samsung-account-country-or-region)).
- **Fait le 3 novembre 2026 : compte Samsung de la société passé à United States**, le pays de la société, de sa
  banque et de son numéro D-U-N-S. Sur l'ordinateur, dans le navigateur (pas depuis l'application du téléphone) :
  account.samsung.com → **Profile** → **Edit personal information** → **Country or region** → United States →
  **Change**. Ce menu officiel n'est ni un VPN ni une fausse adresse : l'adresse reste celle de la société. Prochain
  changement de pays possible seulement à partir du **2 mai 2027** (180 jours). Le point rouge à côté du pays, sur la
  page du profil, n'est pas cliquable : il signale seulement le changement récent.
- **Fait le même jour : inscription Corporate Seller** (seller.samsungapps.com, pays USA verrouillé). Nom de la société
  et adresse écrits exactement comme sur la fiche D-U-N-S ; la case « Email of person in charge at partner company »
  laissée vide. Le nom du représentant, l'adresse et son numéro de téléphone peuvent être affichés aux utilisateurs du
  Galaxy Store.
- **Étape suivante : Request Commercial Seller Status** (bouton de la page de fin d'inscription, ou depuis le profil
  du Seller Portal). Samsung y demande le numéro D-U-N-S, la banque et peut-être un formulaire fiscal : c'est le
  propriétaire qui les tape, jamais envoyés dans une conversation, et jamais le W-9 tel quel (voir `docs/app-ios.md`,
  formulaire fiscal).
- **Blocage du 3 novembre 2026 : « Representative's Name » vide et grisé** dans la demande de statut commercial, qui
  ne peut donc pas partir. Samsung remplit cette case avec le **Key Principal** de la fiche D-U-N-S (réponses de
  Samsung Developer Relations sur le forum), et la fiche publique de Software4u LLC chez D&B n'en a pas (le nom du
  compte de connexion myD&B ne compte pas). D-U-N-S Profile Manager (smallbusiness.dnb.com) ne convient pas : sa
  vérification d'identité (Veriff) n'accepte qu'une adresse personnelle aux États-Unis, et le propriétaire vit au Maroc.
  Ne jamais y mettre une fausse adresse ni celle de la société (Sheridan).
- **Marche à suivre retenue le 3 novembre 2026** (recherche vérifiée sur les pages officielles de D&B et de Samsung) :
  - **D&B, formulaire de demande** : la page d'aide de D&B « What can I do if I am unable to verify my access to D-U-N-S
    Profile Manager? » renvoie vers https://support.dnb.com/?CUST=UpdateSMBBusInfo. Pas de Veriff, pas d'adresse
    personnelle aux États-Unis. Contact Info : choisir d'abord Country = Morocco, puis la vraie adresse au Maroc ; ne
    jamais cliquer sur une adresse américaine proposée (la page remet alors le pays sur United States). « Update or
    Correct DUNS » → « I know my DUNS Number » → cocher seulement « CEO / Owner / Principal Name » et « CEO / Owner /
    Principal Title » (nom comme sur le passeport, en lettres latines ; titre Owner). Joindre 2 documents de la société
    au nom exact et à l'adresse de la fiche D&B : les Articles of Organization du Wyoming avec leur Certificate of
    Organization (4 août 2025, adresse de Sheridan) et la lettre IRS CP 575, qui nomme le propriétaire « SOLE MBR » ; la
    lettre IRS 147C en secours. Pas besoin d'Operating Agreement (la société n'en a pas). Jamais de passeport, de relevé
    ni de lettre de banque : D&B les refuse. Ne jamais cliquer sur « Create New DUNS ». Délai annoncé par D&B : 12 jours
    ouvrés (jusqu'à 14), puis jusqu'à 30 jours ouvrés pour apparaître partout.
  - Si ce formulaire n'a pas la case « CEO / Owner / Principal Name » : la version Apple du même formulaire,
    https://support.dnb.com/?CUST=APPLEDEV (« Developer Program » → « Update or Correct DUNS »). Un seul case ouvert à
    la fois.
  - Secours : service.dnb.com → « Log In » → « Create User » (prénom, nom, e-mail, téléphone, société, sans adresse)
    → « My D-U-N-S and Associated Data on My Company » → « Other questions on the D-U-N-S number… » → « Chat ». Pas
    « USA D-U-N-S Update » (renvoie vers Profile Manager). Téléphone officiel du service client : 1-800-234-3867 (peut
    ne pas passer depuis le Maroc). Ne pas passer par le partenaire marocain de D&B (Inforisk Altares, payant, pour
    les sociétés marocaines) : risque d'un deuxième D-U-N-S. Aucun produit payant de D&B n'est nécessaire.
  - **Samsung, le même jour** : Seller Portal en anglais → Help → Contact us → « Contact us at the Customer Center »
    (fermer la fenêtre « Did you mean samsung.com? ») → service Galaxy Store, une seule capture de la case grisée,
    numéro du case D&B dans le message. Samsung répond d'habitude « corrigez D&B » : le ticket sert à noter le
    blocage. Pas de réponse dans un ticket existant : chaque relance est un nouveau ticket « Follow-up to ticket … ».
  - Quand D&B confirme : attendre 5 à 10 jours ouvrés (conseil de Samsung), vérifier que la fiche D&B montre le Key
    Principal, puis refaire « Request Commercial Seller Status » et l'authentification D-U-N-S depuis le même compte
    Seller Portal. Si la case reste vide, nouveau ticket Samsung avec la confirmation de D&B.
  - Ne jamais forcer la case dans la page du Seller Portal, ni créer un deuxième D-U-N-S ou un deuxième compte
    Seller Portal. Les vrais e-mails de D&B viennent d'une adresse @dnb.com.
- **Fait le 5 novembre 2026 : demande envoyée à D&B, case 34991019** (formulaire UpdateSMBBusInfo, connecté avec
  contact@software4u.cloud) : Key Principal = le propriétaire, titre Owner ; Legal Status corrigé de « Corporation » en
  Limited Liability Company (LLC) ; rien d'autre de changé. 3 PDF joints : Articles of Organization et Certificate of
  Organization du Wyoming, lettre IRS CP 575, Filing Information du Wyoming (statut Active). Réponse par e-mail à
  contact@software4u.cloud, jusqu'à 12 jours ouvrés (vers le 23 novembre 2026). Suivi : onglet « Case Status Report » du
  formulaire, avec le numéro du case.
- **Fait le même jour : vérification d'identité demandée par D&B** pour le case, par un e-mail de noreply_erb@dnb.com
  arrivé quelques minutes après la demande (« Complete Your Identity Verification », lien valable 48 h). Le lien menait
  à eu.veriff.com (Veriff, le service de vérification de D&B) : photo en direct du passeport et selfie, sans adresse aux
  États-Unis. Décision du propriétaire : sa pièce d'identité va aussi à D&B par Veriff, comme à Google ; elle n'est
  jamais envoyée dans une conversation. Faite le 5 novembre 2026 ; à la fin, Veriff renvoie sur l'accueil de dnb.com,
  c'est normal.
- **Fait le même jour : ticket Samsung envoyé** (Seller Portal → Help → Contact us → « Contact us at the Customer Center
  », qui ouvre apps-support-samsung.com/inquiry/general après l'acceptation des conditions du compte Samsung américain,
  seulement les 2 cases obligatoires) : Service Galaxy Store, Device « Seller Portal (web) », Inquiry Type General, une
  capture de la case grisée, numéro du case D&B dans le message. Réponse par e-mail à contact@software4u.cloud. On ne
  répond pas dans un ticket : sans réponse après environ 7 jours ouvrés, nouveau ticket qui commence par « Follow-up to
  ticket … ».
- **Réponse de Samsung au ticket** (help@apps-support-samsung.com, 5 novembre 2026), comme prévu : les cases grises (nom
  de la société en anglais, nom du représentant, adresse, ville) viennent de la fiche D&B et ne se modifient pas dans le
  Seller Portal. Corriger chez D&B, puis attendre la synchronisation, en général 2 à 5 jours ouvrés (jusqu'à 2
  semaines). Si la case reste vide : contacter le support D&B, puis nouveau ticket Samsung avec une capture de la
  réponse de D&B et le numéro D-U-N-S (à Samsung seulement). Le lien vers les partenaires locaux de D&B ne concerne pas
  Software4u LLC : sa fiche est américaine, et le partenaire marocain créerait un deuxième D-U-N-S. Samsung rappelle
  aussi que le titulaire du compte bancaire doit s'écrire exactement comme la société, sans signe inutile : « Software4u
  LLC », pas « Software4u L.L.C. ».
- **Résolu par D&B le 6 novembre 2026** (e-mail de donotreply@iresearch.dnb.com, « Resolved Inquiry », case de recherche
  11237287, suivi 11178416, en un jour au lieu de 12) : « CEO or Primary Principal » = le propriétaire, vérifié «
  through a company spokesperson ». Le même e-mail dit la forme juridique mise à jour mais affiche encore « Legal Form:
  Corporation » au lieu de LLC : sans effet pour Samsung, qui ne reprend de la fiche que le nom de la société, le
  représentant, l'adresse et la ville. Ne pas redemander la correction pendant la synchronisation avec Samsung ; plus
  tard, si besoin, par service.dnb.com. Suite : attendre 2 à 5 jours ouvrés (jusqu'à 2 semaines), vérifier le nom sur la
  fiche publique D&B, puis refaire Request Commercial Seller Status et l'authentification D-U-N-S, une seule fois ; si
  la case reste vide, ne rien envoyer et ouvrir un nouveau ticket Samsung avec une capture de cet e-mail de D&B.
- **Banque pour la demande Samsung : le compte Wise Business de Software4u LLC**, solde USD → détails du compte, onglet
  des virements internationaux (Swift), jamais l'onglet des virements américains (ACH, routing number). Bank Name et
  Branch Address = la banque et l'adresse affichées dans cet onglet (« & » remplacé par AND) ; Branch Name = Head Office
  si Wise n'en donne pas ; Account Number et SWIFT = ceux de cet onglet ; Account Holder = exactement « Software4u LLC »
  ; Intermediary BIC vide si Wise n'en affiche pas. C'est le propriétaire qui les tape : aucun numéro dans une
  conversation. Tant que les ventes passent par Stripe, Samsung n'a rien à verser sur ce compte.
- **Fait le 7 novembre 2026 : demande de statut commercial envoyée.** « Representative's Name » rempli tout seul après
  la mise à jour de D&B (un jour de synchronisation). Company Name (Native Language) = Software4u LLC ; banque : Wise US
  Inc, Head Office, 108 W 13th St Wilmington DE 19801 (le formulaire n'accepte ni virgule ni « XXX » à la fin du code
  SWIFT : 8 caractères), titulaire Software4u LLC, minimum de versement 150 USD ; commentaires : site, description de
  l'application, APK seulement sur le site, société du Wyoming dirigée depuis le Maroc, Premium payé par Stripe et non
  par Samsung IAP. Profil : « Commercial Distribution Request in Progress ». Samsung répond par e-mail en quelques jours
  ; les informations ne changent plus que par le support. Après l'accord : Seller's Home URL https://saha-fit.com dans «
  Information for Seller Page », puis la version Galaxy Store de l'application.
- **Refus du 9 novembre 2026** (e-mail « Your sales contract app has been rejected », foryourapps@samsung.com) : ce
  n'est pas l'application, encore jamais envoyée, mais la demande de statut commercial. Trois raisons : (1) le secteur
  de la fiche D&B est « non-classifiable establishment » (SIC 99992222, NAICS 999990) ; (2) la fiche D&B n'a pas de site
  web ; (3) l'e-mail du compte vendeur (l'identifiant du compte Samsung, contact@software4u.cloud) doit avoir le domaine
  de l'e-mail affiché sur le site officiel. Correction conseillée : chez D&B, même formulaire que le case 34991019, SIC
  7372 (73729901 Application Computer Software), NAICS 513210 (Software Publishers) et le site https://saha-fit.com ;
  puis, dans account.samsung.com, changer l'identifiant du même compte Samsung pour contact@saha-fit.com (Profile →
  Manage Samsung account → Email ID → Change ; le Seller Portal suit, d'après la FAQ de Samsung) ; jamais de nouveau
  compte Samsung ni de second compte Seller Portal (un autre vendeur a été refusé pour « D-U-N-S being used in another
  commercial seller request ») ; attendre 5 à 10 jours ouvrés après D&B, puis refaire la demande avec le plan de
  publication dans « Comments to the Person in Charge ». Autre voie possible : garder contact@software4u.cloud et donner
  à D&B le site https://software4u.cloud (site de la société, qui affiche cette adresse), au risque d'un refus « website
  does not match application ». Le « Contact us » du Seller Portal est fermé du 14 novembre 15 h au 15 novembre 15 h
  GMT.
- **Choix du propriétaire, 9 novembre 2026 : la voie software4u.cloud.** Le compte Samsung garde
  contact@software4u.cloud ; le site de la société https://software4u.cloud affiche cette adresse, « © 2026 Software4u
  LLC — Wyoming, USA » en bas de page et une page Réalisations avec SahaFit (saha-fit.com), Real3DRender et AI Darasa.
  Chez D&B : site https://software4u.cloud, SIC 7372 (73729901), NAICS 513210, Legal Status LLC. Ne pas changer
  l'adresse du compte Samsung ; jamais de nouveau compte.
- **Fait le 9 novembre 2026 : demande envoyée à D&B, case 35001215** (même formulaire, mêmes 3 PDF) : Legal Status LLC,
  SIC 73729901, NAICS 513210, et dans Additional Details le site https://software4u.cloud (le formulaire n'a pas de case
  pour le site). Jusqu'à 12 jours ouvrés annoncés. Ensuite : vérifier la fiche D&B (secteur et site), attendre 5 à 10
  jours ouvrés, puis refaire la demande de statut commercial depuis le même compte (bouton « Request Corporate
  Commercial Seller » ou Profile → Request Commercial Seller Status), avec la banque Wise comme le 7 novembre et le
  texte de `docs/galaxy-store/seller-request-comment-en.txt` (1 421 caractères, limite 1 500) dans « Comments to the
  Person in Charge ».
- **Réponse de D&B du 12 novembre 2026** au case 35001215 (« Resolved Inquiry », case de recherche 11259134) : le
  secteur (« Line of Business ») est mis à jour. La forme juridique reste « Corporation » et c'est normal : D&B n'a que
  Sole Proprietorship, Partnership et Corporation, et classe une LLC en Corporation ; ne plus la redemander. L'e-mail ne
  dit rien du site web : vérifier sur la fiche publique (D&B Business Directory) si https://software4u.cloud y figure ;
  sinon le demander par service.dnb.com (Log In → « Other questions on the D-U-N-S number… » → Chat ou case), avant de
  refaire la demande Samsung.

### Paiement dans le Galaxy Store

Recherche du 3 novembre 2026 (règles de Samsung relues en anglais, coréen et chinois) :

- **Samsung n'impose pas son paiement (Samsung IAP) à une application qui n'est pas un jeu.** Ses règles disent
  « recommended » (Distribution Guide, règle 1.1.10 ; App Review Policy du Seller Portal, juillet 2026), et sa FAQ
  répond « Samsung has always supported third-party payment systems, and we will continue to do so ». Seule la
  version coréenne de la règle l'impose, et seulement aux jeux. **Stripe peut donc rester**, et Samsung ne prend
  aucune commission sur ces ventes : son partage ne porte que sur les achats faits avec Samsung Checkout.
- **Avec Samsung IAP**, Samsung garderait 15 % d'un abonnement et 20 % d'un achat simple (depuis le 15 mai 2025),
  paierait la TVA dans la plupart des pays, et verserait chaque mois en dollars au-delà du minimum de 150 $.
  RevenueCat gère le Galaxy Store en Android natif, mais pas encore dans son module Capacitor (version 14.0.0 du
  28 octobre 2026).
- **Obligatoire quel que soit le paiement** :
  - une version Galaxy Store distincte de l'APK du site, que le serveur reconnaît (comme l'iPhone) pour cacher la
    bannière de mise à jour de l'APK et les liens de téléchargement de saha-fit.com/android : Samsung interdit les
    mises à jour hors du Galaxy Store, le téléchargement d'applications depuis l'application et la promotion d'autres
    magasins (règles 1.1.8, 1.2.8, 1.3.7 et 3.2.2 du Distribution Guide) ;
  - montrer les achats possibles dans les captures et la description (règle 1.3.4) ;
  - donner à l'équipe de vérification de Samsung un compte de test déjà Premium, car une fausse carte ne passe pas
    avec Stripe en mode réel ;
  - choisir le nom de paquet : le même que l'APK du site (les deux s'écrasent l'un l'autre) ou un autre, ce que Samsung
    conseille pour une application qui utilise Samsung IAP. Le Seller Portal rappelle (fenêtre « Please check the ADV
    registration status of your apps », 5 novembre 2026) que la vérification des développeurs Android vaut aussi dans le
    Galaxy Store, d'abord au Brésil, à Singapour, en Thaïlande et en Indonésie depuis le 30 septembre 2026 :
    `com.software4u.sahafit` avec la clé `18:23:46…FA:90` est déjà enregistré (voir plus haut) ; un autre nom de paquet
    ou une autre clé devrait d'abord être enregistré dans l'Android Developer Console.
- Sources : [Distribution Guide](https://developer.samsung.com/galaxy-store/distribution-guide.html),
  [FAQ du Galaxy Store](https://developer.samsung.com/galaxy-store/faq.html),
  [partage des revenus depuis mai 2025](https://developer.samsung.com/sdp/news/en/2025/03/13/new-revenue-share-model-for-galaxy-store).
- **Choix du 7 novembre 2026** : Stripe reste (pas de Samsung IAP), avec le même nom de paquet `com.software4u.sahafit`
  et la même clé que l'APK du site, déjà enregistrés dans l'ADC. La version Galaxy Store est prête dans le code : voir
  les parties suivantes.

### Publier la version Galaxy Store

La version Galaxy Store est un APK à part, compilé par le même workflow **android-release** avec **store = galaxy** :
même package `com.software4u.sahafit`, même clé de signature, même site. Seule différence : son user agent contient
`SahaFitStore/galaxy`, et le site lui cache ce que Samsung interdit (voir « Ce que la version Galaxy ne montre pas »).
Ce repère est écrit dans l'APK au moment de la compilation : il marche même quand Samsung installe le fichier à la main
pour ses essais. Le code du site qui cache tout cela doit être sur `main`, donc en ligne, avant le premier envoi.

Tout se fait sur l'ordinateur :

1. GitHub → **Actions** → **android-release** → *Run workflow*, avec **Use workflow from : main** (une version Galaxy
   ne se compile que depuis `main`) :
   - **store** : **galaxy** ;
   - **version_name** : comme pour le site (`1.3.0`…), jamais avec le mot `debug` ;
   - **force_update** : décoché. La version Galaxy n'a jamais d'écran bloquant, et l'exécution s'arrête si la case est
     cochée ;
   - **publish** : sans effet avec **galaxy** (rien n'est publié sur saha-fit.com) ; décoche-le quand même.

   Le secret `GOOGLE_SERVICES_JSON` (réglage 3, « Firebase ») est obligatoire : la version Galaxy doit recevoir les
   notifications, et sans lui l'exécution s'arrête.
2. Compte 10 à 15 minutes. Le résumé de l'exécution donne le magasin (« Store: galaxy »), l'empreinte du certificat,
   le SHA-256 de l'APK, son user agent, ses autorisations (utiles pour Data Safety) et la vérification des pages de
   16 Ko. Puis l'exécution → **Artifacts** → `sahafit-galaxy-<nom>-<code>` (par exemple `sahafit-galaxy-1.3.0-15`) :
   télécharge-le. Il contient `sahafit-galaxy-<nom>-<code>.apk`, avec des `_` à la place des points du nom (par
   exemple `sahafit-galaxy-1_3_0-15.apk`), et `mapping.txt`.
3. Garde une copie de l'APK et de `mapping.txt`, dans un dossier par version, avec une sauvegarde : GitHub efface
   l'artefact après 30 jours. L'APK sert si Samsung le redemande, et `mapping.txt` décode un rapport de plantage de
   cette version.
4. Essaie cet APK sur un téléphone avant de l'envoyer (« À vérifier sur un vrai téléphone », partie « La version
   Galaxy Store »).
5. Seller Portal ([seller.samsungapps.com](https://seller.samsungapps.com)) : la première fois, voir « La première fiche
   dans le Seller Portal », plus bas. Ensuite, pour chaque nouvelle version : **Apps** → SahaFit → **Update** → menu
   **Binary** → l'icône de modification du fichier → **Upload** → le nouvel APK → **Save**. Puis menu **Review** : en
   anglais, ce qui change pour les membres. Puis envoie en vérification.

À retenir :

- **Toujours l'APK, jamais un AAB** : avec un AAB, Samsung signerait l'application avec une autre clé. L'APK du site ne
  s'installerait plus par-dessus, il faudrait enregistrer cette clé dans l'Android Developer Console, et une application
  envoyée une fois en AAB ne revient plus jamais à l'APK.
- **Jamais cet APK sur saha-fit.com ni sur Uptodown** : il ne montre aucune mise à jour, ses membres resteraient sur
  cette version. Le workflow ne le publie jamais ; ne le dépose pas à la main non plus.
- **Un seul compteur de versions** : le versionCode est le numéro de l'exécution, pour le site comme pour Galaxy, donc
  deux APK n'ont jamais le même. Toujours une nouvelle exécution (*Run workflow*), jamais *Re-run jobs*. Le Seller
  Portal refuse un numéro plus bas que celui de la version déjà envoyée.
- **Une correction que tous les membres doivent avoir** (*force_update* sur le site) **demande aussi un envoi à
  Samsung** : la version Galaxy n'affiche jamais le bandeau « Nouvelle version de SahaFit » ni l'écran bloquant. Ses
  membres n'ont la correction qu'une fois la nouvelle version Galaxy acceptée par Samsung. Une correction du site
  seulement arrive tout de suite, comme toujours.
- **Les deux versions se remplacent** (même package, même clé) : celle qui a le plus grand versionCode remplace
  l'autre. Le Galaxy Store peut proposer sa version aux membres qui ont l'APK du site sur un téléphone Samsung : ils
  passent alors à la version Galaxy, sans danger. Un membre de la version Galaxy peut revenir à l'APK du site depuis
  Chrome si son numéro est plus haut. Depuis Android 14, le téléphone demande une confirmation avant qu'une autre source
  mette l'application à jour. Les données et la connexion restent : c'est la même application.
- **Le nom du fichier** : le Seller Portal n'accepte dans un nom de fichier que des lettres, des chiffres, `_` et `-`,
  et jamais deux fois le même nom. L'exécution le fait déjà : les points (et tout autre signe) du nom de version
  deviennent des `_` (`sahafit-galaxy-1_3_0-15.apk`). Ne renomme pas le fichier.

### La première fiche dans le Seller Portal

Seulement après l'accord de Samsung sur le statut commercial (par e-mail, et dans le profil du Seller Portal), et après
le Seller's Home URL (voir plus haut). Tout se fait sur l'ordinateur, dans le Seller Portal en anglais. C'est toi qui
tapes chaque réponse : aucun mot de passe ni numéro dans une conversation.

1. **Add New App** (en haut à droite) → **Android**. Langue par défaut : **English** (obligatoire dès que l'application
   est vendue dans deux pays, règle 1.3.2).
2. Menu **Binary** → **Add Binary** : l'envoi d'un **APK** (jamais un AAB, ni une clé gérée par Samsung) → l'APK de
   l'exécution → « Google Mobile Services » : **Yes** (notifications Firebase, connexion Google) → **Save**. Puis, dans
   les détails du fichier, vérifie :
   - le package `com.software4u.sahafit`, la version et le versionCode de l'exécution ;
   - la vérification des développeurs Android (ADV) : « Install available » (le package et la clé sont enregistrés
     dans l'ADC ; ce statut se met à jour toutes les 5 minutes) ;
   - les plateformes natives (au moins `arm64-v8a`, en 64 bits) et la vérification des pages de 16 Ko, si elle est
     affichée.
3. Menu **App Information** :
   - les textes de `docs/galaxy-store/listing/<langue>.md` : `en.md` dans la langue par défaut, puis les 6 autres
     langues (**Advanced** → **+ Add**). Copie chaque partie sans son titre `##`. Le nom est « SahaFit », comme sous
     l'icône du téléphone. Si une fonction, une offre ou un prix qu'ils décrivent change, corrige les 7 fichiers (et
     ceux d'Uptodown), puis la fiche ;
   - l'icône : `docs/play-store/icon-512.png` (512 × 512, moins de 1 024 Ko) ;
   - les captures : celles de `docs/play-store/screenshots/fr/`, plus une de la page **Abonnement** (les offres
     Premium) : la règle 1.3.4 demande que les achats se voient dans les captures. Aucune capture ne montre un autre
     magasin, l'APK, ni la vidéo ou la miniature YouTube d'un autre créateur. Si le Seller Portal refuse une capture de
     plus, remplace `08-espace-coach.png` ;
   - la catégorie **Health & Fitness** (ou la plus proche), l'âge **18+** (les conditions d'utilisation réservent
     SahaFit aux 18 ans et plus) ;
   - Customer support URL `https://saha-fit.com`, e-mail `contact@saha-fit.com`, Privacy policy URL
     `https://saha-fit.com/en/legal/privacy`.
4. Menu **Country/Region & Price** : **Free**. La Chine est exclue d'office (Google Mobile Services). Laisse la
   **Russie** de côté tant qu'il n'y a pas de captures en russe : depuis le 22 avril 2026, Samsung exige pour la Russie
   une description et des captures en russe.
5. Menu **Data Safety** : réponds d'après la politique de confidentialité (`content/privacy-policy/en.mdx`), comme pour
   la « Sécurité des données » de Google ([play-store.md](play-store.md), § 3.11).
6. Menu **Minor Regulation Response** (États-Unis, loi du Texas) : Samsung demande si l'application est dispensée du
   consentement des parents ; réponds d'après la page (SahaFit est réservé aux 18 ans et plus), puis **Save**. Plus
   tard, un nouvel achat dans l'application compte comme un « changement important » à déclarer ici.
7. Menu **Review**, en anglais :
   - le compte de test : le même que pour Apple et Google ([app-store.md](app-store.md), § 4.5 : Premium à vie et
     formule Coach, avec le 2e compte coach qui lui envoie un programme). Il doit être déjà Premium : une fausse carte
     ne passe pas avec Stripe en mode réel ;
   - colle `docs/galaxy-store/review-notes-en.txt`, puis remplace `<demo account e-mail>` et `<demo account password>`
     par l'adresse et le mot de passe du compte, tapés toi-même dans le Seller Portal (jamais dans le dépôt ni dans une
     conversation) ;
   - une vidéo est facultative (la course écran verrouillé, comme pour Apple).
8. Menu **Publication** : **Publish manually** (la vente ne commence que quand tu cliques), accepte les règles
   américaines d'exportation, puis **Save**. Puis envoie en vérification.

Samsung vérifie l'application avant la vente, puis encore après : ce que la version Galaxy cache doit rester caché pour
de bon. La réponse arrive par e-mail. Un refus cite la règle en cause (souvent avec une vidéo) : corrige, puis renvoie
avec une note, en anglais, qui dit ce qui a changé.

### Ce que la version Galaxy ne montre pas

Samsung interdit les mises à jour hors du Galaxy Store, le téléchargement d'une application depuis l'application, la
promotion d'autres magasins et les noms de Samsung (règles 1.1.8, 1.2.8, 1.3.7, 3.2.2 et 3.2.3 du Distribution Guide).
Le site reconnaît la version Galaxy à `SahaFitStore/galaxy` et lui cache :

- le bandeau « Nouvelle version de SahaFit » et l'écran bloquant de mise à jour de l'APK ;
- le lien de Profil → « Version de l'app » : la ligne montre la version et son numéro, sans lien ni « Vérifier les
  mises à jour » ;
- saha-fit.com/android et saha-fit.com/iphone, qui renvoient à l'accueil, et /api/android/apk (le lien de l'APK), qui
  renvoie aussi à l'accueil sans rien télécharger ;
- dans la carte « Notifications sur cet appareil », le message qui propose une autre version de l'application pour
  avoir les notifications (la version Galaxy les a toujours) ;
- les noms des autres magasins dans les textes d'abonnement : un ancien abonnement pris sur Google Play ou sur l'App
  Store y est décrit par un texte neutre (« il se gère là où tu l'as pris »), sans nom ni lien, sur la page Abonnement
  et dans la suppression du compte ;
- dans le choix de la voix (course, HIIT, sac de frappe), le conseil qui parle de Google Play : à la place, « ouvre les
  paramètres de ton téléphone et cherche « synthèse vocale » » ;
- le nom Samsung : il n'apparaît nulle part dans l'application (la note « Bloqueur automatique » est sur
  saha-fit.com/android, qui renvoie à l'accueil) ;
- dans les conditions de vente, la partie sur les achats dans l'application iPhone par l'App Store : la version Galaxy
  a les conditions du site sans elle.

Rien ne change pour le reste : Stripe pour Premium, les formules Coach et les crédits IA (dans un onglet Chrome, avec le
retour dans l'application, comme l'APK du site), la connexion Google, les notifications, le GPS et les pas écran
verrouillé, les annonces vocales. Seule exception à la règle des noms : la politique de confidentialité, la même pour
tout le monde, nomme Apple et l'App Store parmi les sociétés qui reçoivent des données (la loi demande de les nommer).

Règles à garder, car la version Galaxy charge saha-fit.com en direct :

- une annonce de la cloche ne parle jamais d'une version de l'APK et ne met jamais de lien vers /android ou /iphone ;
- un nouveau texte qui nomme l'APK, Samsung ou un autre magasin (Google Play, App Store, Uptodown) se cache à la
  version Galaxy par son user agent, comme pour l'iPhone (`CLAUDE.md`, « Galaxy Store Rules »).

## Correctif du module de pas

**Pourquoi** : deux défauts, côté Android.

- La version 8.0.43 de `@capgo/capacitor-pedometer` cesse d'écouter le compteur de pas (`TYPE_STEP_COUNTER`) dès que
  l'application passe en arrière-plan, écran verrouillé compris (`handleOnPause`), et l'écoute de nouveau au retour
  (`handleOnResume`). Or la documentation d'Android le dit : l'application doit rester inscrite, le compteur ne compte
  pas les pas s'il n'est pas activé. Sur un téléphone où aucune autre application (Google Fit, Samsung Health…) ne le
  garde actif, les pas d'une course écran verrouillé seraient perdus.
- Écran éteint, certains téléphones gardent les pas comptés dans la mémoire du capteur (sa file d'attente) et ne les
  envoient à l'application que par paquets, à plusieurs minutes d'intervalle, alors que le service GPS tourne toujours.
  Vu sur une vraie marche (APK 1.2.0, écran verrouillé dès le départ, pause automatique activée) : des paquets à 227 s,
  277 s et 135 s d'écart. Un paquet de 416 pas arrivé juste après une pause automatique ne disait pas combien de ses pas
  venaient d'avant la pause : la course n'a gardé que 697 des 1 113 pas du téléphone (couverture 65 %).

**Le correctif** : `patches/@capgo__capacitor-pedometer@8.0.43.patch`, côté Android seulement, chaque changement marqué
d'un commentaire « SahaFit patch » :

- Il retire ces deux appels. Le module reste inscrit du départ de la course jusqu'à sa fin (`stopMeasurementUpdates`) ou
  la fermeture de l'application (`handleOnDestroy`), qui le désinscrivent toujours.
- Tant que le compteur tourne, il demande au capteur, toutes les 5 secondes, d'envoyer tout de suite les pas qu'il garde
  (`SensorManager.flush`) : écran éteint, ils arrivent en quelques secondes au lieu de quelques minutes. Ces demandes
  partent du fil principal de l'application, celui où arrivent déjà les pas du capteur : aucun pas ne se perd, et rien
  ne reste après l'arrêt ou la fermeture. Elles ne réveillent jamais le téléphone d'elles-mêmes : pendant une course,
  le service GPS le garde éveillé (verrou de veille partiel), elles partent donc bien toutes les 5 secondes.
- Une nouvelle fonction, `flush({ timeoutMs })`, fait la même demande sur le moment et répond quand le capteur a tout
  envoyé : `{ flushed: true, requestedAt }` (tous les pas que le capteur avait comptés à l'heure `requestedAt` sont
  arrivés avant cette réponse), ou `{ flushed: false }` quand la réponse du capteur ne vient pas à temps (1,5 s par
  défaut), quand le compteur ne tourne pas, quand le capteur refuse, ou à l'arrêt. Elle ne renvoie jamais d'erreur. Le
  site s'en sert à la pause et à l'arrivée quand le total peut être en retard (juste après un déverrouillage) : le
  total est alors complet jusqu'à ce moment, sans attendre un nouveau pas
  (`src/features/running/service/native-step-provider.ts`). Les versions de l'application compilées avant ce correctif
  (1.2.0 comprise) n'ont pas cette fonction : l'appel échoue, et le site attend le prochain pas, comme avant.

Les autres fonctions du module et leurs réponses ne changent pas (le site sert aussi les versions plus anciennes de
l'application), et la règle R8 `-keep class app.capgo.pedometer.** { *; }` (`mobile/android/app/proguard-rules.pro`)
garde aussi la nouvelle fonction. Le côté iPhone n'est pas touché.

**Comment il s'applique** : il est déclaré dans `pnpm-workspace.yaml` (`patchedDependencies`), et son empreinte est
dans `pnpm-lock.yaml`. Chaque `pnpm install` l'applique, même avec `--ignore-scripts`, y compris celui des workflows
`android`, `android-release`, `ios` et `ios-release` (`pnpm install --frozen-lockfile`, qui s'arrête si le correctif ne
correspond plus à son empreinte). pnpm installe la copie corrigée dans son propre dossier
(`node_modules/.pnpm/@capgo+capacitor-pedometer@8.0.43_patch_hash=…`), et `pnpm mobile:sync` (`pnpm mobile:sync:ios`
pour l'iPhone) y fait pointer Gradle (`mobile/android/capacitor.settings.gradle`) et Xcode
(`mobile/ios/App/CapApp-SPM/Package.swift`) : chaque workflow le fait avant de compiler. Sur un PC Windows, pnpm
raccourcit autrement ce nom de dossier : après un `pnpm mobile:sync` sur ton PC, la ligne du module peut changer dans
ces deux fichiers. C'est sans effet : chaque workflow réécrit la sienne avant de compiler. Le nom du dossier contient
l'empreinte du correctif : chaque changement du correctif le change aussi, et `pnpm mobile:sync` remet ces deux
fichiers à jour.

Si `pnpm install` échoue sur GitHub avec « ENOENT … patches/… » ou « The current "patchedDependencies" configuration
doesn't match », le dossier `patches/`, `pnpm-workspace.yaml` ou `pnpm-lock.yaml` n'a pas été envoyé avec le reste.

**Mettre à jour le module plus tard** : le correctif ne vaut que pour 8.0.43. Si tu changes seulement la version, pnpm
s'arrête (« ERR_PNPM_UNUSED_PATCH ») : c'est voulu, le correctif ne peut pas disparaître sans qu'on le voie. Tout se
fait sur l'ordinateur, à la racine du dépôt :

1. Sur l'ordinateur : ouvre, sur GitHub (`Cap-go/capacitor-pedometer`), le fichier
   `android/src/main/java/app/capgo/pedometer/CapacitorPedometerPlugin.java` de la nouvelle version. Le correctif ne
   sert plus que si elle fait tout ce qu'il fait : `handleOnPause` n'appelle plus `unregisterListener` ni
   `handleOnResume` `registerListener`, le capteur est vidé toutes les 5 secondes, et une fonction `flush` répond
   exactement `{ flushed: true, requestedAt }` ou `{ flushed: false }` (le site l'attend sous ce nom et sous cette
   forme). C'est peu probable ; dans le doute, garde-le et passe à l'étape 2. S'il ne sert plus : supprime la ligne
   `'@capgo/capacitor-pedometer@8.0.43'` de `pnpm-workspace.yaml` (et la section `patchedDependencies` si elle est vide)
   et le fichier du correctif, change la version dans `package.json`, lance `pnpm install`, puis passe à l'étape 5.
2. Sinon, sur l'ordinateur : change la version dans `package.json` (toujours exacte, sans `^`), supprime la ligne
   `'@capgo/capacitor-pedometer@8.0.43'` de `pnpm-workspace.yaml` mais **garde** le fichier du correctif sous les yeux,
   puis lance `pnpm install`.
3. Sur l'ordinateur : `pnpm patch @capgo/capacitor-pedometer@<nouvelle version>` affiche un dossier. Dans ce dossier,
   ouvre `android/src/main/java/app/capgo/pedometer/CapacitorPedometerPlugin.java` et refais les changements de
   l'ancien fichier du correctif : les lignes `-` à retirer, les lignes `+` à ajouter. Ce sont les deux appels retirés
   de `handleOnPause` et `handleOnResume` ; les imports (`SensorEventListener2`, `Handler`, `Looper`, `ArrayDeque`,
   `ArrayList`, `List`) et `SensorEventListener2` ajouté après `implements` ; les constantes, champs et fonctions du
   vidage (de `PERIODIC_FLUSH_MS` à la classe `PendingFlush`), la fonction `flush` et `onFlushCompleted` ; et les
   appels `startFlushes()` (dans `startMeasurementUpdates`, après une inscription réussie) et `stopFlushes(...)` (au
   début de l'arrêt dans `stopMeasurementUpdates` et `handleOnDestroy`). Si la nouvelle version a changé ces
   fonctions, garde le même effet : le site compte sur les réponses de `flush` décrites plus haut.
4. Sur l'ordinateur : `pnpm patch-commit "<le dossier affiché>"` écrit
   `patches/@capgo__capacitor-pedometer@<nouvelle version>.patch` et sa ligne dans `pnpm-workspace.yaml`, puis
   réinstalle. Supprime l'ancien fichier `patches/@capgo__capacitor-pedometer@8.0.43.patch`. Mets aussi la version à
   jour dans le commentaire en tête de `src/features/running/service/native-step-provider.ts`.
5. Sur l'ordinateur : `pnpm mobile:sync` puis `pnpm mobile:sync:ios`. Vérifie que
   `node_modules/@capgo/capacitor-pedometer/android/src/main/java/app/capgo/pedometer/CapacitorPedometerPlugin.java`
   contient « SahaFit patch » (sauf si l'étape 1 l'a rendu inutile). Envoie `package.json`, `pnpm-lock.yaml`,
   `pnpm-workspace.yaml`, `patches/` et les deux fichiers de chemins (`capacitor.settings.gradle`, `Package.swift`).
6. Sur l'ordinateur : GitHub → **Actions** → les workflows **android** et **ios** de ce commit doivent être verts (le
   workflow **android** est le seul à compiler le Java du correctif : une erreur dans `CapacitorPedometerPlugin.java`
   veut dire qu'un changement de l'étape 3 a été mal refait). Puis,
   sur le téléphone Android, avec l'APK de test (« Tester l'application sans publier ») : l'étape 5 de « À vérifier sur
   un vrai téléphone » (course écran verrouillé, pas complets).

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
l'APK de l'exécution) puis après (le parcours depuis Chrome et une mise à jour). La version Galaxy Store a sa propre
liste, à la fin.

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
   tracé a des trous, le plan B est le module Transistorsoft (licence payante), branché au même endroit. Pour les
   **pas**, sur le téléphone Android : avant le départ, l'écran de préparation affiche « Podomètre du téléphone :
   autorisation demandée à l'étape suivante » ; touche **Préparer le GPS** : Android demande d'abord l'**activité
   physique** (touche « Autoriser »), **puis** la position. Pour une course « Tapis / sans GPS », la même demande
   arrive à **Démarrer**. Au déverrouillage, le nombre de pas inclut ceux faits écran éteint. Dans l'historique, sur le
   téléphone Android, la ligne des pas de la course affiche « Mesuré » avec « Podomètre du téléphone », sans « Partiel »
   ni « Les capteurs couvrent … de la durée active ». Sinon, sur le téléphone Android, vérifie Paramètres →
   Applications → SahaFit → Autorisations → Activité physique ; si elle est accordée et que les pas manquent, une
   règle R8 manque peut-être, ou le correctif du module n'est pas dans l'APK (sur l'ordinateur :
   `mobile/android/app/proguard-rules.pro`, et « Correctif du module de pas » plus haut).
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

### La version Galaxy Store

Avant chaque envoi à Samsung, avec l'APK d'une exécution **store = galaxy** (« Publier la version Galaxy Store ») :

1. Sur l'ordinateur : dézippe l'artefact `sahafit-galaxy-<nom>-<code>` et copie l'APK `sahafit-galaxy-…-<code>.apk` sur
   le téléphone (câble USB vers le dossier *Download*, ou Google Drive).
2. Sur le téléphone Android : installe-le depuis l'application **Fichiers**, comme l'APK de l'exécution (étape 3 de
   « Avant de publier »). Il s'installe par-dessus l'APK du site si son numéro est plus haut (même clé) ; une copie
   Google Play ou un APK de test doit être désinstallé d'abord. Sur un Samsung dont le « Bloqueur automatique » est
   activé, l'installation par fichier est refusée : coupe-le le temps de l'essai, puis réactive-le.
3. Sur le téléphone Android : **rien sur les mises à jour**. Aucun bandeau « Nouvelle version de SahaFit » ni écran
   bloquant, même quand une version plus récente est publiée sur saha-fit.com. Profil → « Version de l'app » montre la
   version et son numéro, sans lien ni « Vérifier les mises à jour ». Dans le choix de la voix (course ou HIIT), le
   conseil parle des paramètres du téléphone, jamais de Google Play.
4. Sur le téléphone Android, ce qui doit marcher comme avec l'APK du site (étapes 5 à 9 de « Avant de publier ») :
   - les **notifications** : activer, « Envoyer un test », toucher la notification ouvre la bonne page ;
   - un **achat Stripe** et le **retour dans l'application** : accès Premium tout de suite ; « Gérer mon abonnement » ;
   - la **connexion Google** ;
   - une **course écran verrouillé**, avec le GPS et les pas ;
   - les **annonces vocales**, écran verrouillé compris.
5. Sur le téléphone Android, ce que Samsung essaie aussi :
   - la **touche Retour** (ou le geste retour) sur chaque grand écran : elle revient à l'écran d'avant, et sur l'accueil
     elle quitte l'application, sans plantage ;
   - la **rotation** : tourne le téléphone sur l'accueil, pendant un HIIT et pendant une course : rien ne plante, rien
     n'est coupé ;
   - les **sons en mode silencieux** : lance un HIIT, passe le téléphone en silencieux, puis reçois un appel. Samsung
     demande qu'aucun son ne passe en mode silencieux ni pendant un appel (règle 1.4.1) : si des bips ou la voix
     passent, signale-le avant l'envoi.
6. Sur l'ordinateur (facultatif), les pages cachées, dans Chrome : F12 → ⋮ → **More tools** → **Network conditions** →
   *User agent* : décoche « Use browser default » et colle
   `Mozilla/5.0 (Linux; Android 14) SahaFitApp/android SahaFitStore/galaxy`. Ouvre saha-fit.com/fr/android,
   saha-fit.com/fr/iphone et saha-fit.com/api/android/apk : les trois arrivent sur l'accueil. Ferme les outils (F12)
   pour revenir à la normale.
7. Sur le téléphone Android : remets ensuite l'APK du site. Il ne s'installe par-dessus que si son numéro (versionCode)
   est plus haut que celui de la version Galaxy. Sinon, ouvre SahaFit une fois en ligne (les courses hors ligne
   partent), désinstalle-le, installe l'APK du site, puis reconnecte-toi.

## iOS

Même projet Capacitor, compilé par GitHub sur ses Mac : voir [app-ios.md](app-ios.md) (réglages, envoi sur TestFlight)
et [app-store.md](app-store.md) (fiche et déclarations App Store Connect).
