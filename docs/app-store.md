# Publier SahaFit sur l'App Store : la fiche et les déclarations

Ce guide donne, rubrique par rubrique d'App Store Connect, ce qu'il faut saisir pour SahaFit
(`com.software4u.sahafit`). Les réglages techniques (compte développeur, clés, abonnements, envoi par GitHub) sont dans
[app-ios.md](app-ios.md) : fais-les d'abord. Les réponses s'appuient sur ce que fait le code au 4 octobre 2026, comme
celles de [play-store.md](play-store.md). Si une fonction change (nouvelle donnée collectée, statistiques de visite,
publicité…), mets à jour la section « Confidentialité de l'app » **et** la politique de confidentialité
(`content/privacy-policy/*.mdx`).

Les libellés d'App Store Connect changent parfois un peu : ce guide suit l'interface en français.

Fichiers prêts :

- `docs/app-store/screenshots/fr-ecran-moyen/` (taille **obligatoire**, 1206 × 2622) et `docs/app-store/screenshots/fr/`
  (grand écran, 1290 × 2796) : les 8 captures iPhone avec leur légende en français, prises le 17 octobre 2026 sur
  l'iPhone avec le build 1.0.0 (5) (§ 4.1).
- `docs/app-store/listing/<langue>.md` : nom, sous-titre, texte promotionnel, mots-clés et description, en 7 langues.
- L'icône est dans l'application (`mobile/ios/App/App/Assets.xcassets/AppIcon.appiconset`) : App Store Connect la lit
  dans la version envoyée, rien à déposer.

## 1. Informations sur l'app (App Store → Informations générales → Informations sur l'app)

| Champ | Contenu |
|---|---|
| Nom | voir `listing/fr.md` (30 caractères max) |
| Sous-titre | voir `listing/fr.md` (30 caractères max) |
| Catégorie principale | **Forme et santé** (*Health & Fitness*) |
| Catégorie secondaire | facultative : **Sports** ou rien |
| Droits sur le contenu | « Oui, l'app contient, affiche ou utilise du contenu de tiers » : les vidéos d'exercices sont des vidéos YouTube lues dans le lecteur officiel de YouTube, comme YouTube le permet. Coche que tu as les droits nécessaires. |
| Contrat de licence | laisse le contrat standard d'Apple : la description donne en plus le lien vers les conditions d'utilisation de SahaFit |

**Classification par âge** (Modifier) : le questionnaire « Catégories d'âge » a 7 étapes. Réponses de SahaFit
(données le 8 octobre 2026, à revoir si une fonction change) :

