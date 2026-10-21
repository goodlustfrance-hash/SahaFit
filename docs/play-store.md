# Publier SahaFit sur Google Play : la fiche et les déclarations

> **Historique, ne plus suivre.** Google a résilié le compte développeur Google Play de SahaFit, et c'est définitif :
> l'application n'est plus sur Google Play et **il ne faut jamais recréer de compte Google Play Console** (ni personnel
> ni organisation : Google ferme aussi les comptes qu'il relie à un compte résilié). L'application Android se
> télécharge désormais sur saha-fit.com/android : voir [app-android.md](app-android.md) pour la publier et la tester.
> Ce guide reste pour mémoire (déclarations faites, textes de la fiche) ; ce qu'il dit du fichier `.aab`, des tests
> internes et de la Play Console ne s'applique plus.

Ce guide donne, rubrique par rubrique de la Play Console, ce qu'il faut saisir pour SahaFit
(`com.software4u.sahafit`). Chaque réponse s'appuie sur ce que fait le code au 2 octobre 2026 : si une fonction change
(nouvelle donnée collectée, statistiques de visite, publicité…), il faut mettre à jour la déclaration « Sécurité des
données » **et** la politique de confidentialité (`content/privacy-policy/*.mdx`).

Fichiers prêts dans ce dossier :

- `docs/play-store/icon-512.png` : icône 512 × 512.
- `docs/play-store/feature-graphic.png` : bannière 1024 × 500 (sans texte à traduire, la même pour toutes les langues).
- `docs/play-store/screenshots/fr/` : les 8 captures d'écran pour téléphone, 1080 × 1920, avec leur légende en français.
- `docs/play-store/listing/<langue>.md` : nom, description courte et description complète, en 7 langues.

## 0. Avant la mise en production

1. **Nouvelle version de l'application** : le manifeste Android a changé (plus d'identifiant publicitaire, pas de jeton
   Firebase avant que la personne active les notifications). GitHub → Actions → **android-release** → *Run workflow*,
   puis dépose le fichier `.aab` en test interne et vérifie-le sur ton téléphone avant de le passer en production.
2. **Politique de confidentialité** en ligne : `https://saha-fit.com/fr/legal/privacy` (7 langues).
3. **Compte de test pour Google** (voir § 3.2), créé et passé en Premium.

## 1. Fiche principale du Store (Développer la présence sur le Store → Fiche principale)

| Champ | Contenu |
|---|---|
| Nom de l'application | voir `listing/fr.md` (30 caractères max) |
| Description courte | voir `listing/fr.md` (80 caractères max) |
| Description complète | voir `listing/fr.md` (4 000 caractères max) |
| Icône de l'application | `icon-512.png` |
| Image de présentation | `feature-graphic.png` |
| Captures d'écran (téléphone) | 4 à 8 images, voir § 1.1 |
| Tablettes 7 et 10 pouces | facultatif : sans captures tablette, l'appli est quand même installable sur tablette |

**Traductions** : « Gérer les traductions » → ajouter anglais (en-US), espagnol (es-ES), portugais (pt-PT), russe
(ru-RU), chinois simplifié (zh-CN) et arabe (ar), puis coller le contenu de `listing/<langue>.md`. La fiche française
(fr-FR) est la langue par défaut.

### 1.1 Captures d'écran

Les 8 captures sont prêtes dans `docs/play-store/screenshots/fr/`, dans l'ordre où les déposer :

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

