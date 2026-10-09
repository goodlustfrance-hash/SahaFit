# Publier SahaFit sur l'App Store : la fiche et les déclarations

Ce guide donne, rubrique par rubrique d'App Store Connect, ce qu'il faut saisir pour SahaFit
(`com.software4u.sahafit`). Les réglages techniques (compte développeur, clés, abonnements, envoi par GitHub) sont dans
[app-ios.md](app-ios.md) : fais-les d'abord. Les réponses s'appuient sur ce que fait le code au 4 octobre 2026, comme
celles de [play-store.md](play-store.md). Si une fonction change (nouvelle donnée collectée, statistiques de visite,
publicité…), mets à jour la section « Confidentialité de l'app » **et** la politique de confidentialité
(`content/privacy-policy/*.mdx`).

Les libellés d'App Store Connect changent parfois un peu : ce guide suit l'interface en français.

Fichiers prêts :

- `docs/app-store/screenshots/fr-ecran-moyen/` : les 8 captures iPhone à la taille **obligatoire** (1206 × 2622),
  avec leur légende en français ; `docs/app-store/screenshots/fr/` : les mêmes en grand écran (1290 × 2796).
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
| 1 | Contrôle parental, Validation de l'âge | Non, Non (l'inscription ne vérifie pas l'âge) |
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

- Prix : **Gratuit** (0 €), avec les abonnements intégrés.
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

Les mêmes types sont déclarés dans l'application (`mobile/ios/App/App/PrivacyInfo.xcprivacy`). À revoir si un jour
`NEXT_PUBLIC_OPENPANEL_CLIENT_ID` ou `NEXT_PUBLIC_GA4_MEASUREMENT_ID` sont remplis dans Vercel : les statistiques de
visite s'ajouteraient (Données d'utilisation, finalité Analyses).

## 4. La version 1.0 (App Store → Version iOS 1.0)

### 4.1 Captures d'écran

Onglet **Aperçus d'app et captures d'écran** → **iPhone avec Dynamic Island (écran moyen)** : c'est la seule taille
obligatoire (1179 × 2556 ou 1206 × 2622). Dépose les 8 fichiers de `docs/app-store/screenshots/fr-ecran-moyen/` dans
cet ordre : Apple les adapte tout seul aux autres iPhone. Les fichiers de `fr/` (1290 × 2796) sont refusés dans cet
onglet ; ils vont, si tu veux, dans **iPhone avec Dynamic Island (grand écran)**, par « Afficher toutes les tailles
dans le gestionnaire des visuels ». L'image d'en-tête (5244 × 2950) de l'autre onglet est facultative. Pas d'iPad,
d'iPhone Duo ni d'Apple Watch : l'application est faite pour l'iPhone seulement.

| Fichier | Légende |
|---|---|
| `01-accueil.png` | Muscu · HIIT · Course · Combat : Tout ton sport, dans une seule appli |
| `02-seance-sur-mesure.png` | Séance sur mesure : Ta séance prête en 3 étapes |
| `03-hiit-tabata.png` | HIIT & Tabata : Un minuteur qui te guide à la voix |
| `04-combat.png` | Sports de combat : Techniques en vidéo, rounds à la voix |
| `05-course.png` | Course au GPS : Ta course suivie même sans réseau |
| `06-coach-ia.png` | Coach IA : Pose ta question, ton coach répond |
| `07-chef-ia.png` | Chef IA : Ton plat en photo, calories et macros |
| `08-espace-coach.png` | Espace coach : Crée tes programmes, suis tes élèves |

Ce sont les mêmes écrans que sur Google Play, dans un cadre d'iPhone, avec une barre d'état d'iPhone. La ligne
« Navigateur ou appli Android » de l'accueil a été retirée : Apple refuse toute mention d'Android dans la fiche. Une
fois l'application installée en TestFlight, des captures prises sur l'iPhone lui-même seront encore plus justes :
envoie-les, je les mets dans la même mise en page.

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

Section **Build** → **+** → choisis le build envoyé par GitHub (ios-release) et testé en TestFlight. La question sur le
chiffrement ne s'affiche pas : l'application déclare déjà qu'elle n'utilise que le chiffrement standard
(`ITSAppUsesNonExemptEncryption`).

