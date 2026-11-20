# Application iPhone (Capacitor)

L'application SahaFit de l'App Store est la même coque Capacitor 8 que sur Android : elle ouvre **saha-fit.com**. Le
contenu (exercices, programmes, vidéos, annonces) peut changer sur le site à tout moment, mais toute nouvelle fonction
importante et tout changement de fonctionnement qui arrivent dans l'application iPhone partent avec une nouvelle
version envoyée à Apple, avec `docs/app-store/review-notes-en.txt` mis à jour pour les décrire, et restent cachés dans
l'application iPhone jusqu'à la validation de cette version (règles 2.5.19 et 2.3.1(a) d'Apple ; voir « Quand envoyer
une nouvelle version » plus bas). Seul ce qu'une page web ne peut pas faire passe par des modules natifs :

| Fonction | Module | Code |
|---|---|---|
| GPS écran verrouillé (course) | `@capgo/background-geolocation` (mode d'arrière-plan « location ») | `src/features/running/service/native-location-provider.ts` |
| Pas écran verrouillé (course) | `@capgo/capacitor-pedometer` (CMPedometer, autorisation « Mouvements et forme ») : le podomètre de l'iPhone compte aussi quand l'application est en arrière-plan, et donne les pas exacts de n'importe quel moment de la course ; une version sans ce module garde l'estimation par les mouvements du téléphone, qui s'arrête écran verrouillé | `src/features/running/service/native-step-provider.ts` |
| Achats App Store | RevenueCat (`@revenuecat/purchases-capacitor`) | `src/features/billing/ui/use-store-purchases.ts`, `server/store.server.ts` |
| Se connecter avec Apple | `@capgo/capacitor-social-login` + better-auth | `src/features/auth/ui/apple-sign-in.ts`, `server/apple-tokens.server.ts` |
| Connexion Google | Safari (`@capacitor/browser`) + retour par `com.software4u.sahafit://auth` | `src/features/auth/lib/app-google-handoff.ts`, `app/api/app/google/*` |
| Annonces vocales (course, HIIT, sac de frappe) | `@capacitor-community/text-to-speech` (AVSpeechSynthesizer, avec les voix « Premium » et « Améliorée » téléchargées ; une version sans ce module garde la synthèse de la page) | `src/shared/lib/speech/native-engine.ts`, `src/shared/lib/speech/speech.ts` |

- Configuration : `capacitor.config.ts` (racine). Projet Xcode : `mobile/ios/App/App.xcodeproj` (identifiant
  `com.software4u.sahafit`, **définitif** une fois l'application publiée). iPhone seulement (pas de version iPad).
  `ios.includePlugins` y donne les modules compilés dans l'application iPhone : tout nouveau module natif doit y être
  ajouté aussi, sinon l'application iPhone ne l'aura pas (Android, lui, prend tous ceux de `package.json`).
- Le site reconnaît l'application à son user agent (`SahaFitApp/ios`) : la page des abonnements montre les offres App
  Store, et le paiement Stripe est refusé (règle 3.1.1 d'Apple).
- Textes des autorisations (appareil photo, photos, position, micro, mouvements et forme) :
  `mobile/ios/App/App/Info.plist` en anglais, traductions dans `InfoPlist.xcstrings` (7 langues). La position n'est
  demandée que « Lorsque l'app est active » (`native-location-provider.ts`).
- **Mouvements et forme** (*Motion & Fitness*, texte `NSMotionUsageDescription`) : iOS la demande quand le membre
  touche **Préparer le GPS** (**Démarrer** pour une course « Tapis / sans GPS »), **avant** la demande de position (une
  seule fenêtre d'iOS à la fois), avec le texte de SahaFit (« SahaFit compte tes pas pendant tes courses, même
  téléphone verrouillé… »). Avant ce geste, l'écran de préparation affiche « Podomètre du téléphone : autorisation
  demandée à l'étape suivante ». Le membre peut la retirer dans Réglages → Confidentialité et sécurité → Mouvements et
  forme → SahaFit. Refusée, l'écran affiche « Podomètre non autorisé » et la course s'enregistre quand même, avec les
  pas estimés par les mouvements du téléphone (écran allumé seulement). Ce n'est pas HealthKit : aucune capacité à
  ajouter à l'identifiant de l'application.
- **Correctif du module de pas** : `@capgo/capacitor-pedometer` 8.0.43 est corrigé par SahaFit
  (`patches/@capgo__capacitor-pedometer@8.0.43.patch`, déclaré dans `pnpm-workspace.yaml`), côté Android seulement :
  le code iPhone du module n'est pas modifié. Mais pnpm installe le module corrigé dans son propre dossier
  (`node_modules/.pnpm/@capgo+capacitor-pedometer@8.0.43_patch_hash=…`), et `pnpm mobile:sync:ios` fait pointer
  `mobile/ios/App/CapApp-SPM/Package.swift` vers lui ; les workflows **ios** et **ios-release** le font avant de
  compiler (leur `pnpm install --frozen-lockfile` applique le correctif). Pourquoi ce correctif, et comment le refaire
  quand le module est mis à jour (sur ton PC : nouvelle version, `pnpm patch`, `pnpm patch-commit`, puis
  `pnpm mobile:sync` et `pnpm mobile:sync:ios`) : « Correctif du module de pas » dans [app-android.md](app-android.md).
- Langue : au premier lancement, l'application s'ouvre dans la langue du téléphone (français, anglais, espagnol,
  portugais, russe, chinois simplifié ou arabe ; sinon le français). Dès que le membre choisit une langue dans le
  sélecteur (FR / ENG en haut à droite), c'est elle qui compte. Le site, lui, reste en français par défaut
  (`proxy.ts`, `src/shared/constants/locale-preference.ts`).
- **Pas de notifications natives sur iPhone** : le module des notifications n'est pas dans la version iOS, voir
  « Notifications (plus tard) » en bas.
- **Pas besoin de Mac** : GitHub compile l'application sur ses Mac. Attention, sur un dépôt privé une minute de Mac compte
  pour dix minutes de ton quota GitHub Actions. Une compilation prend 10 à 20 minutes.

## Compilation de contrôle

À chaque modification de `mobile/ios/**`, `capacitor.config.ts` ou des dépendances, le workflow **ios** compile
l'application sans la signer : il vérifie que tout se construit, mais ce fichier ne s'installe pas sur un iPhone. Pour
tester sur un iPhone, il faut passer par TestFlight (plus bas).

## Réglages à faire une seule fois

Aucune clé ne doit être collée dans une conversation : elles vont uniquement dans Vercel ou dans les secrets GitHub.

### 1. Compte Apple Developer (99 $ par an)

1. Va sur [developer.apple.com/programs/enroll](https://developer.apple.com/programs/enroll) → **Start your enrollment**.
2. Connecte-toi avec un identifiant Apple qui a la **validation en deux étapes** activée (un numéro de téléphone suffit).
3. Type d'entité : **Organization** (organisation), puis **Software4u LLC** :
   - numéro **D-U-N-S** : le même que pour Google ;
   - site web : `https://saha-fit.com` ;
   - une adresse e-mail professionnelle (par exemple `contact@saha-fit.com`).
4. Paie les 99 $. Apple vérifie l'entreprise (souvent par un appel) : compte 1 à 7 jours.

### 2. Identifiant de l'application

[developer.apple.com/account](https://developer.apple.com/account) → **Certificates, IDs & Profiles** → **Identifiers**
→ bouton **+** :

1. **App IDs** → Continue → **App** → Continue.
2. Description : `SahaFit`. Bundle ID : **Explicit**, `com.software4u.sahafit`.
3. Dans la liste **Capabilities**, coche **Sign In with Apple** (laisse « Enable as a primary App ID »). Ne coche pas
   Push Notifications pour l'instant. In-App Purchase est déjà inclus.
4. Continue → **Register**.

### 3. Clé « Sign in with Apple » (recommandée)

Elle permet au site de révoquer l'accès Apple d'un membre qui supprime son compte, comme Apple le demande. Sans elle, la
connexion avec Apple marche quand même.

1. **Certificates, IDs & Profiles** → **Keys** → **+**.
2. Nom : `SahaFit Sign in with Apple`. Coche **Sign in with Apple** → **Configure** → Primary App ID :
   `com.software4u.sahafit` → Save → Continue → **Register**.
3. **Download** : le fichier `AuthKey_XXXXXXXXXX.p8` ne se télécharge **qu'une fois**. Range-le dans ton gestionnaire de
   mots de passe.
4. Note le **Key ID** (10 caractères, affiché sur la page de la clé) et ton **Team ID** (en haut à droite du compte
   développeur, ou Membership details).
5. Vercel → projet SahaFit → Settings → Environment Variables (Production) :
   - `APPLE_TEAM_ID` = le Team ID ;
   - `APPLE_KEY_ID` = le Key ID ;
   - `APPLE_PRIVATE_KEY` = tout le contenu du fichier `.p8` ouvert dans le Bloc-notes, lignes `BEGIN` et `END` comprises.

**E-mails aux adresses masquées** : un membre peut choisir « Masquer mon adresse ». Apple lui donne alors une adresse en
`@privaterelay.appleid.com` qui ne reçoit que les e-mails d'expéditeurs déclarés. **Certificates, IDs & Profiles** →
**Services** → **Sign in with Apple for Email Communication** → **Configure** → ajoute le domaine `saha-fit.com` et
l'adresse d'envoi (`contact@saha-fit.com`). Le domaine doit avoir un enregistrement SPF (c'est déjà le cas si les e-mails
de SahaFit arrivent bien chez Gmail).

### 4. App Store Connect : l'application et les accords

1. [appstoreconnect.apple.com](https://appstoreconnect.apple.com) → **Accords, taxes et banques** (Business) →
   accepte **Paid Apps** (applications payantes), puis remplis le compte bancaire et le formulaire fiscal. Apple ne
   termine le traitement du compte bancaire qu'une fois le formulaire fiscal envoyé, et ne propose que le W-9 à une
   LLC américaine (dossier 22732811). Software4u LLC n'a qu'un associé, qui n'habite pas aux États-Unis : tant que la
   LLC est transparente (*disregarded entity*), le W-9 ne peut pas être signé : ne l'envoie pas tel quel. La seule
   issue connue, imposer la LLC comme une société (formulaire 8832 de l'IRS) puis remplir le W-9 en « Limited Liability
   Company - Corporation », demande un comptable américain : écartée le 19 octobre 2026. En attendant la réponse
   d'Apple, l'application iPhone attend, et SahaFit se vend sur le site (saha-fit.com/iphone explique comment l'ajouter
   à l'écran d'accueil depuis Safari) et dans l'application Android. Tant que l'accord n'est pas **Actif**, aucun achat
   intégré ne se charge dans l'application, même en test : les prix restent à « — ».
   - Suivi de la demande fiscale : le service financier d'Apple (Apple Media Services Finance Support,
     iTSPayments@apple.com) a accusé réception le 17 octobre 2026 de la demande « Form W-8BEN needed, Paid Apps agreement
     blocked » (dossier 22732811, Case-ID 22951376). Relance envoyée le 26 octobre 2026 en réponse à ce mail, même objet,
     avec la ligne `Case-ID: 22951376` en tête, sans EIN ni numéro de compte. Toujours sans réponse le 9 novembre 2026 :
     deuxième relance envoyée ce jour-là, de la même façon, qui redemande le formulaire W-8BEN (seul associé de la LLC,
     qui n'habite pas aux États-Unis). Ne pas ouvrir de nouveau dossier ; ne pas signer le W-9.
   - **Réponse d'Apple du 19 novembre 2026** (iTunes Finance, Case-ID 22732811) : son système impose le W-9 à une
     société inscrite comme américaine. Apple propose de remplir le W-9 dans App Store Connect avec le nom et le
     numéro fiscal de la société pour activer l'accord, puis d'envoyer le W-8BEN par son lien Box (fichier nommé
     `22732811`) et de répondre à ce mail pour qu'il le traite en interne ; la page d'App Store Connect continuerait
     d'afficher le W-9. Le W-9 reste une déclaration signée de « personne américaine » : c'est au propriétaire de
     décider, de préférence après l'avis d'un comptable américain. Rien n'est signé à ce jour.
2. **Apps** → **+** → **Nouvelle app** :
   - Plateformes : **iOS** ;
   - Nom : `SahaFit : muscu, boxe, course` (doit être libre sur l'App Store ; sinon `SahaFit - muscu, boxe, course`) ;
   - Langue principale : **Français (France)** ;
   - Identifiant de lot : `com.software4u.sahafit` ;
   - SKU : `sahafit-ios` ;
   - Accès utilisateur : **Accès complet**.

### 5. Abonnements (App Store Connect → SahaFit → Monétisation → Abonnements)

1. **Groupes d'abonnements** → **+** → nom de référence `SahaFit`. Dans **Localisation**, ajoute le français (nom
   affiché : `SahaFit`), puis les autres langues si tu veux.
2. Dans ce groupe, crée 5 abonnements, avec **les mêmes identifiants que sur Google Play** (le site les reconnaît à
   leur nom) :

   | Nom de référence | Identifiant du produit | Durée | Prix (comme sur le site) |
   |---|---|---|---|
   | Premium mensuel | `sahafit_premium_monthly` | 1 mois | 9,99 € |
   | Premium annuel | `sahafit_premium_yearly` | 1 an | 89,99 € |
   | Coach Starter | `sahafit_coach_starter` | 1 mois | 29,99 € |
   | Coach Pro | `sahafit_coach_pro` | 1 mois | 59,99 € |
   | Coach Elite | `sahafit_coach_elite` | 1 mois | 119,99 € |

   Les prix de l'App Store ne suivent pas ceux de Stripe : recopie ceux de **saha-fit.com/fr/abonnement** (les mêmes que
   dans la Play Console) et, si tu en changes un plus tard, change-le partout.

   Pour chacun :
   - **Prix de l'abonnement** → France, le prix ci-dessus. Apple calcule les autres pays (tu peux les ajuster).
   - **Localisation de l'App Store** → français : nom affiché (par exemple « Premium mensuel ») et description courte
     (55 caractères max) : « Programmes tous niveaux, course GPS, pouls, IA » pour Premium, « Premium et outils
     coach, jusqu'à 5 élèves » pour Coach Starter (30 élèves pour Pro, « élèves illimités » pour Elite).
   - **Offre de lancement** (*Introductory Offer*) → **Gratuite**, **3 jours** (le plus court qu'Apple propose), tous
     les pays, sans date de fin. Même essai partout : 3 jours sur Google Play et sur le site (Administration →
     Paiements). L'application l'affiche toute seule.
   - **Informations pour la vérification** : la capture et la note de chaque abonnement sont dans le § 4.4 de
     [app-store.md](app-store.md).
3. **Niveaux** du groupe (ordre de valeur, le 1 en haut) : Coach Elite, Coach Pro, Coach Starter, puis Premium annuel et
   Premium mensuel au même niveau. Un membre n'a qu'un abonnement du groupe à la fois : passer de l'un à l'autre est un
   changement de formule, comme sur Google Play.

Les 3 packs de crédits IA (achats intégrés **consommables** `sahafit_credits_100`, `_300`, `_1000`) se créent dans
**Monétisation → Achats intégrés** : voir [credits-ia.md](credits-ia.md). Ils partent avec la version 1.0, en même
temps que les 5 abonnements ([app-store.md](app-store.md), § 4.4).

### 6. RevenueCat (achats)

1. [app.revenuecat.com](https://app.revenuecat.com) → projet **SahaFit** → **+ App** → **App Store** → Bundle ID
   `com.software4u.sahafit`.
2. **In-App Purchase Key** (demandée par RevenueCat) : App Store Connect → **Utilisateurs et accès** → **Intégrations**
   → **Achats intégrés** → **+** → nom `RevenueCat` → télécharge le `.p8` (une seule fois), note le Key ID et l'Issuer
   ID → importe-les dans RevenueCat.
3. **App Store Server Notifications** : RevenueCat affiche une adresse dans la configuration de l'app Apple. Copie-la
   dans App Store Connect → SahaFit → **Informations sur l'app** → **Notifications du serveur App Store** (production et
   sandbox, version 2).
4. **Products** : importe les 5 abonnements iOS (les 3 packs de crédits : [credits-ia.md](credits-ia.md), § 4).
   **Offerings** → `default` : dans chaque package (un par formule), ajoute le produit iOS à côté du produit Google Play.
5. **API keys** : la clé publique Apple (`appl_…`) → Vercel `REVENUECAT_IOS_API_KEY`. La clé secrète et le webhook sont
   déjà en place pour Android.

### 7. Clé API App Store Connect (pour GitHub)

C'est elle qui permet à GitHub de signer et d'envoyer l'application sans Mac.

1. App Store Connect → **Utilisateurs et accès** → **Intégrations** → **App Store Connect API** → onglet **Clés
   d'équipe**. La première fois, clique sur **Demander l'accès** et accepte.
2. **+** (Générer une clé API) → nom `GitHub SahaFit` → accès **Admin** → Générer.
3. **Télécharger la clé API** : le fichier `AuthKey_XXXXXXXXXX.p8` ne se télécharge **qu'une fois**.
4. Note l'**ID de la clé** (colonne de la clé) et l'**ID de l'émetteur** (*Issuer ID*, au-dessus du tableau).

### 8. Clé privée du certificat (sur ton PC, une seule fois)

GitHub crée le certificat de distribution Apple au premier envoi, à partir d'une clé privée que tu génères et que tu
gardes. Dans **PowerShell** :

```
ssh-keygen -t rsa -b 2048 -m PEM -f sahafit_ios_cert_key
```

Quand il demande une phrase secrète (*passphrase*), appuie deux fois sur **Entrée** sans rien taper. Deux fichiers sont
créés : `sahafit_ios_cert_key` (la clé privée, à garder dans ton gestionnaire de mots de passe) et
`sahafit_ios_cert_key.pub` (inutile ici). Pour copier la clé privée :

```
Get-Content sahafit_ios_cert_key -Raw | Set-Clipboard
```

### 9. Secrets GitHub

GitHub → dépôt SahaFit → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**, quatre fois :

| Nom | Valeur |
|---|---|
| `APP_STORE_CONNECT_ISSUER_ID` | l'ID de l'émetteur (étape 7) |
| `APP_STORE_CONNECT_KEY_IDENTIFIER` | l'ID de la clé (étape 7) |
| `APP_STORE_CONNECT_PRIVATE_KEY` | tout le contenu du `.p8` de l'étape 7, ouvert dans le Bloc-notes |
| `IOS_CERTIFICATE_PRIVATE_KEY` | le contenu de `sahafit_ios_cert_key` (étape 8) |

### 10. Vercel

- Variables : `REVENUECAT_IOS_API_KEY`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (sans elles, le site marche
  comme avant ; l'application iPhone n'affiche simplement pas d'offres, et la connexion Apple marche sans révocation).
- Pas de migration de base de données.
- Redéploie (Deployments → … → Redeploy) pour que les nouvelles variables soient lues.

## Envoyer une version sur TestFlight

1. GitHub → **Actions** → **ios-release** → **Run workflow** → version (`1.0.0`) → **Run workflow**.
2. Compte 15 à 25 minutes. Le numéro de build augmente tout seul à chaque exécution. Au premier passage, GitHub crée le
   certificat de distribution et le profil App Store dans ton compte développeur.
3. Apple traite le fichier (10 à 30 minutes ; un e-mail arrive s'il manque quelque chose). La version apparaît dans App
   Store Connect → SahaFit → **TestFlight**.
4. **TestFlight** → **Tests internes** → **+** → groupe `Équipe` → ajoute-toi (ton identifiant Apple doit être un
   utilisateur d'App Store Connect) → coche le build.
5. Sur l'iPhone, installe l'application **TestFlight** de l'App Store, ouvre l'invitation reçue par e-mail, puis
   **Installer**.

Il faut un iPhone pour tester : le tien ou celui d'un proche, ajouté comme testeur interne.

### Quand envoyer une nouvelle version

Pour tout ce qui est natif (modules, icône, autorisations, `capacitor.config.ts`), et aussi pour toute nouvelle fonction
importante ou tout changement de fonctionnement qui arrive dans l'application iPhone, même s'il vient du site (règles
2.5.19 et 2.3.1(a) d'Apple : rien de caché ni de non décrit). Envoie-la comme ci-dessus, avec un numéro plus haut
(`1.0.1`), et mets à jour `docs/app-store/review-notes-en.txt` pour décrire la fonction : c'est le texte des notes pour
la vérification ([app-store.md](app-store.md), § 4.5). Le contenu (exercices, programmes, vidéos, annonces) peut changer
sur le site à tout moment, sans nouvelle version.

**Une fonction mise en ligne sur le site arrive tout de suite dans l'application déjà publiée**, avant toute
vérification : l'application ouvre saha-fit.com en direct. Une nouvelle fonction importante reste donc cachée dans
l'application iPhone (user agent `SahaFitApp/ios`) tant que la version qui la décrit n'est pas validée par Apple : seul
le build envoyé à la vérification la montre, puis les builds suivants, installés par les membres une fois la version
validée. Le site sait quel build l'ouvre : à partir du build 1.0.0 (5), ios-release ajoute son numéro de build au
user agent (`SahaFitApp/ios SahaFitBuild/5`, variable `SAHAFIT_IOS_BUILD` de `capacitor.config.ts`) ; les builds (1)
à (4) n'en ont pas. Côté code, la nouvelle fonction ne s'affiche que si `iosBuildAtLeast(userAgent, N)` le permet
(`src/shared/lib/native/store-app.ts`), avec N le numéro du build envoyé à la vérification : toujours sur le site et
dans l'application Android, et dans l'application iPhone à partir du build N seulement. Le numéro N est celui de
l'exécution d'ios-release qui a produit ce build (le résumé de l'exécution et TestFlight l'affichent). Après la
validation, les membres iPhone la voient en mettant l'application à jour.

### Build 1.0.0 (5) ou plus récent, à envoyer avant la vérification

Ces changements natifs n'arrivent pas avec le site : il faut un build compilé après leur arrivée sur `main`.

- Le texte du micro (`NSMicrophoneUsageDescription`, dans `Info.plist` et ses 7 traductions) : sans lui, iOS ferme
  l'application dès qu'un admin filme une vidéo depuis l'administration des médias.
- Le compteur de pas (`@capgo/capacitor-pedometer`) et son texte `NSMotionUsageDescription` : sans eux, le build garde
  l'estimation des pas, qui s'arrête écran verrouillé.
- Le retrait du module des notifications de la version iOS (`ios.includePlugins`, « Notifications (plus tard) » en
  bas) : un build plus ancien contient encore `@capacitor/push-notifications`, et la phrase des notes « No push
  notifications on iOS: the module is not in this build » serait fausse (règle 2.5.19).

**Ne choisis aucun des builds 1.0.0 (1) à 1.0.0 (4)**, déjà dans TestFlight : tous ont été compilés avant le retrait
du module des notifications, et (1) à (3) aussi avant le compteur de pas. Le build à envoyer est un nouveau build
compilé après, donc 1.0.0 (5) ou plus haut. La demande de position « Lorsque l'app est active » seulement vient du site
(`native-location-provider.ts`) : elle marche aussi avec les anciens builds, mais vérifie-la sur celui-ci (étape 3).

1. **Sur ton PC**, une fois ces trois changements sur `main` (dans `capacitor.config.ts` de `main`, la liste
   `ios.includePlugins` existe et n'a pas `@capacitor/push-notifications`) : GitHub → **Actions** → **ios-release** →
   **Run workflow** → branche `main`, version `1.0.0` → **Run workflow**. Le numéro de build est le numéro de
   l'exécution du workflow : `1.0.0 (5)` pour la 5e (les quatre premières ont donné les builds (1) à (4)), plus haut si
   une exécution a échoué entre-temps.
2. **Sur ton PC**, App Store Connect → SahaFit → **TestFlight** : attends que le nouveau build soit traité, puis
   coche-le pour le groupe `Équipe`.
3. **Sur l'iPhone** : supprime l'application, puis installe ce build depuis **TestFlight**. La réinstallation efface
   les réponses déjà données aux autorisations et le choix de langue : iOS repose ses questions, et tu testes le
   premier lancement. Refais toute la liste ci-dessous sur ce build, en particulier « Course » et « Langue ».
4. C'est ce build que tu choisis au § 4.3 de [app-store.md](app-store.md), jamais 1.0.0 (1) à (4).

## À vérifier sur l'iPhone avant d'envoyer à Apple

- **Connexion** : « Se connecter avec Apple » (nouveau compte, puis un compte qui existe déjà avec la même adresse),
  « Se connecter avec Google » (Safari s'ouvre ; à la fin, iOS demande « Ouvrir dans SahaFit ? » : réponds Ouvrir, la
  page Safari se ferme et tu es connecté), e-mail et mot de passe.
- **Achat en sandbox** : App Store Connect → Utilisateurs et accès → **Sandbox** → crée un compte de test. Sur
  l'iPhone : Réglages → App Store → **Compte sandbox**. Teste l'essai, l'achat, le changement de formule,
  « Restaurer mes achats », l'accès Premium immédiat, puis la résiliation.
- **Course** (iPhone) : sur l'iPhone, onglet **Course** → « Course libre » ; l'écran de préparation affiche
  « Podomètre du téléphone : autorisation demandée à l'étape suivante ». Touche **Préparer le GPS** : iOS demande
  d'abord l'accès à « Mouvements et forme » (accepte), **puis** la position : touche « Autoriser lorsque l'app est
  active », c'est suffisant. Puis **Démarrer**, verrouille l'écran 30 minutes sur un parcours connu, déverrouille,
  maintiens **Terminer** 1,2 seconde → « Course enregistrée ». La pastille bleue en haut de l'écran montre que le suivi
  continue. Vérifie que la distance et le tracé sont complets. Sur l'iPhone, dans l'historique, la ligne des pas de la
  course affiche « Mesuré » avec « Podomètre du téléphone », sans « Partiel » ni « Les capteurs couvrent … de la durée
  active ». Pour une course « Tapis / sans GPS », la demande « Mouvements et forme » arrive à **Démarrer** (si tu n'y
  as pas déjà répondu). À la 2e course, iOS ne doit jamais proposer « Changer pour Toujours autoriser ». Enfin, sur
  l'iPhone, touche **Préparer le GPS** puis change de langue (FR en haut à droite) : la page se recharge et la pastille
  bleue doit disparaître.
- **Appareil photo** : Chef IA (photo et galerie), mesure du pouls (si le flash ne s'allume pas, la page le dit et
  propose la mesure au toucher).
- **Écran** : rien caché sous l'encoche ou la Dynamic Island, ni sous la barre du bas ; clavier ouvert dans le Coach IA.
- **Langue** (iPhone) : Réglages → Général → Langue et région → anglais en premier, puis ouvre l'application
  réinstallée : elle s'ouvre en anglais (le sélecteur en haut à droite affiche ENG). Même chose avec une des 7 langues
  de SahaFit. Avec une langue que SahaFit n'a pas (l'allemand seul, par exemple), elle doit s'ouvrir en français ; si
  elle s'ouvre en anglais, signale-le (iOS aurait remplacé l'allemand par l'anglais, la langue de base de
  l'application). Le sélecteur garde le dernier mot : choisis **Français**, ferme l'application et rouvre-la, elle reste en français alors que l'iPhone est en
  anglais.
- **Suppression du compte** (Profil) : le compte disparaît, et avec la clé de l'étape 3 l'accès Apple est révoqué
  (Réglages iPhone → ton nom → Se connecter avec Apple : SahaFit n'y est plus).

## Notifications (plus tard)

L'application iPhone n'en a pas, et le module des notifications (`@capacitor/push-notifications`, celui d'Android)
n'est pas dans la version iOS : la liste `ios.includePlugins` de `capacitor.config.ts` donne les modules compilés dans
l'application iPhone, et il n'y est pas. Rien de dormant dans le build envoyé à Apple (règle 2.5.19), à condition
qu'il soit compilé après ce changement (« Build 1.0.0 (5) ou plus récent » plus haut), et les notes pour la
vérification le disent (« No push notifications on iOS »). Le site, lui, ne propose les notifications natives que si
l'application dit `SahaFitPush/fcm`, ce que la version iPhone ne fait pas.

Pour les ajouter plus tard :

1. Remets `@capacitor/push-notifications` dans `ios.includePlugins` (`capacitor.config.ts`).
2. Remets dans `mobile/ios/App/App/AppDelegate.swift` les deux fonctions qui passent le jeton de l'iPhone au module,
   retirées avec lui : `didRegisterForRemoteNotificationsWithDeviceToken` (elle envoie
   `.capacitorDidRegisterForRemoteNotifications`) et `didFailToRegisterForRemoteNotificationsWithError` (elle envoie
   `.capacitorDidFailToRegisterForRemoteNotifications`). Sans elles, le module ne reçoit jamais le jeton et
   l'inscription échoue sans message. Puis `pnpm mobile:sync:ios`, et commite le
   `mobile/ios/App/CapApp-SPM/Package.swift` qu'il régénère (le module y revient).
3. Clé APNs (Keys → Apple Push Notifications service) déposée dans Firebase, module Firebase Messaging dans
   l'application (il transforme le jeton Apple en jeton FCM, celui que le serveur utilise), fichier
   `GoogleService-Info.plist`, capacité Push Notifications sur l'identifiant, mode d'arrière-plan
   `remote-notification`, puis `SahaFitPush/fcm` dans le user agent iOS.
4. Décris les notifications dans `docs/app-store/review-notes-en.txt` (à la place de « No push notifications on
   iOS ») et envoie une nouvelle version (« Envoyer une version sur TestFlight »).

Sans le module, l'e-mail « Missing Push Notification Entitlement » qu'Apple envoyait après chaque envoi ne devrait plus
arriver. S'il arrive quand même, c'est un avertissement, sans effet sur la validation.

## Avec un Mac (facultatif)

`pnpm mobile:sync:ios`, puis ouvre `mobile/ios/App/App.xcodeproj` dans Xcode 26.