Elles viennent des captures du 17 octobre 2026 (les mêmes que pour l'App Store, [app-store.md](app-store.md), § 4.1) :
ce sont les pages du site, que l'application Android affiche à l'identique. Elles sont placées dans un cadre de
téléphone Android, avec une barre d'état neutre (10:00) et sans l'onglet Admin. Aucune n'affiche de miniature YouTube
ni de contenu d'un autre créateur : Uptodown refuse une fiche qui montre un contenu sans les droits, et les captures
d'avant (3 octobre) en montraient en 03 et 04. Google refuse une image plus de deux fois plus haute que large ;
celles-ci font 9:16. Pour les refaire après un changement d'écran, prends de nouvelles captures sur le téléphone, en
français, et envoie-les pour la même mise en page : jamais un écran avec des miniatures YouTube (la liste des
techniques de combat, « Les mouvements en images » du HIIT).

## 2. Paramètres de la fiche (Développer la présence sur le Store → Paramètres du Store)

- **Application ou jeu** : Application.
- **Catégorie** : Santé et bien-être (pas « Sport », qui sert aux résultats et actualités sportives).
- **Tags** : par exemple Fitness, Musculation, Course à pied, Entraînement, Arts martiaux (5 au maximum, parmi ceux
  que propose la console).
- **Adresse e-mail** : contact@saha-fit.com
- **Site Web** : https://saha-fit.com
- **Téléphone** : facultatif.

## 3. Contenu de l'application (Règles → Contenu de l'application)

### 3.1 Règles de confidentialité

URL : `https://saha-fit.com/fr/legal/privacy`

### 3.2 Accès à l'application (« Informations de connexion » dans la console)

Réponse : **« Tout ou partie des fonctionnalités de mon application sont limitées »**. Sans compte, on garde le
minuteur HIIT/Tabata, les pages Pilates et Combat avec leurs techniques, les rounds au sac ou en shadow de niveau
débutant, la séance sur mesure (3 premiers exercices) et les 4 calculateurs (IMC, calories, zones cardiaques, 1RM). Le
reste demande un compte gratuit, et la course GPS, la mesure du pouls et les programmes au-delà du niveau débutant
demandent Premium.

Prépare un compte pour les testeurs de Google. Google demande qu'il ouvre **tout**, contenu payant compris (la case
« … donnent un accès complet à toutes les fonctionnalités … » est obligatoire) : il lui faut donc Premium **et** une
formule Coach.

1. Sur saha-fit.com, crée un compte **sportif** avec une adresse que tu contrôles (par exemple
   `review@saha-fit.com`) et un mot de passe dédié.
2. Admin → Utilisateurs → ce compte :
   - **vérifie l'adresse e-mail** ;
   - donne-lui **Premium à vie** ;
   - dans « Formule Coach offerte », clique sur **Coach Elite** ;
   - passe le **Type de compte** sur **Coach**, pour qu'il voie les outils coach.
3. Ajoute quelques données d'exemple : une séance, et si possible une course.

Dans la console, ajoute des instructions (en anglais) :

- Nom : `SahaFit reviewer account`
- Identifiant : l'adresse du compte. Mot de passe : celui du compte.
- Autres informations (500 caractères au plus ; celui-ci en fait 471) :

  > Sign in with email and password (not "Continue with Google"). The account has Premium and a Coach plan, so
  > everything is open. Without an account: HIIT timer, Pilates and Combat pages, beginner bag rounds, calculators. GPS
  > run: Run > Get GPS ready > Start (goes on with the screen locked, with a notification). Pulse: Tools > Heart Rate
  > Zones. AI Coach and AI Chef: Tools, accept the consent card first. Coach tools: Profile > Coach area. Language
  > selector in the header.

  L'application s'ouvre dans la langue du téléphone (en anglais pour un testeur de Google en anglais) : les noms entre
  « > » sont ceux de l'application en anglais.

- Coche la case « Les informations de connexion fournies … donnent un accès complet … » : c'est vrai une fois l'étape 2
  faite.

### 3.3 Annonces

**Non**, mon application ne contient pas d'annonces.

### 3.4 Classification du contenu

Lance le questionnaire IARC avec l'adresse contact@saha-fit.com.

- **Catégorie** : « Toutes les autres applications » (ni jeu, ni réseau social).
- **Violence, peur, sexualité, langage grossier, substances, jeux d'argent, humour grossier** : **Non** à tout. Les
  sports de combat sont des exercices d'entraînement (sac, shadow), sans combat entre personnes ni violence
  représentée.
- **Les utilisateurs peuvent-ils interagir ou échanger du contenu ?** **Oui** : un coach envoie ses programmes (titre,
  logo) à ses élèves, qui acceptent son invitation, et un programme peut être partagé par son lien. Il n'y a pas de
  messagerie entre membres. Questions qui suivent :
  - le contenu des utilisateurs est-il la source principale du contenu ? **Non** ;
  - bloquer des utilisateurs ? **Oui** (« Bloquer ce coach », sur l'invitation et la page du programme ; déblocage
    depuis le profil) ;
  - signaler des utilisateurs ou leur contenu ? **Oui** (« Signaler ce programme », e-mail à contact@ avec le lien de la
    fiche admin du coach, où il peut être banni) ;
  - modération des conversations ? **Non** (pas de conversation entre membres) ;
  - interactions limitées aux amis invités ? **Oui** (un coach n'atteint que les personnes qu'il invite et qui
    acceptent).