### 4.4 Achats intégrés et abonnements

Section **Achats intégrés et abonnements** de la version → **+** → coche les 5 abonnements. Les premiers abonnements
d'une application sont vérifiés avec sa première version : sans cette étape, ils restent « Prêts à être soumis ».

### 4.5 Informations pour la vérification de l'app

Apple demande un compte qui ouvre tout. Utilise le même compte de test que pour Google (Premium à vie et une formule
Coach, voir [play-store.md](play-store.md), § 3.2).

- **Connexion requise** : coché. Nom d'utilisateur : l'adresse du compte. Mot de passe : tape-le toi-même dans App Store
  Connect (ne le colle jamais dans une conversation).
- Coordonnées : ton nom, ton téléphone, `contact@saha-fit.com`.
- **Remarques** (en anglais) :

  > Sign in with email and password. The account has Premium and a Coach plan given by our admin, so every feature
  > can be reviewed without buying: workouts, HIIT, combat drills, programs, GPS running (Course tab), pulse measure
  > (Outils → heart rate zones), AI Coach and AI Chef (Outils; accept the terms card first) and coach tools (Profil).
  > Subscriptions are sold only through In-App Purchase (Profil → Mon abonnement), which a sandbox account can test.
  > Background location is used only during a run the user starts in the Course tab, so that distance, pace and route
  > stay complete with the screen locked; it stops when the run ends. Sign in with Apple and account deletion
  > (Profil → Supprimer mon compte) are available. Language selector in the header.

- Pièce jointe : facultative. Si Apple demande comment la position est utilisée en arrière-plan, envoie une vidéo de
  l'iPhone (Course → démarrer → verrouiller l'écran → déverrouiller → arrêter), comme pour Google.

### 4.6 Publication

**Publication de la version** : « Publier manuellement cette version » pour choisir le jour, ou « Publier
automatiquement » dès la validation. Puis **Ajouter pour vérification** → **Soumettre à la vérification de l'app**.
Apple répond en général sous 24 à 48 heures.

## 5. Ce qu'Apple vérifie souvent, et où SahaFit en est

| Règle | État |
|---|---|
| 4.2 Fonctionnalité minimale (une application ne doit pas être qu'un site web) | GPS écran verrouillé, achats App Store, connexion avec Apple, appareil photo : ce sont des fonctions natives. Si Apple refuse quand même, réponds en les listant. |
| 4.8 Connexion avec Apple quand Google est proposé | Fait (au-dessus du bouton Google, sur iPhone seulement). |
| 3.1.1 Achats intégrés | Dans l'application, seuls les abonnements App Store sont proposés ; le paiement Stripe et le portail Stripe sont refusés côté serveur. |
| 3.1.2 Abonnements : renouvellement, liens | L'écran Abonnement affiche le renouvellement automatique (résiliation au moins 24 h avant), le lien vers les conditions de vente, les conditions d'utilisation et la confidentialité ; la description aussi. |
| 5.1.1(v) Suppression du compte dans l'application | Profil → Supprimer mon compte ; avec la clé Sign in with Apple, les jetons Apple sont révoqués. |
| 5.1.2(i) Données envoyées à une IA tierce | Le Coach IA et le Chef IA demandent chacun l'accord du membre avant le premier envoi à notre fournisseur d'IA, un service tiers (une carte qui dit ce qui est envoyé, avec « J'accepte » et « Pas maintenant ») ; le serveur n'envoie rien sans cet accord. |
| 1.4.1 Mesures de santé | La mesure du pouls est présentée comme une estimation pour le sport, « pas un appareil médical ». |
| 2.3.10 Pas d'autre plateforme dans la fiche | Description et captures sans Android ni Google Play. |

## 6. Après la sortie

- Les pages du site qui parlent de « l'appli Android » (Découvrir : étape 1 et ligne de confiance, dans
  `src/features/discover/i18n/`) peuvent alors dire « l'appli iPhone et Android ».
- Une nouvelle version ne se fait que pour ce qui est natif : GitHub → ios-release avec un numéro plus haut (`1.0.1`),
  puis une nouvelle version dans App Store Connect avec ses notes (« Nouveautés »).