| Étape | Question | Réponse |
|---|---|---|
| 1 | Contrôle parental, Validation de l'âge | Non, Non (à l'inscription, le membre confirme avoir 18 ans ou plus, mais l'âge n'est pas vérifié) |
| 1 | Accès au Web sans restrictions | Non (seul saha-fit.com s'ouvre dans l'app, les autres liens partent dans Safari) |
| 1 | Contenu généré par les utilisateurs | **Oui** (programmes, photos et vidéos des coachs vus par leurs élèves ; « Signaler ce programme » et « Bloquer ce coach » existent) |
| 1 | Réseaux sociaux, Réseaux sociaux désactivés avant 13 ans, Messagerie et chat, Publicité | Non à tout (pas de fil, pas de messages entre membres, pas de publicité) |
| 2 | Thèmes matures (grossièretés, peur, alcool, tabac, drogues) | Aucun partout |
| 3 | Informations médicales ou de traitement | **Peu fréquent** (bilan du pouls, IMC, Coach IA face à une douleur ; jamais de diagnostic) |
| 3 | Sujets de santé ou de bien-être | **Oui** |
| 4 | Sexualité ou nudité | Aucun partout |
| 5 | Violence animée ou fantastique | Aucun |
| 5 | Violence réaliste | **Peu fréquent** (gestes de boxe, boxe thaï, MMA et grappling, seul, au sac ou sur un partenaire d'entraînement) |
| 5 | Violence explicite ou sadique, Armes | Aucun, Aucun |
| 6 | Simulation de jeux de hasard, Concours | Aucun, Aucun (le classement a été retiré ; le défi du jour n'a ni classement ni récompense) |
| 6 | Jeux de hasard, Coffres à butin | Non, Non |
| 7 | Classification calculée : 13+ → **Remplacer par une classification d'âge plus élevée** : **18+** | Les conditions d'utilisation réservent SahaFit aux 18 ans et plus, et Apple demande alors une classification qui le respecte. URL d'adéquation à l'âge : vide. |

**Langues** : ajoute les localisations anglais (États-Unis), espagnol (Espagne), portugais (Portugal), russe, chinois
simplifié et arabe, puis colle le contenu de `listing/<langue>.md` dans chacune. Le français est la langue principale.

## 2. Prix et disponibilité

- Prix : **Gratuit** (0 €), avec des achats intégrés : 5 abonnements et 3 packs de crédits IA (§ 4.4).
- Disponibilité : tous les pays ou régions **sauf la Chine continentale** : Apple y demande un numéro d'enregistrement
  ICP (*ICP Filing Number*), délivré par les autorités chinoises, que SahaFit n'a pas. Hong Kong, Macao et Taïwan
  restent possibles. En Russie, l'application se télécharge mais les achats App Store y sont suspendus.
- **Disponibilité sur Mac et Apple Vision Pro** : décoche « Rendre cette app disponible » sur les Mac avec puce Apple et
  sur Vision Pro. L'application est faite pour l'iPhone.

## 3. Confidentialité de l'app

**Politique de confidentialité** : `https://saha-fit.com/fr/legal/privacy`.

**Collecte de données** : « Oui, nous collectons des données ». Selon Apple, « collecter » veut dire envoyer hors du
téléphone et garder plus longtemps que le temps de répondre. Donc :

- les **photos du Chef IA** ne comptent pas (analysées puis supprimées) ;
- la **mesure du pouls** ne compte pas (faite sur le téléphone) ;
- le **logo des coachs** compte (enregistré).

Pour **chaque** type ci-dessous, réponds :

- Lié à l'identité de l'utilisateur : **Oui** (tout est rattaché au compte).
- Utilisé pour le suivi (*tracking*) : **Non** (pas de publicité, pas de partage avec des courtiers de données).

| Catégorie → type | Finalités à cocher |
|---|---|
| Coordonnées → **Nom** | Fonctionnalité de l'app |
| Coordonnées → **Adresse e-mail** | Fonctionnalité de l'app |
| Santé et forme → **Santé** (taille, poids, douleurs ou blessures confiées au Coach IA) | Fonctionnalité de l'app, Personnalisation du produit |
| Santé et forme → **Forme** (séances, courses, pas, programmes) | Fonctionnalité de l'app, Personnalisation du produit |
| Localisation → **Localisation précise** (pendant une course) | Fonctionnalité de l'app |
| Contenu utilisateur → **Photos ou vidéos** (logo des coachs) | Fonctionnalité de l'app |
| Contenu utilisateur → **Autre contenu de l'utilisateur** (messages au Coach IA, titres de programmes, notes de course, commentaires) | Fonctionnalité de l'app, Personnalisation du produit |
| Identifiants → **Identifiant de l'utilisateur** | Fonctionnalité de l'app |
| Identifiants → **Identifiant de l'appareil** (identifiant d'achat RevenueCat) | Fonctionnalité de l'app |
| Achats → **Historique des achats** | Fonctionnalité de l'app |
| Données d'utilisation → **Interaction avec le produit** (compteurs d'utilisation du Coach IA et du Chef IA) | Fonctionnalité de l'app |
| Autres données → **Autres types de données** (sexe, année de naissance) | Fonctionnalité de l'app, Personnalisation du produit |

**Ne pas cocher** : numéro de téléphone, adresse postale, localisation approximative, données financières (Apple encaisse,
pas SahaFit), contacts, historique de navigation ou de recherche, données de diagnostic et de plantage, audio, e-mails ou
SMS, informations sensibles, publicité.

**Compteur de pas (Mouvements et forme)** : rien de nouveau à déclarer. Les pas d'une course partent sur le compte avec
la course, mais c'était déjà le cas quand ils étaient estimés par les mouvements du téléphone : **Santé et forme →
Forme** (ligne « séances, courses, pas, programmes » ci-dessus) les couvre, et `NSPrivacyCollectedDataTypeFitness` est
déjà dans `PrivacyInfo.xcprivacy`. Le module passe par Core Motion, pas par HealthKit : rien à déclarer pour HealthKit.
Pour vérifier que la déclaration est bien en ligne, sur ton PC : App Store Connect → SahaFit → **Confidentialité de
l'app** : la rubrique « Santé et forme » doit montrer **Forme**. Si elle manque : **Modifier** (à côté des types de
données) → coche **Forme** → **Suivant** → finalités « Fonctionnalité de l'app » et « Personnalisation du produit »,
liée à l'identité : **Oui**, suivi : **Non** → **Enregistrer**, puis **Publier** en haut à droite.