- **L'application partage-t-elle la position actuelle de l'utilisateur avec d'autres utilisateurs ?** **Non** (la carte
  d'une course n'est partagée que si la personne le fait elle-même, depuis le partage du téléphone).
- **Achats numériques** : **Oui** (abonnements Google Play).
- **Contenu en ligne** (contenu hors du téléchargement initial, « contenu généré par l'IA » compris) : **Oui** — réponses
  du Coach IA et du Chef IA, vidéos d'exercices YouTube. Aux questions qui suivent sur un contenu choquant : **Non**.
- **Partage de la position actuelle et précise avec d'autres utilisateurs** : **Non** (seul le tracé d'une course
  terminée peut être partagé).
- **Achats avec éléments aléatoires (loot boxes)**, **récompenses en espèces / NFT**, **produit d'actualité ou
  d'éducation** : **Non**.
- **Accès illimité à Internet / navigateur** : **Non** (l'appli n'ouvre que saha-fit.com ; les liens externes s'ouvrent
  dans le navigateur du téléphone).
- **Contenu généré par l'IA / chatbot**, si la question est posée : **Oui** (Coach IA et Chef IA, avec un bouton
  « Signaler » sur chaque réponse).

### 3.5 Public cible et contenu

- **Tranche d'âge** : **18 ans et plus** uniquement (c'est ce que disent les CGU et la politique de confidentialité).
- **L'application pourrait-elle attirer involontairement les enfants ?** **Non**.

### 3.6 Applications d'actualités, recherche des contacts COVID-19, applications gouvernementales

**Non** à chacune.

### 3.7 Fonctionnalités financières

« Mon application ne propose aucune fonctionnalité financière ».

### 3.8 Applications de santé

Coche ce que fait SahaFit :

- **Activité physique et remise en forme** : suivi des entraînements (séances, séries), suivi de l'activité (course GPS,
  pas, calories), programmes d'entraînement.
- **Nutrition et gestion du poids** : Chef IA (menus avec calories), calculateurs de calories et d'IMC, séances vidéo
  perte de poids.

Ne coche pas les catégories médicales : la mesure du pouls par la caméra et le Coach IA sont présentés comme des
estimations pour le sport, qui ne remplacent pas un avis médical. SahaFit n'utilise pas Health Connect.

### 3.9 Identifiant publicitaire

« Votre application utilise-t-elle un identifiant publicitaire ? » **Non**. La nouvelle version retire l'autorisation
`AD_ID` du manifeste (§ 0) : réponds une fois cette version déposée.

### 3.10 Autorisations des services de premier plan

La course utilise un service de premier plan de type **Localisation** (`FOREGROUND_SERVICE_LOCATION`).

- **Cas d'utilisation** : suivi d'une activité physique (course) lancée par l'utilisateur.
- **Description** (en anglais) :

  > During a run that the user starts from the Course tab, SahaFit keeps recording the GPS position while the screen
  > is locked or another app is in front, so that the distance, pace and route of the run are complete. A notification
  > "SahaFit · run in progress" is shown during the whole run, and the service stops when the user ends the run. No
  > location is recorded outside a run, and the app does not request background location.

- **Vidéo** : filme l'écran du téléphone (enregistreur d'écran d'Android) : ouvrir Course, démarrer une course,
  verrouiller l'écran, montrer la notification, déverrouiller, arrêter la course. Mets-la sur YouTube en « Non
  répertoriée » et colle le lien.

### 3.11 Sécurité des données

**Collecte et partage**

- L'application collecte-t-elle ou partage-t-elle des types de données requis ? **Oui**.
- Toutes les données sont-elles chiffrées en transit ? **Oui** (HTTPS).
- Méthode de suppression : **les utilisateurs peuvent demander la suppression de leurs données**. Lien :
  `https://saha-fit.com/fr/legal/delete-account`. La suppression est aussi possible dans l'appli (Profil → Supprimer
  mon compte).

**Partage** : réponds **« non partagé »** pour chaque type ci-dessous. Les prestataires (Vercel, Neon, le fournisseur
d'IA, Stripe, Google, RevenueCat, l'hébergeur e-mail) agissent pour le compte de SahaFit, ce que Google ne compte pas comme un
partage. Les informations vues par un coach ne lui parviennent qu'après que le membre a accepté son invitation, sur un
écran qui l'explique : c'est un transfert consenti par l'utilisateur, que Google ne compte pas non plus.

