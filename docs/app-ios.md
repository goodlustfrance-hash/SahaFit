# Application iPhone (Capacitor)

L'application SahaFit de l'App Store est la même coque Capacitor 8 que sur Android : elle ouvre **saha-fit.com**, donc
chaque mise en ligne du site met aussi l'application à jour. Seul ce qu'une page web ne peut pas faire passe par des
modules natifs :

| Fonction | Module | Code |
|---|---|---|
| GPS écran verrouillé (course) | `@capgo/background-geolocation` (mode d'arrière-plan « location ») | `src/features/running/service/native-location-provider.ts` |
| Achats App Store | RevenueCat (`@revenuecat/purchases-capacitor`) | `src/features/billing/ui/use-store-purchases.ts`, `server/store.server.ts` |
| Se connecter avec Apple | `@capgo/capacitor-social-login` + better-auth | `src/features/auth/ui/apple-sign-in.ts`, `server/apple-tokens.server.ts` |
| Connexion Google | Safari (`@capacitor/browser`) + retour par `com.software4u.sahafit://auth` | `src/features/auth/lib/app-google-handoff.ts`, `app/api/app/google/*` |

- Configuration : `capacitor.config.ts` (racine). Projet Xcode : `mobile/ios/App/App.xcodeproj` (identifiant
  `com.software4u.sahafit`, **définitif** une fois l'application publiée). iPhone seulement (pas de version iPad).
- Le site reconnaît l'application à son user agent (`SahaFitApp/ios`) : la page des abonnements montre les offres App
  Store, et le paiement Stripe est refusé (règle 3.1.1 d'Apple).
- Textes des autorisations (appareil photo, photos, position) : `mobile/ios/App/App/Info.plist` en anglais, traductions
  dans `InfoPlist.xcstrings` (7 langues).
- **Pas de notifications natives dans la 1.0** : voir « Notifications (plus tard) » en bas.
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
   accepte **Paid Apps** (applications payantes), puis remplis le compte bancaire et le formulaire fiscal (pour une LLC
   américaine : W-9). Sans cet accord, les abonnements ne s'achètent pas, même en test.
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
     (« Tout SahaFit débloqué, résiliable à tout moment »).
   - **Offre de lancement** (*Introductory Offer*) → **Gratuite**, **3 jours** (le plus court qu'Apple propose), tous
     les pays, sans date de fin. Même essai partout : 3 jours sur Google Play et sur le site (Administration →
     Paiements). L'application l'affiche toute seule.
   - **Informations pour la vérification** : une capture de l'écran Abonnement de l'application (prise sur iPhone en
     TestFlight) et la note « Unlocks all SahaFit features (Premium) » ou « Coach tools for up to N clients ».
3. **Niveaux** du groupe (ordre de valeur, le 1 en haut) : Coach Elite, Coach Pro, Coach Starter, puis Premium annuel et
   Premium mensuel au même niveau. Un membre n'a qu'un abonnement du groupe à la fois : passer de l'un à l'autre est un
   changement de formule, comme sur Google Play.

Les 3 packs de crédits IA (achats intégrés **consommables** `sahafit_credits_100`, `_300`, `_1000`) se créent dans
**Monétisation → Achats intégrés** : voir [credits-ia.md](credits-ia.md).

### 6. RevenueCat (achats)

1. [app.revenuecat.com](https://app.revenuecat.com) → projet **SahaFit** → **+ App** → **App Store** → Bundle ID
   `com.software4u.sahafit`.
2. **In-App Purchase Key** (demandée par RevenueCat) : App Store Connect → **Utilisateurs et accès** → **Intégrations**
   → **Achats intégrés** → **+** → nom `RevenueCat` → télécharge le `.p8` (une seule fois), note le Key ID et l'Issuer
   ID → importe-les dans RevenueCat.
3. **App Store Server Notifications** : RevenueCat affiche une adresse dans la configuration de l'app Apple. Copie-la
   dans App Store Connect → SahaFit → **Informations sur l'app** → **Notifications du serveur App Store** (production et
   sandbox, version 2).
4. **Products** : importe les 5 abonnements iOS. **Offerings** → `default` : dans chaque package (un par formule),
   ajoute le produit iOS à côté du produit Google Play.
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

Il faut un iPhone pour tester : le tien ou celui d'un proche, ajouté comme testeur interne. Une nouvelle version de
l'application n'est nécessaire que pour ce qui est natif (modules, icône, autorisations, `capacitor.config.ts`) : le
reste arrive avec le site.

## À vérifier sur l'iPhone avant d'envoyer à Apple

- **Connexion** : « Se connecter avec Apple » (nouveau compte, puis un compte qui existe déjà avec la même adresse),
  « Se connecter avec Google » (Safari s'ouvre ; à la fin, iOS demande « Ouvrir dans SahaFit ? » : réponds Ouvrir, la
  page Safari se ferme et tu es connecté), e-mail et mot de passe.
- **Achat en sandbox** : App Store Connect → Utilisateurs et accès → **Sandbox** → crée un compte de test. Sur
  l'iPhone : Réglages → App Store → **Compte sandbox**. Teste l'essai, l'achat, le changement de formule,
  « Restaurer mes achats », l'accès Premium immédiat, puis la résiliation.
- **Course** : 30 minutes écran verrouillé sur un parcours connu. iOS demande d'abord la position « Lorsque l'app est
  active » : c'est suffisant, la pastille bleue en haut de l'écran montre que le suivi continue. Vérifie que la
  distance et le tracé sont complets.
- **Appareil photo** : Chef IA (photo et galerie), mesure du pouls (si le flash ne s'allume pas, la page le dit et
  propose la mesure au toucher).
- **Écran** : rien caché sous l'encoche ou la Dynamic Island, ni sous la barre du bas ; clavier ouvert dans le Coach IA.
- **Langue** : iPhone en anglais → le site s'ouvre en anglais.
- **Suppression du compte** (Profil) : le compte disparaît, et avec la clé de l'étape 3 l'accès Apple est révoqué
  (Réglages iPhone → ton nom → Se connecter avec Apple : SahaFit n'y est plus).

## Notifications (plus tard)

L'application 1.0 n'en a pas : le site les propose seulement si l'application dit `SahaFitPush/fcm`, ce que la version
iPhone ne fait pas encore. Pour les ajouter : clé APNs (Keys → Apple Push Notifications service) déposée dans Firebase,
module Firebase Messaging dans l'application (il transforme le jeton Apple en jeton FCM, celui que le serveur utilise),
fichier `GoogleService-Info.plist`, capacité Push Notifications sur l'identifiant, mode d'arrière-plan
`remote-notification`, puis `SahaFitPush/fcm` dans le user agent iOS. Apple peut envoyer un e-mail « Missing Push
Notification Entitlement » après chaque envoi : c'est un avertissement, sans effet sur la validation.

## Avec un Mac (facultatif)

`pnpm mobile:sync:ios`, puis ouvre `mobile/ios/App/App.xcodeproj` dans Xcode 26.