Les mêmes types sont déclarés dans l'application (`mobile/ios/App/App/PrivacyInfo.xcprivacy`). À revoir si un jour
`NEXT_PUBLIC_OPENPANEL_CLIENT_ID` ou `NEXT_PUBLIC_GA4_MEASUREMENT_ID` sont remplis dans Vercel : les statistiques de
visite s'ajouteraient (Données d'utilisation, finalité Analyses).

**Compteurs anonymes et parcours des membres (21 octobre 2026)** : rien à changer dans les déclarations. Les compteurs
anonymes (table `usage_counters`) ne viennent que du site dans un navigateur : l'application n'en envoie aucun (les
pages n'envoient rien quand `Capacitor.isNativePlatform()`, et le serveur ignore l'agent utilisateur `SahaFitApp/`). Les
inscriptions sont comptées par le serveur à la création du compte, sans identifiant. La page admin « Parcours des
membres » fait des totaux à partir de données déjà déclarées ci-dessus (compte, forme, achats, interaction avec le
produit), sans suivi ni partage. Détails : [parcours-membres.md](parcours-membres.md).

## 4. La version 1.0 (App Store → Version iOS 1.0)

### 4.1 Captures d'écran

Onglet **Aperçus d'app et captures d'écran** → **iPhone avec Dynamic Island (écran moyen)** : c'est la seule taille
obligatoire (1179 × 2556 ou 1206 × 2622). Dépose les 8 fichiers de `docs/app-store/screenshots/fr-ecran-moyen/` dans
cet ordre : Apple les adapte tout seul aux autres iPhone. Les fichiers de `fr/` (1290 × 2796) sont refusés dans cet
onglet ; ils vont, si tu veux, dans **iPhone avec Dynamic Island (grand écran)**, par « Afficher toutes les tailles
dans le gestionnaire des visuels ». L'image d'en-tête (5244 × 2950) de
l'autre onglet est facultative : c'est un visuel créatif (règle 2.3.14), et la 1.0 n'en a pas. Pas d'iPad, d'iPhone Duo
ni d'Apple Watch : l'application est faite pour l'iPhone seulement.

| Fichier | Légende |
|---|---|
| `01-accueil.png` | Muscu · HIIT · Course · Combat : Tout ton sport, dans une seule appli |
| `02-seance-sur-mesure.png` | Séance sur mesure : Ta séance prête en 3 étapes |
| `03-hiit-tabata.png` | HIIT & Tabata : Un minuteur qui te guide à la voix |
| `04-combat.png` | Sports de combat : Techniques en vidéo, rounds à la voix |
| `05-course.png` | Course au GPS (Premium) : Ta course suivie, écran verrouillé |
| `06-coach-ia.png` | Coach IA : Pose ta question, ton coach répond |
| `07-chef-ia.png` | Chef IA : Ton plat en photo, calories et macros |
| `08-espace-coach.png` | Espace coach : Crée tes programmes, suis tes élèves |