**Types de données collectés** (« éphémère » = non : tout est enregistré, sauf mention contraire) :

| Catégorie → type | Obligatoire ? | Finalités |
|---|---|---|
| Position → **Position exacte** | Facultatif | Fonctionnalités de l'appli |
| Infos perso → **Nom** | Obligatoire | Fonctionnalités de l'appli, Gestion du compte |
| Infos perso → **Adresse e-mail** | Obligatoire | Fonctionnalités de l'appli, Gestion du compte |
| Infos perso → **ID utilisateur** | Obligatoire | Fonctionnalités de l'appli, Gestion du compte |
| Infos perso → **Autres infos** (sexe, année de naissance) | Facultatif | Fonctionnalités de l'appli, Personnalisation |
| Infos financières → **Historique des achats** | Facultatif | Fonctionnalités de l'appli, Gestion du compte |
| Santé et remise en forme → **Infos de santé** (taille, poids, douleurs ou blessures confiées au Coach IA) | Facultatif | Fonctionnalités de l'appli, Personnalisation |
| Santé et remise en forme → **Infos de remise en forme** (séances, courses, pas, programmes) | Facultatif | Fonctionnalités de l'appli, Personnalisation |
| Messages → **Autres messages dans l'appli** (Coach IA, support) | Facultatif | Fonctionnalités de l'appli, Personnalisation |
| Photos et vidéos → **Photos** (Chef IA : traitées puis supprimées ; logo des coachs : enregistré) | Facultatif | Fonctionnalités de l'appli |
| Activité dans l'appli → **Interactions avec l'appli** (compteurs d'utilisation du Coach IA et de Chef IA) | Obligatoire | Fonctionnalités de l'appli |
| Activité dans l'appli → **Autres contenus générés par l'utilisateur** (titres de programmes, notes de course, commentaires de séance) | Facultatif | Fonctionnalités de l'appli |
| Identifiants → **ID de l'appareil ou autres ID** (jeton de notification, identifiant RevenueCat) | Obligatoire | Fonctionnalités de l'appli |

**Ne pas cocher** : position approximative, adresse, téléphone, origine, opinions, orientation sexuelle, infos de
paiement (Google Play encaisse, pas SahaFit), cote de crédit, e-mails, SMS, vidéos, fichiers audio, fichiers,
agenda, contacts, historique de recherche, applis installées, historique de navigation, journaux de plantage,
diagnostics. La mesure du pouls par la caméra est faite sur le téléphone : rien n'est envoyé.

À revoir si un jour `NEXT_PUBLIC_OPENPANEL_CLIENT_ID` ou `NEXT_PUBLIC_GA4_MEASUREMENT_ID` sont remplis dans Vercel :
les statistiques de visite s'ajouteraient (Activité dans l'appli → Interactions, finalité Analyse), avec un bandeau de
consentement à prévoir.

**Compteurs anonymes et parcours des membres (21 octobre 2026)** : rien à changer dans la déclaration. Les compteurs
anonymes (table `usage_counters`) ne viennent que du site dans un navigateur : l'application n'en envoie aucun (les
pages n'envoient rien quand `Capacitor.isNativePlatform()`, et le serveur ignore l'agent utilisateur `SahaFitApp/`). Les
inscriptions sont comptées par le serveur à la création du compte, sans identifiant. La page admin « Parcours des
membres » fait des totaux à partir de données déjà déclarées ci-dessus (compte, remise en forme, achats, interactions
avec l'appli), sans partage. Détails : [parcours-membres.md](parcours-membres.md).

## 4. Prix et distribution (Monétiser → Prix de l'application / Distribution)

- **Application gratuite** avec achats intégrés (les 5 abonnements déjà créés).
- **Pays** : ceux où tu veux vendre (les prix en euros sont déjà fixés).
- **Contient des annonces** : Non.

## 5. Mise en production

1. Version déposée en test interne (§ 0) et vérifiée : connexion Google, achat test, course écran verrouillé, Coach IA,
   Chef IA, suppression de compte.
2. Tester et publier → **Production** → Créer une version → « Ajouter depuis la bibliothèque » (la même version) →
   notes de version → Examiner → Lancer le déploiement.
3. L'examen par Google prend en général de quelques heures à quelques jours. Les remarques arrivent dans la Play
   Console et par e-mail.