**Les 8 captures du dossier sont celles de l'iPhone** (17 octobre 2026, build 1.0.0 (5), application en français) : la
barre du bas a l'onglet Pilates, le Coach IA affiche le quota du mois, et aucune n'a de miniature YouTube (règle 2.3 :
les captures montrent l'application actuelle). Dans le cadre, la barre d'état de l'iPhone est remplacée par la même
partout (9:41). À refaire quand un de ces écrans change : sur l'iPhone, avec l'application installée par
TestFlight, connectée au compte de test (§ 4.5) et en français, prends les écrans ci-dessous (bouton latéral +
volume haut), puis envoie-les : ils reprennent la même mise en page, avec les légendes ci-dessus.

| Fichier | Écran à capturer sur l'iPhone |
|---|---|
| `01-accueil.png` | Onglet **Accueil**, le haut de la page ; la barre du bas montre les 6 onglets, Pilates compris |
| `02-seance-sur-mesure.png` | Accueil → **Créer ma séance** : l'étape 1, la grille du matériel (ses icônes sont celles de SahaFit) |
| `03-hiit-tabata.png` | **Outils** → **Cardio HIIT / Tabata** → **Démarrer** : le minuteur en marche. Pas la page d'avant, dont « Les mouvements en images » montre des miniatures YouTube |
| `04-combat.png` | **Combat** → **Rounds guidés au sac ou en shadow** → **Commencer** : un round en cours. Pas la liste des techniques, faite de miniatures YouTube |
| `05-course.png` | **Course** → **Course libre** → **Préparer le GPS** : l'écran de préparation, ou une course en cours (distance, allure). Aucune carte qui montre où tu habites |
| `06-coach-ia.png` | **Coach IA** : une question et sa réponse. À prendre avec le quota du mois : l'en-tête affiche « … messages restants », sans « aujourd'hui » |
| `07-chef-ia.png` | **Outils** → **Chef IA** : le résultat d'une photo de ton propre plat (calories et macros) |
| `08-espace-coach.png` | **Programmes** → un programme créé par le compte → onglet **Présentation** : « Envoyer ce programme à un client » et la carte du coach avec son logo (le logo s'ajoute dans **Profil** → **Espace coach**, pour un compte de type Coach) |

Aucune image YouTube sur aucune capture, pas seulement en 03 et 04 : un exercice sans photo montre l'image de sa vidéo
YouTube (à l'étape **Exercices** du créateur de séance), et un mouvement qui n'a qu'une vidéo montre une image de cette
vidéo (en 03, dans le minuteur). En 03, attends un mouvement qui montre sa propre photo (ou la tuile SahaFit), et refais
la capture dès qu'une image de vidéo apparaît, sur n'importe lequel des 8 écrans.

Aucune capture ne montre de prix ni d'offre (règle 2.3.7) : l'écran « Choisis ta formule » ne sert qu'aux captures de
vérification du § 4.4. Aucune ne nomme Android non plus (règle 2.3.10) : l'accueil n'a plus la ligne « Navigateur ou
appli Android ».

### 4.2 Textes

| Champ | Contenu |
|---|---|
| Texte promotionnel | voir `listing/fr.md` (170 caractères max ; modifiable à tout moment, sans nouvelle version) |
| Description | voir `listing/fr.md` (finit par les liens vers les conditions d'utilisation et la confidentialité, demandés pour les abonnements) |
| Mots-clés | voir `listing/fr.md` (100 caractères max) |
| URL d'assistance | `https://saha-fit.com/fr/about` (la page a une rubrique Contact) |
| URL marketing | `https://saha-fit.com/fr/decouvrir` |
| Version | `1.0.0` (la même que dans GitHub → ios-release) |
| Copyright | `2026 Software4u LLC` |

### 4.3 Build

Section **Build** → **+** → choisis le build `1.0.0 (5)` (ou un plus récent) envoyé par GitHub (ios-release) et testé
en TestFlight : voir « Build 1.0.0 (5) ou plus récent » dans [app-ios.md](app-ios.md). **Ne choisis aucun des builds
`1.0.0 (1)` à `1.0.0 (4)`** : compilés avant le retrait du module des notifications de la version iOS
(`ios.includePlugins`), ils le contiennent encore, et la phrase des notes « No push notifications on iOS: the module is
not in this build » comme la ligne 2.5.19 du § 5 seraient fausses. La question sur le chiffrement ne s'affiche pas :
l'application déclare déjà qu'elle n'utilise que le chiffrement standard (`ITSAppUsesNonExemptEncryption`).

### 4.4 Achats intégrés et abonnements

Les premiers achats intégrés d'une application sont vérifiés avec sa première version. La 1.0 part donc avec les
**8 produits** : les 5 abonnements et les 3 packs de crédits IA. Un produit oublié reste « Prêt à être soumis », et
Apple refuse une version qui montre un achat qu'il ne peut pas tester (règle 2.1).

**1. Les 3 captures, sur l'iPhone** (l'application installée par TestFlight, connectée au compte de test du § 4.5).
Passe l'application en anglais, comme les notes : en haut à droite, touche **FR** → **English**. Nomme les images comme
dans la 1re colonne.

| Capture | Où, dans l'application |
|---|---|
| `abonnement-sportif` | avatar (en haut à droite) → **My subscription** → écran « Choose your plan », onglet **Athlete** |
| `abonnement-coach` | le même écran, onglet **Coach** |
| `credits-ia` | avatar → **Profile** → carte **My AI credits**, descendue jusqu'aux 3 packs de **Buy credits** |

Les prix doivent s'afficher. Un trait « — » à la place de chaque prix, et sous les packs « The App Store credit
packs could not be loaded », veut dire que l'App Store ne donne aucun produit à l'application (c'était le cas le
17 octobre 2026 sur le build 1.0.0 (5)). Vérifie, sur ton PC, dans cet ordre :

1. **Accords, taxes et banques** : l'accord **Paid Apps** est **Actif**, avec le compte bancaire et le formulaire
   fiscal complets. Tant qu'il est « En attente d'infos de l'utilisateur », aucun achat intégré ne se charge, même
   en test.
2. **Monétisation** : chaque produit a son prix et sa localisation, et n'est pas en « Métadonnées manquantes ». La
   capture de vérification en fait partie : tant que les prix ne s'affichent pas, dépose une capture provisoire de
   l'écran du produit, puis remplace-la par la vraie (celles de ce tableau) avant l'envoi.
3. **RevenueCat** : les 8 produits iOS sont importés, et les 5 abonnements sont dans l'offering `default`
   ([app-ios.md](app-ios.md), § 6 ; [credits-ia.md](credits-ia.md), § 3 et 4). **Vercel** : `REVENUECAT_IOS_API_KEY`
   contient la clé publique Apple (`appl_…`).

Puis, sur l'iPhone, ferme complètement SahaFit et rouvre-la. Capture : bouton latéral + volume haut ; envoie-toi les
images par e-mail ou par iCloud Photos pour les avoir sur le PC.

**2. Chaque produit, sur ton PC** : App Store Connect → SahaFit → **Monétisation** → **Abonnements** (groupe
`SahaFit`) pour les 5 abonnements, **Achats intégrés** pour les 3 packs. Ouvre le produit → section **Informations pour
la vérification** → **Capture d'écran** : celle du tableau ; **Notes de vérification** : colle la note → **Enregistrer**.
Le produit passe à « Prêt à être soumis ».

| Produit | Identifiant | Type | Capture | Note de vérification (à coller telle quelle) |
|---|---|---|---|---|
| Premium mensuel | `sahafit_premium_monthly` | abonnement auto-renouvelable, 1 mois | `abonnement-sportif` | Premium, 1 month, auto-renewable, 3-day free trial. Includes programs above beginner level (fitness, Pilates, combat), GPS running, guided bag and shadow rounds at every level, camera pulse measurement, 30 AI Chef uses and 100 AI Coach messages a month (during the free trial: 10 AI Chef uses and 30 AI Coach messages). Follow-along videos are free for every member, not part of Premium. In the app: avatar (top right) > My subscription > Athlete > Monthly. |
| Premium annuel | `sahafit_premium_yearly` | abonnement auto-renouvelable, 1 an | `abonnement-sportif` | Premium, 1 year, auto-renewable, 3-day free trial. Same content as Premium monthly: programs above beginner level (fitness, Pilates, combat), GPS running, guided bag and shadow rounds at every level, camera pulse measurement, 30 AI Chef uses and 100 AI Coach messages a month (during the free trial: 10 AI Chef uses and 30 AI Coach messages). In the app: avatar (top right) > My subscription > Athlete > Yearly. |
| Coach Starter | `sahafit_coach_starter` | abonnement auto-renouvelable, 1 mois | `abonnement-coach` | Coach Starter, 1 month, auto-renewable, 3-day free trial. Premium included, plus the coach tools for up to 5 students: programs sent to students, the coach's logo on programs and e-mails, AI Coach alerts about students. In the app: avatar (top right) > My subscription > Coach. |
| Coach Pro | `sahafit_coach_pro` | abonnement auto-renouvelable, 1 mois | `abonnement-coach` | Coach Pro, 1 month, auto-renewable, 3-day free trial. Premium included, plus the coach tools for up to 30 students: programs sent to students, the coach's logo on programs and e-mails, AI Coach alerts about students. In the app: avatar (top right) > My subscription > Coach. |
| Coach Elite | `sahafit_coach_elite` | abonnement auto-renouvelable, 1 mois | `abonnement-coach` | Coach Elite, 1 month, auto-renewable, 3-day free trial. Premium included, plus the coach tools for unlimited students: programs sent to students, the coach's logo on programs and e-mails, AI Coach alerts about students. In the app: avatar (top right) > My subscription > Coach. |
| 100 crédits IA | `sahafit_credits_100` | consommable | `credits-ia` | Consumable, one-time purchase of 100 AI credits (no subscription, credits never expire). 1 credit per AI Coach message, 5 per AI Chef photo analysis or menu, used only once the free or monthly allowance is used. In the app: avatar (top right) > Profile > My AI credits > Buy credits > 100 credits. |
| 300 crédits IA | `sahafit_credits_300` | consommable | `credits-ia` | Consumable, one-time purchase of 300 AI credits (no subscription, credits never expire). 1 credit per AI Coach message, 5 per AI Chef photo analysis or menu, used only once the free or monthly allowance is used. In the app: avatar (top right) > Profile > My AI credits > Buy credits > 300 credits. |
| 1000 crédits IA | `sahafit_credits_1000` | consommable | `credits-ia` | Consumable, one-time purchase of 1,000 AI credits (no subscription, credits never expire). 1 credit per AI Coach message, 5 per AI Chef photo analysis or menu, used only once the free or monthly allowance is used. In the app: avatar (top right) > Profile > My AI credits > Buy credits > 1,000 credits. |

**3. La version, sur ton PC** : App Store → **Version iOS 1.0** → section **Achats intégrés et abonnements** → **+** (ou
« Sélectionner des achats intégrés ou des abonnements ») → coche les **8** produits → valide. Ils apparaissent dans la
section ; un produit qui manque n'est pas encore « Prêt à être soumis » (étape 2).

### 4.5 Informations pour la vérification de l'app

Apple demande un compte qui ouvre tout. Prépare-le **sur ton PC**, sur saha-fit.com, avant l'envoi :

1. **Le compte de test** : le même que pour Google, préparé comme au § 3.2 de [play-store.md](play-store.md) (adresse
   vérifiée, Premium à vie, formule Coach Elite, **Type de compte** : Coach). Laisse son **Rôle** sur membre : un
   administrateur n'a pas la carte « Mes crédits IA » et ne peut pas supprimer son compte.
2. **Un 2e compte coach qui lui envoie un programme.** « Signaler ce programme » et « Bloquer <coach> » n'apparaissent
   que sur le programme d'un autre compte, et les programmes des coachs ne sont jamais dans le catalogue : sans ce 2e
   compte, Apple ne les trouve nulle part (règle 1.2).
   - Crée le compte (par exemple `coach-demo@saha-fit.com`). Avec ton compte admin : Admin → Utilisateurs → ce compte →
     vérifie l'adresse e-mail, « Formule Coach offerte » → **Coach Starter**, **Type de compte** → **Coach**.
   - Connecté avec ce compte : **Programmes** → **Générer mon programme** → génère un programme → ouvre-le → onglet
     **Présentation** → « Envoyer ce programme à un client » → « E-mail du client » : l'adresse du compte de test →
     **Envoyer**.
   - Connecté au compte de test (sur le PC ou sur l'iPhone) : **Programmes** → carte « Invitations de coach » →
     **Accepter**. Le programme passe dans « Programmes de mon coach ».

Puis, sur ton PC, dans App Store Connect (version 1.0 → **Informations pour la vérification de l'app**) :

- **Connexion requise** : coché. Nom d'utilisateur : l'adresse du compte. Mot de passe : tape-le toi-même dans App Store
  Connect (ne le colle jamais dans une conversation).
- Coordonnées : ton nom, ton téléphone, `contact@saha-fit.com`.
- **Remarques** (en anglais) : le champ est limité à **4 000 caractères**. Le texte à coller, tel quel, est
  [app-store/review-notes-en.txt](app-store/review-notes-en.txt) : il tient dans cette limite. Si tu le modifies,
  garde-le sous 3 900 caractères, pour rester sous 4 000 même si App Store Connect compte chaque retour à la ligne
  pour 2. Les notes parlent du 2e compte coach : fais l'étape 2 ci-dessus avant l'envoi, ou retire la dernière phrase
  de « COACH PROGRAMS ».

- Pièce jointe : facultative. Si Apple demande comment la position est utilisée en arrière-plan, envoie une vidéo de
  l'iPhone, comme pour Google. Filme-le avec un autre appareil (l'enregistrement de l'écran d'iOS s'arrête au
  verrouillage), l'application en anglais : **Run** → **Get GPS ready** → **Start** → verrouille l'écran et marche
  2 minutes → déverrouille (la pastille bleue est en haut de l'écran, la distance a augmenté) → maintiens **Finish**
  1,2 seconde. En français : Course → Préparer le GPS → Démarrer → … → maintenir Terminer.

### 4.6 Publication

**Publication de la version** : « Publier manuellement cette version » pour choisir le jour, ou « Publier
automatiquement » dès la validation. Puis **Ajouter pour vérification** → **Soumettre à la vérification de l'app**.
Apple répond en général sous 24 à 48 heures.

## 5. Ce qu'Apple vérifie souvent, et où SahaFit en est

| Règle | État |
|---|---|
| 4.2 Fonctionnalité minimale (une application ne doit pas être qu'un site web) | GPS écran verrouillé, compteur de pas de l'iPhone (Mouvements et forme), achats App Store, connexion avec Apple, appareil photo : ce sont des fonctions natives. Si Apple refuse quand même, réponds en les listant. |
| 2.5.4 Position en arrière-plan | Le mode d'arrière-plan « location » ne sert qu'à une course lancée par le membre : de **Préparer le GPS** jusqu'à **Terminer** ou **Annuler**, avec la pastille bleue en haut de l'écran. Sans départ, le GPS s'éteint tout seul. iOS ne demande que « Lorsque l'app est active », jamais « Toujours ». |
| 4.8 Connexion avec Apple quand Google est proposé | Fait (au-dessus du bouton Google, sur iPhone seulement). |
| 2.1 Achats intégrés envoyés avec la version | Les 8 produits (5 abonnements, 3 packs de crédits IA) sont cochés dans la version, chacun avec sa capture et sa note (§ 4.4). |
| 3.1.1 Achats intégrés | Dans l'application, seuls les achats App Store sont proposés (abonnements et packs de crédits IA) ; le paiement Stripe, le portail Stripe et l'achat de crédits par Stripe sont refusés côté serveur. |
| 3.1.2 Abonnements : renouvellement, liens | L'écran Abonnement affiche le renouvellement automatique (résiliation au moins 24 h avant), le lien vers les conditions de vente, les conditions d'utilisation et la confidentialité ; la description aussi. |
| 5.1.1 Pas d'inscription pour ce qui n'en a pas besoin | Sans compte : le minuteur HIIT/Tabata, les pages Pilates et Combat avec leurs techniques, les rounds au sac ou en shadow de niveau débutant, la séance sur mesure (3 premiers exercices) et les 4 calculateurs (IMC, calories, zones cardiaques, 1RM). Ce qui garde des données personnelles ou suit le compte (historique, courses, programmes, invitations de coach, Coach IA, Chef IA, achats) demande un compte, créé en un geste avec « Se connecter avec Apple ». |
| 5.1.1(v) Suppression du compte dans l'application | Profil → Supprimer mon compte ; avec la clé Sign in with Apple, les jetons Apple sont révoqués. |
| 5.1.2(i) Données envoyées à une IA tierce | Le Coach IA et le Chef IA demandent chacun l'accord du membre avant le premier envoi à notre fournisseur d'IA, un service tiers. Une carte dit ce qui est envoyé, avec un lien vers la politique de confidentialité et deux boutons : « J'ai compris, on commence » ou « Pas maintenant » pour le Coach IA, « J'accepte, on cuisine » ou « Pas maintenant » pour le Chef IA. « Pas maintenant » n'envoie rien, et le serveur n'envoie rien sans cet accord. |
| 5.2.2 / 5.2.3 Contenu de tiers (vidéos YouTube) | Les vidéos YouTube (démonstrations d'exercices et séances vidéo à suivre) sont lues dans le lecteur officiel intégré de YouTube. Elles sont gratuites pour tous les membres et ne font pas partie de Premium : SahaFit ne fait rien payer pour les voir. |
| 1.2 Contenu des utilisateurs (programmes des coachs) | Un programme de coach n'est vu que par les membres qu'il invite (invitation acceptée ou lien du coach), jamais dans le catalogue. Un filtre de mots refuse les insultes, en 7 langues, dans les textes des coachs (titres et descriptions des programmes, des semaines et des séances, notes des exercices, nom et consignes des exercices perso, nom du coach à l'inscription par e-mail, à chaque changement et à l'envoi d'un programme), et dans le nom d'un compte créé avec Google (remplacé par son adresse e-mail s'il ne passe pas). La couverture d'un programme et les photos de ses coachs doivent être hébergées par SahaFit (aucune nouvelle adresse d'image extérieure) ; les vidéos et les photos qu'un coach ajoute à ses exercices peuvent, elles, être des liens extérieurs (YouTube, lecteurs vidéo connus, fichiers image ou vidéo), couverts par « Signaler ce programme », « Bloquer <coach> » et l'examen sous 24 h. Sur le programme : « Signaler ce programme » (e-mail à `contact@saha-fit.com`, l'admin peut bannir le coach) et « Bloquer <coach> » ; Profil → Coachs bloqués → Débloquer. Contact : `contact@saha-fit.com`, aussi sur la page À propos. Le 2e compte coach du § 4.5 permet à Apple de le voir. |
| 1.2 Conditions d'utilisation et modération | Avant toute création de compte (inscription par e-mail, connexion avec Apple ou avec Google), le membre confirme avoir 18 ans ou plus et accepte les conditions d'utilisation : la phrase est sous chaque façon de créer un compte. Les conditions annoncent une tolérance zéro pour les contenus choquants et les utilisateurs abusifs : chaque signalement est examiné sous 24 h, le contenu en cause retiré et le compte de son auteur suspendu ou fermé. Les programmes d'un coach banni disparaissent pour tous les membres (catalogue, « Programmes de mon coach », invitations), et reviennent si le bannissement est levé. Signaler et bloquer : ligne du dessus ; le Coach IA et le Chef IA ont « Signaler » sous chaque réponse. |
| 1.4.1 Mesures de santé | La mesure du pouls est présentée comme une estimation pour le sport, « pas un appareil médical ». |
| 2.3 Fiche exacte | La description dit ce que comprend Premium, marque « (Premium) » la course et la mesure du pouls (la légende de la capture 05 aussi), présente les packs de crédits IA comme des achats intégrés facultatifs et les formules Coach comme des abonnements mensuels renouvelés automatiquement. |
| 2.3.10 Pas d'autre plateforme dans la fiche | Description et captures sans Android ni Google Play. |
| 2.3.14 Visuels créatifs (*creative assets*) | Aucun visuel créatif n'est utilisé : l'image d'en-tête facultative du § 4.1 n'est pas déposée. S'il en faut un plus tard : lié au contenu de SahaFit, pour tout public, sans référence trompeuse à une autre application, sans promesse invérifiable ni prix. Les captures n'affichent aucun prix non plus (§ 4.1). |
| 2.5.19 Pas de fonction cachée, dormante ou non documentée | L'espace staff est décrit dans les notes (« STAFF ONLY ») : onglet Admin et avatar → Administration, pour le seul rôle admin donné par l'équipe (pas le compte de test) ; le micro n'y sert qu'à filmer une vidéo d'exercice. Pas de module de notifications dormant : `@capacitor/push-notifications` n'est pas dans la version iOS (`ios.includePlugins` de `capacitor.config.ts`, voir [app-ios.md](app-ios.md)) à partir du build 1.0.0 (5) (§ 4.3), et les notes le disent. Le contenu change sur le site à tout moment, mais toute nouvelle fonction importante qui arrive dans l'application iPhone part avec une nouvelle version et des notes mises à jour, et y reste cachée jusqu'à la validation de cette version (§ 6, règle 2.3.1(a)). |

## 6. Après la sortie

- Rien à changer sur la page Découvrir : son étape 1 et sa ligne de confiance (`src/features/discover/i18n/`) disent
  déjà « l'appli mobile », dans les 7 langues, sans nommer Android ni l'iPhone. Seule la réponse à « Il y a une appli à
  télécharger ? » les nomme, avec les liens vers saha-fit.com/android et saha-fit.com/iphone, et pour un navigateur
  seulement : le serveur choisit la réponse d'après le user agent (`platformLinks` de `DiscoverPage`), et les deux
  applications reçoivent une réponse neutre (« Tu es déjà dans l'appli SahaFit… »), sans autre plateforme ni boutique.
- Le contenu (exercices, programmes, vidéos, annonces) peut changer sur le site à tout moment. Mais toute nouvelle
  fonction importante et tout changement de fonctionnement qui arrivent dans l'application iPhone partent avec une
  nouvelle version envoyée à Apple, même s'ils viennent du site (règles 2.5.19 et 2.3.1(a)), comme ce qui est natif :
  GitHub → ios-release avec un numéro plus haut (`1.0.1`), puis une nouvelle version dans App Store Connect avec ses
  notes (« Nouveautés ») et [app-store/review-notes-en.txt](app-store/review-notes-en.txt) mis à jour pour les décrire,
  collé dans ses Remarques (§ 4.5). Les étapes : « Envoyer une version sur TestFlight » dans [app-ios.md](app-ios.md).
- Une fonction mise en ligne sur le site arrive tout de suite dans l'application déjà publiée, qui ouvre saha-fit.com
  en direct. Une nouvelle fonction importante reste donc cachée dans l'application iPhone (user agent `SahaFitApp/ios`)
  jusqu'à la validation de la version qui la décrit : seul le build envoyé à la vérification la montre, puis elle
  s'ouvre pour les membres iPhone qui ont mis l'application à jour. Le site reconnaît le build à son user agent
  (`SahaFitBuild/<numéro>`, à partir du build 1.0.0 (5)) : la fonction passe par `iosBuildAtLeast`
  (`src/shared/lib/native/store-app.ts`). Le détail : « Quand envoyer une nouvelle version » dans
  [app-ios.md](app-ios.md).
