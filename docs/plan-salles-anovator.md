# Mesures corporelles des salles partenaires (Anovator) : le plan final

*Pour toi, en mots simples. 2 novembre 2026. C'est un plan : rien n'a été changé dans le code, aucun fichier `.env`
n'a été lu, et ni la production ni Anovator n'ont été contactés.*

---

## 1. En bref

Ta demande : SahaFit travaille avec des salles de fitness qui mesurent leurs clients avec des appareils Anovator.
Chaque client, son coach et le Coach IA de SahaFit doivent pouvoir utiliser ces mesures pour faire des programmes
adaptés.

Ce que je te propose, dans l'ordre :

1. **On commence simple : « Mes mesures ».** Le membre recopie lui-même les chiffres de son bilan de salle dans
   SahaFit. Ça marche tout de suite, avec toutes les salles. Il n'y a rien à changer sur les appareils, aucun contrat
   avec Anovator, et rien ne part en Chine.
2. **Ensuite le coach de la salle, puis le Coach IA.** Seuls les coachs de la salle partenaire ont cette option, et
   c'est la salle qui la paie. Ils voient les mesures **seulement si le membre dit oui** : un oui pour
   chaque coach, un autre pour le Coach IA. Ce n'est pas un choix de ma part : ce sont des données de santé, la loi
   (RGPD, et la loi marocaine 09-08) et Apple exigent un accord clair pour chaque personne ou service qui les reçoit.
   Pour que ce soit facile, on pose ces deux questions juste après la première mesure, sur un seul écran, avec deux
   interrupteurs séparés et rien de coché d'avance. Ça prend deux secondes au membre.
3. **Puis l'import automatique**, seulement dans les salles qui acceptent un réglage de leur appareil. Le membre
   montre un QR code SahaFit à l'appareil, la mesure arrive dans SahaFit, et il confirme « Oui, c'est moi » avant que
   le moindre chiffre soit enregistré.
4. **On garde peu de chiffres** : poids, taille, masse grasse, muscle, graisse viscérale, eau, protéines, os,
   métabolisme de base et rapport taille/hanches. On ne garde **jamais** les photos, la posture, la tension,
   l'oxygène, le cœur, la vue, ni les mesures de personnes de moins de 18 ans.
5. Chaque chiffre est présenté comme « **estimation de l'appareil de ta salle, pas un avis médical** ».
6. Dans l'app iPhone, tout reste caché tant qu'Apple n'a pas validé la version qui décrit la fonction.

« Mes mesures » est utile à tous les membres adultes, pas seulement aux clients des salles partenaires : quelqu'un qui
a une balance qui mesure la masse grasse peut aussi s'en servir.

---

## 2. Ce que j'ai gardé et corrigé des deux propositions

Deux plans m'ont été soumis : le plan **A** (« on commence par la saisie à la main ») et le plan **B** (« la sécurité
d'abord »). Je prends **A comme base**, parce que chaque étape sert tout de suite à quelque chose et ne dépend pas des
réponses d'Anovator. J'y ajoute le meilleur de **B**.

### Ce que je garde de A

- La saisie à la main d'abord : utile tout de suite, sans Anovator, et le reste (accords, coach, Coach IA) se
  réutilise tel quel quand l'import arrive.
- Les accords rangés simplement : un état actuel par membre, plus un journal où chaque accord donné ou retiré est
  écrit et jamais effacé (la preuve demandée par la loi).
- Le partage coach par coach, avec « vu par ton coach le … ».
- Le Coach IA demande un accord à part, sans redemander l'accord général du Coach IA à tout le monde.

### Ce que je prends de B

- **Aucune valeur montrée ni enregistrée avant que le membre confirme** « Oui, c'est moi ».
- « Non, ce n'est pas moi » change le code du membre et prévient l'équipe SahaFit.
- On n'importe que les mesures faites **après** la liaison avec la salle.
- Le numéro de la mesure chez Anovator n'est jamais gardé en clair : on garde une empreinte qui ne permet pas de
  retrouver le rapport.
- Une seule « porte » dans le code décide qui voit quoi. Un test automatique vérifie que personne ne la contourne.
  Quand quelqu'un n'a pas le droit, la page répond « introuvable », pour ne même pas révéler qu'il y a des mesures.
- Si le profil dit « autre » pour le sexe, on demande au membre quelle formule l'appareil doit utiliser
  (homme ou femme), parce que l'appareil ne connaît que ces deux-là.
- Le Coach IA ne doit jamais recopier un chiffre dans les alertes envoyées au coach.

### Ce que j'ai corrigé (erreurs ou oublis des deux plans)

1. **A voulait relier une mesure en collant le lien du rapport Anovator.** Je l'enlève. Les numéros de rapport
   semblent se suivre, et le contrôle d'identité prévu (même sexe, âge à un an près, taille à 3 cm près) est rempli
   par beaucoup de gens dans une même salle. Quelqu'un pourrait deviner un numéro et récupérer les mesures d'un autre.
   On ne sait même pas si les membres reçoivent ce lien en Europe.
2. **B voulait, pour les salles qui ne règlent pas l'appareil, retrouver le membre par son e-mail.** Je l'enlève
   aussi :
   - le personnel doit taper l'e-mail exact sur la borne, ce qui donne des fautes ;
   - les membres connectés avec Apple ont souvent une adresse « relais » qu'ils ne connaissent pas
     (ta politique de confidentialité le dit) ;
   - pour chercher, SahaFit devrait **envoyer l'e-mail du membre à Anovator en Chine**, alors que B affirmait
     qu'Anovator ne recevrait rien d'autre que le QR code.

   Pour ces salles, le membre continue simplement à recopier ses chiffres.
3. **Le Coach IA : les deux plans protégeaient mal les chiffres.** Ils voulaient réserver les mesures aux
   fournisseurs d'IA « autorisés », mais ils oubliaient trois choses :
   - la clé de secours rangée dans Vercel ;
   - l'historique de la conversation, où le coach a déjà pu répéter un chiffre ;
   - l'analyse faite après chaque message, qui relit toute la conversation avec n'importe quelle clé.

   Ma règle : dès qu'une conversation a contenu des mesures, **tout** ce qui la lit passe uniquement par les
   fournisseurs que tu as cochés.
4. **Le coach a besoin des mesures pour faire le premier programme, mais il ne devient « coach du membre » qu'après
   un programme accepté.** Aucun des deux plans ne réglait ça. Le déroulé réaliste est décrit au point 3.
5. **Le muscle.** A prévoyait un champ « masse musculaire en kg ». Mais la doc d'Anovator parle de « taux de
   muscle », avec des repères de 35 à 80, donc probablement des %. Avant de coder le formulaire, il faut une photo
   d'un vrai bilan de la salle pilote : le tien.
6. **L'accord santé du profil.** Aujourd'hui, retirer l'accord santé du profil efface la taille, le poids et le poids
   gardé avec les courses. Si les mesures avaient leur accord à part sans lien avec lui, retirer l'accord santé
   laisserait le poids de la salle en place. Ma règle : pour garder des mesures, il faut l'accord santé du profil, et
   le retirer efface aussi les mesures (le membre est prévenu avant).
7. **B mettait 7 tables d'un coup dans la base avant que le moindre membre voie quoi que ce soit.** C'est lourd pour
   une migration que tu lances à la main. Ici, chaque étape ajoute peu de choses.
8. **Les statistiques de visite (OpenPanel)** envoient l'adresse des pages visitées. Les pages de mesures ne doivent
   pas y apparaître avec l'identifiant d'un membre.
9. **Tester sans Anovator.** Aucun des deux plans ne disait comment travailler sans vraies clés. J'ajoute un
   **faux Anovator**, construit à partir des exemples de leur doc. Il ne marche jamais en production.

---

## 3. Comment ça marche, pour chacun

### Le membre

- Sur son profil, une carte « **Mes mesures corporelles** » ouvre la page de ses mesures.
- La première fois, une carte d'accord : « J'accepte que SahaFit garde mes mesures corporelles… ». Elle donne la
  liste exacte des chiffres, dit « estimations, pas un avis médical », et a deux boutons : « **J'accepte** » et
  « **Pas maintenant** ».
- Il faut avoir 18 ans. On le vérifie avec l'année de naissance du profil. Si l'année donne tout juste 18 ans, on lui
  demande de confirmer « J'ai bien 18 ans ».
- « **Ajouter une mesure** » : la date, puis les chiffres tels qu'ils sont écrits sur le bilan, avec leurs unités.
  Tous les champs sont facultatifs, mais il en faut au moins un.
- Il voit sa dernière mesure, une courbe (poids, masse grasse, muscle) et l'historique. Il peut **supprimer** une
  mesure et **télécharger** toutes ses mesures (fichier JSON).
- Juste après la première mesure, un écran « **Qui peut voir tes mesures ?** » propose deux interrupteurs, éteints au
  départ :
  - un par coach qu'il a déjà ;
  - un pour le Coach IA.

  On peut les changer à tout moment sur la même page, qui montre aussi « vu par [coach] le … ».
- « **Retirer mon accord et effacer mes mesures** » efface tout en une seule fois : mesures, partages et accord du
  Coach IA.
- **Plus tard (import automatique)**, dans une salle volontaire :
  - il appuie sur « **Relier ma salle** » et accepte l'accord qui nomme la salle ;
  - SahaFit lui montre un QR code. Il le présente à l'appareil et se fait mesurer ;
  - il reçoit « Nouvelle mesure de ta salle à confirmer », sans aucun chiffre ;
  - il répond « **Oui, c'est moi** » (la mesure est enregistrée) ou « **Non, ce n'est pas moi** » (rien n'est
    enregistré, son code change et l'équipe est prévenue).

### Le coach (un coach de la salle partenaire)

- **Seuls les coachs de la salle partenaire** ont cette option, et **c'est la salle qui la paie** (ta décision du 2
  novembre 2026). La facture se fait en dehors des apps, pour ne jamais parler de paiement web dans l'app iPhone.
- Chaque coach a un compte coach SahaFit normal. Tu l'ajoutes à sa salle dans **Admin → Salles partenaires**, et tu
  lui donnes sa formule coach depuis la page admin du membre (ça existe déjà, c'est fait pour « un coach
  partenaire »).
- Un autre coach du membre, qui n'est pas de la salle, n'a pas l'option : il ne voit jamais les mesures.
- **Le déroulé réaliste :**
  1. Le coach envoie d'abord un **programme de départ**, par exemple « Bilan et reprise » sur une ou deux semaines.
  2. Quand le membre l'accepte, SahaFit lui propose « Partager aussi tes mesures avec [coach] ? », sans rien de coché.
  3. Le coach ouvre la **fiche du membre**, depuis sa liste de clients.
  4. Il appuie sur « **Créer un programme adapté** ». Le générateur s'ouvre avec les mesures du membre affichées à
     côté.
  5. Il envoie le programme, et le membre l'accepte comme aujourd'hui.
- Le coach voit les valeurs, la courbe et l'évolution. SahaFit ne lui donne aucun bouton pour les télécharger ou les
  imprimer (une capture d'écran reste possible). Un rappel lui dit : « Ces données t'ont été confiées pour adapter
  ses programmes : ne les copie pas et ne les partage pas. »
- **Il perd l'accès tout de suite si :**
  - le membre retire son accord ;
  - le membre le bloque ;
  - le membre ne suit plus aucun de ses programmes ;
  - sa formule coach s'arrête ;
  - il n'est plus coach de la salle, ou la salle arrête l'option ;
  - il est banni.

  Il n'est pas prévenu d'un retrait, comme pour un blocage.
- Pas de bouton « demander ses mesures » au début : il demande de vive voix. Ça évite la pression dans l'app.

### Le Coach IA

- Il lit la dernière mesure et l'évolution sur 3 mois, seulement si :
  - le membre a dit oui au Coach IA pour ses mesures ;
  - au moins un fournisseur d'IA est coché « Peut recevoir des données de santé » (Admin → Fournisseurs IA) ;
  - le membre n'est pas dans une version iPhone encore non validée.
- Dès qu'une conversation a contenu des mesures, toute cette conversation, y compris l'analyse après chaque message,
  ne passe que par les fournisseurs cochés. Si aucun ne répond, le Coach IA dit qu'il est indisponible pour ce message
  au lieu d'envoyer les chiffres ailleurs. La clé de secours rangée dans Vercel compte comme « non cochée ».
- **Nouvelles règles de prudence** dans ses instructions :
  - ce sont des estimations, et l'évolution compte plus qu'un seul chiffre ;
  - jamais de diagnostic, jamais de mots comme « obèse » ou « âge corporel » ;
  - jamais de pression pour maigrir : il suit l'objectif du membre ;
  - jamais moins de 1 200 kcal, et le métabolisme de base n'est pas un objectif de calories ;
  - pour une question de santé, il conseille de voir un médecin.
- Les alertes envoyées au coach et la mémoire du Coach IA ne contiennent **jamais** de chiffres de mesure. En plus
  des instructions, un filtre efface ces chiffres avant d'enregistrer.
- On ne nomme jamais le fournisseur d'IA au membre.

### La salle

- Elle signe un accord de partenariat avec toi. Pour l'import automatique, c'est un vrai accord de partage de données.
- **Si elle veut l'import automatique :**
  - elle crée dans son espace Anovator une clé pour **sa** salle et te la transmet par un moyen sûr. Jamais son mot de
    passe ;
  - elle règle ses appareils sur « Machine scan mode » et les remet à zéro, mais **seulement** après qu'Anovator a
    confirmé que ses autres clients peuvent toujours se mesurer normalement.
- Elle paie l'option de ses coachs (facture en dehors des apps). Ses coachs, un par un, voient les mesures des membres
  qui l'acceptent ; la salle elle-même ne voit rien.
- Elle reçoit un kit à imprimer (une affiche avec un QR code vers la page SahaFit de la salle, plus le mode d'emploi).
- **Elle ne reçoit rien de SahaFit** : pas de tableau de bord, pas de données renvoyées. Ça garde le montage juridique
  simple.

### Toi (admin)

- **Admin → Salles partenaires** : tu crées la salle et tu y ajoutes ses coachs (étape 2). Plus tard, pour l'import,
  tu colles sa clé et cliques « **Tester** ».
  - La clé est enregistrée chiffrée ; seuls les 4 derniers caractères restent visibles.
  - Le test liste les salles autorisées pour que tu choisisses la bonne.
  - « **Vérifier le format** » utilise **ta propre** mesure faite à la salle : il montre les noms des champs et tes
    valeurs, pour que tu compares avec ton bilan papier. Le développeur n'a jamais besoin de voir les données de qui
    que ce soit.
- Sur la page admin d'un membre, tu vois seulement : salle reliée oui ou non, nombre de mesures, dates, accords
  donnés. **Jamais les valeurs.**
- **Admin → Fournisseurs IA** : une case « Peut recevoir des données de santé » par clé.
- Tu reçois une alerte quand un membre répond « Ce n'est pas moi ».

---

## 4. Ce qu'on garde, et ce qu'on ne garde jamais

| On garde (si le membre accepte) | On ne garde jamais |
|---|---|
| Date de la mesure, et la salle (ou « saisie par toi ») | Nom, téléphone, e-mail venant d'Anovator |
| Poids, taille | Photos de face et de profil, points du squelette |
| Masse grasse (%), graisse viscérale (niveau) | Risques de posture (épaules, dos, bassin, jambes) |
| Muscle (kg ou %, selon le bilan réel) | Tension, pouls au repos, oxygène, capacité pulmonaire, « note cardio » |
| Eau (%), protéines (%), os (kg) | Vue, mobilité des articulations |
| Métabolisme de base (kcal) | « Âge corporel », « score », type de silhouette (« obésité cachée »…) |
| Rapport taille/hanches | Résistances électriques brutes |
| Plus tard : répartition bras, jambes, tronc (appareils à 8 électrodes) | Numéros de rapport, liens vers le rapport Anovator |
| | Toute mesure d'une personne de moins de 18 ans |

---

## 5. Les étapes

Chaque étape peut être mise en ligne seule et testée **sans vraies clés Anovator**. Chaque étape qui touche la base
ajoute une petite migration que **tu** lances (`node scripts/migrate-neon.mjs`) **avant** de pousser le code sur
`main`.

### Étape 0 : toi, ton avocat, Anovator (en parallèle du code)

- Choisir la salle pilote, et son pays.
- Te faire mesurer à la salle pilote et prendre en photo **ton** bilan : ça fixe les noms et unités du formulaire.
- Envoyer les questions du point 8 à Anovator (dont la question 25 sur la sécurité de la mesure).
- Avec ton avocat : valider les textes d'accord, la politique de confidentialité et les conditions, faire l'analyse
  d'impact (AIPD), nommer le représentant dans l'UE, vérifier la situation au Maroc (CNDP).
- Convenir avec la salle pilote du prix de l'option pour ses coachs (c'est elle qui paie, facture en dehors des
  apps).
- Faire relire le questionnaire « Avant ta mesure » (`docs/questionnaire-salles-anovator.md`) par un médecin, ton
  avocat et la salle pilote.

Cette étape ne bloque pas le travail du développeur. Elle bloque seulement la mise en ligne pour les membres : la
politique de confidentialité doit être publiée avant.

### Étape 1 : « Mes mesures » (le membre seul, saisie à la main)

- **Ce que ça apporte** : le membre garde l'historique de ses bilans, avec une courbe.
- **Dans le code** :
  - les nouvelles tables mesures, état des accords et journal des accords ;
  - la page « Mes mesures » : accord, ajout, historique, courbe, suppression, export, « retirer et effacer » ;
  - la page « Avant ta mesure » : les questions de sécurité et de préparation, calculées sur le téléphone, sans
    compte et sans rien envoyer (`docs/questionnaire-salles-anovator.md`) ;
  - le lien avec l'accord santé du profil, et le contrôle des 18 ans ;
  - la carte sur le profil et un lien dans « Mes progrès » ;
  - le masquage iPhone ;
  - les textes dans les 7 langues, avec le test qui vérifie que les 7 langues ont les mêmes clés ;
  - une section dans la politique de confidentialité (7 langues) ;
  - un guide en français pour toi et les salles, `docs/mesures-salles.md`.
- **Testé sans Anovator** : par des tests automatiques. Ils vérifient les bornes des chiffres, qu'il faut l'accord,
  que tout s'efface en une fois, que retirer l'accord santé du profil efface les mesures, que la suppression du compte
  efface tout (le test existant reste vert), et que l'iPhone ne voit rien.
- **Vrai test** : après la migration, tu ajoutes ton propre bilan en production. Tu vérifies que l'app iPhone actuelle
  ne montre rien, et que le site et Android montrent la page.

### Étape 2 : le coach

- **Ce que ça apporte** : le coach voit les mesures des membres qui l'ont accepté, et crée un programme à côté.
- **Dans le code** :
  - la salle partenaire et la liste de ses coachs : dans **Admin → Salles partenaires**, tu crées la salle et tu y
    ajoutes ou retires ses coachs. Seuls ces coachs ont les interrupteurs, la fiche membre et le générateur « pour »
    un membre ;
  - la table des partages, un petit journal des consultations, et la notification « [membre] a partagé ses mesures
    avec toi » (sans chiffres) ;
  - les interrupteurs par coach, et la question posée après l'acceptation d'une invitation ;
  - le blocage d'un coach supprime aussi le partage ;
  - le lien « Mesures partagées » dans la liste des clients du coach ;
  - la fiche membre côté coach ;
  - le générateur qui s'ouvre « pour » un membre, avec ses mesures affichées à côté. Aucun chiffre n'est écrit dans
    le programme.
  - Textes : la politique de confidentialité, où le paragraphe coach dit aujourd'hui que le coach ne voit pas le
    poids ; le texte de l'invitation ; une clause « coach » dans les conditions. Le tout en 7 langues.
- **Testé sans Anovator** : par un tableau de cas, chacun doit répondre « introuvable » :
  - pas de partage ;
  - plus de programme suivi ;
  - plus de formule coach ;
  - coach qui n'est pas, ou plus, dans la salle ;
  - salle en pause ou arrêtée ;
  - coach banni ;
  - coach bloqué ;
  - membre qui a retiré son accord.

  Plus le test qui vérifie que personne ne contourne la « porte ».
- **Vrai test** : toi comme membre, plus un compte coach de test ajouté à une salle de test, avec une formule
  offerte. Tu fais : invitation, partage, consultation, retrait, puis tu vérifies que la page répond « introuvable ».

### Étape 3 : le Coach IA

- **Ce que ça apporte** : le Coach IA adapte ses conseils et ses programmes aux mesures.
- **Dans le code** :
  - la case « Peut recevoir des données de santé » par fournisseur ;
  - le repère « cette conversation a contenu des mesures » ;
  - l'accord à part du membre ;
  - les mesures ajoutées au résumé envoyé au Coach IA, et un nouvel outil « mesures » ;
  - les règles de prudence ;
  - le filtre qui retire les chiffres des alertes et de la mémoire ;
  - les textes d'accord (7 langues), et la section « Le Coach IA » de la politique de confidentialité.
- **Testé sans Anovator** : les tests vérifient que :
  - sans accord, sans fournisseur coché, ou dans un iPhone non validé, aucune mesure ne part ;
  - une conversation marquée ne passe jamais par une clé non cochée, ni pour la réponse ni pour l'analyse ;
  - une alerte qui contient un chiffre de mesure est nettoyée.
- **Vrai test** : avec un fournisseur coché, tu demandes « Que penses-tu de ma dernière mesure ? » et tu vérifies le
  ton : pas de diagnostic, pas de « obèse ». Puis tu retires l'accord et tu vérifies que les mesures ne sont plus
  utilisées.

### Étape 4 : la connexion à Anovator (côté admin seulement)

- **Ce que ça apporte** : tu peux enregistrer une salle et sa clé, et tester la connexion. Les membres ne voient
  encore rien.
- **Dans le code** :
  - la table des salles partenaires ;
  - le chiffrement des clés (le même que pour les clés d'IA, avec son propre secret) ;
  - le client Anovator : envois en POST, rien d'écrit dans les journaux, lecture des grands numéros sans les abîmer ;
  - le « tri » qui ne laisse passer que les chiffres autorisés ;
  - la page Admin → Salles partenaires, avec « Tester » et « Vérifier le format » ;
  - le **faux Anovator**, construit à partir des exemples de leur doc.
- **Testé sans Anovator** : avec le faux Anovator et des exemples tirés de la doc. Les tests vérifient que :
  - le numéro de salle 15241515131515123 reste exact (JavaScript le change en …124 si on ne fait pas attention) ;
  - aucune photo, aucun nom, aucune tension ne peut passer le tri ;
  - un moins de 18 ans est refusé ;
  - les erreurs d'Anovator sont gérées ;
  - le faux Anovator est refusé en production.
- **Pour le vrai test, il faut** :
  - les réponses d'Anovator (adresse exacte, envoi en POST, format des numéros) ;
  - la clé de la salle pilote (accord signé) ou une salle de test fournie par Anovator ;
  - ta propre mesure faite à la salle.

  Toi, en production, tu cliques « Tester » puis « Vérifier le format », et tu compares avec ton bilan papier.

### Étape 5 : l'import automatique par QR code (salles volontaires)

- **Ce que ça apporte** : la mesure arrive toute seule, le membre n'a qu'à confirmer.
- **Dans le code** :
  - les tables « liaison membre-salle » et « mesure à confirmer », plus deux notifications : « mesure à confirmer »
    (membre) et « ce n'est pas moi » (équipe) ;
  - « Relier ma salle », le QR code, « Changer de code » et « Délier ma salle » ;
  - la confirmation sans chiffres ;
  - l'adresse secrète qu'Anovator appelle (la « sonnette ») ;
  - une vérification chaque nuit, et le bouton « Récupérer ma mesure » ;
  - le kit pour la salle.
- **Deux façons de faire, selon la réponse d'Anovator :**
  - **Plan A**, si Anovator confirme que le champ « id » du QR fixe le numéro de la mesure. Chaque QR sert une seule
    fois et vaut 2 heures. SahaFit connaît donc à l'avance le numéro de la mesure et va chercher exactement celle-là.
    On ne lit jamais les mesures des autres clients de la salle. C'est le meilleur cas.
  - **Plan B**, sinon. Le QR contient un numéro secret, propre au membre et à cette salle. SahaFit relit les nouvelles
    mesures de la salle et jette tout de suite, en mémoire, sans rien écrire, celles qui ne portent pas un numéro
    SahaFit.
- **Testé sans Anovator** : avec le faux Anovator. Un bouton « Simuler une mesure », qui n'existe pas en production,
  crée une fausse mesure pour le QR d'un membre de test. On vérifie ensuite que :
  - la mesure suit tout le parcours : sonnette, « à confirmer », « Oui », enregistrée ;
  - les mesures des autres clients ne laissent aucune trace ;
  - une mauvaise adresse secrète est refusée ;
  - un moins de 18 ans ou une mesure faite avant la liaison est ignoré ;
  - « Ce n'est pas moi » change le code.
- **Pour le vrai test, il faut** :
  - les réponses d'Anovator (les clients ordinaires peuvent-ils encore se mesurer ? contenu du QR ? fonctionnement de
    la sonnette ?) ;
  - l'accord signé avec la salle ;
  - l'appareil réglé et remis à zéro par la salle ;
  - la sonnette configurée par Anovator vers l'adresse SahaFit ;
  - les secrets ajoutés dans Vercel ;
  - toi et un volontaire mesurés avec vos QR codes.

  Ensuite on compare avec le bilan papier, et on vérifie qu'aucun autre client de la salle n'a laissé de trace.

### Étape 6 : des programmes plus malins

- **Ce que ça apporte** :
  - la répartition gauche/droite des bras et des jambes (appareils à 8 électrodes) ;
  - des **suggestions** dans le générateur, par exemple « équilibrer gauche et droite » ou « renforcer le bas du
    corps ».

  Le coach ou le membre choisit : rien n'est appliqué tout seul. On ne suggère jamais « perdre du poids » à partir des
  seules mesures.
- **Dans le code** : une fonction de suggestions, un nouveau réglage « accent » dans le générateur, et des variantes
  d'exercices sur un côté à la fois (fente bulgare, rowing à un bras…).
- **Testé sans Anovator** : avec des mesures d'exemple. Les programmes générés ne contiennent jamais de chiffres.

### Plus tard, seulement si tu le décides

- Une page pour le responsable de salle, avec seulement le nombre de membres reliés.
- Les tests d'équilibre et d'agilité.
- Le Chef IA qui utilise le métabolisme de base.
- Un bouton « demander ses mesures » pour le coach.
- Les signes vitaux comme simple alerte « parle à un médecin avant l'effort intense », après accord de ton avocat.

### L'iPhone

- Les étapes 1 à 3 restent cachées dans l'app iPhone jusqu'à la version **N** validée par Apple.
- L'étape 5 a son propre réglage, qui peut être la même version.
- Pour la vérification d'Apple :
  - des notes qui décrivent la fonction ;
  - un compte de démonstration avec des mesures déjà saisies ;
  - la ligne « Santé » de `docs/app-store.md` mise à jour (composition corporelle).
- Pas besoin d'accès à l'appareil photo : le QR code est **montré** par le téléphone, pas scanné.

---

## 6. Tes décisions (avec mon conseil)

1. **Commencer par la saisie à la main ?**
   - Options : oui, puis l'import ; ou attendre l'import automatique.
   - **Mon conseil : oui.** Ça marche ce mois-ci avec toutes les salles, sans Anovator ni contrat, et tout ce qui est
     construit resservira pour l'import.
2. **Quand demander le partage avec le coach et le Coach IA ?**
   - Options : juste après la première mesure, sur un écran avec deux interrupteurs éteints ; ou seulement depuis la
     page « Qui voit mes mesures ».
   - **Mon conseil : juste après, et aussi sur la page.** C'est fluide pour le membre et c'est légal. « Tout le monde
     voit tout automatiquement » n'est pas possible : il faut un oui pour chaque personne.
3. **Quels chiffres garder ?**
   - Options : la composition corporelle seulement ; ou aussi la tension, l'oxygène et la posture.
   - **Mon conseil : la composition seulement.** C'est assez pour les programmes. Le reste est presque médical,
     attire l'attention d'Apple et demande beaucoup plus de travail juridique.
4. **Import automatique : pour quelles salles ?**
   - Options : seulement les salles qui acceptent de régler leur appareil (après confirmation d'Anovator), les autres
     continuant la saisie ; ou toutes les salles, en retrouvant les gens par nom, téléphone ou e-mail.
   - **Mon conseil : la première option.** Retrouver par nom, téléphone ou e-mail peut mettre les mesures d'une
     personne chez une autre. C'est une fuite de données de santé qu'il faudrait déclarer.
5. **Quelle clé Anovator ?**
   - Options : une clé par salle ; ou une seule clé « groupe » SahaFit.
   - **Mon conseil : une clé par salle.** Si une clé fuit, une seule salle est touchée, et chaque salle peut couper
     l'accès elle-même.
6. **Qui paie ?**
   - **Décidé le 2 novembre 2026** : seuls les coachs de la salle partenaire ont l'option, et **c'est la salle qui la
     paie**. Pour le membre, « Mes mesures » et le partage restent gratuits : Apple interdit de lier une fonction
     payante au partage de données, et un côté membre gratuit donne envie aux salles de recommander SahaFit. La
     facture des salles se fait en dehors des apps, pour ne jamais parler de paiement web dans l'app iPhone.
7. **Quels fournisseurs d'IA peuvent recevoir les mesures ?**
   - Options : seulement ceux que tu coches ; ou tous.
   - **Mon conseil : seulement ceux que tu coches.** Coche-les après avoir vérifié leur contrat de protection des
     données, qu'ils n'entraînent pas leurs modèles avec, et où ils sont hébergés. Pas de fournisseur hébergé en Chine,
     pas d'offre gratuite.
8. **Dans quel pays est la salle pilote ?**
   - Options : France ou autre pays de l'UE ; Maroc ; les deux.
   - **Mon conseil : un seul pays pour commencer, choisi avec ton avocat.** Le pays décide de la loi qui s'applique.
     Au Maroc, les données de santé demandent une autorisation de la CNDP avant de commencer.
9. **Quelle version iPhone montre la fonction ?**
   - Options : la prochaine version envoyée à Apple après l'étape 3 ; ou attendre que plusieurs salles soient en route.
   - **Mon conseil : la prochaine version après l'étape 3**, avec un compte de démonstration qui a déjà des mesures. La
     personne d'Apple qui vérifie n'a pas d'appareil Anovator.

**Choix déjà faits, sauf si tu dis autrement :**

- seuls les coachs de la salle partenaire voient les mesures (avec l'accord du membre), et la salle paie cette
  option ;
- l'admin ne voit jamais les valeurs ;
- retirer l'accord efface les mesures ;
- une mesure de salle ne remplace pas toute seule le poids du profil (un bouton permet de le faire) ;
- la salle ne reçoit rien en retour.

---

## 7. La sécurité, en mots simples

- **Les clés Anovator** :
  - elles sont enregistrées chiffrées, avec un secret qui n'existe que dans Vercel ;
  - SahaFit ne demande et ne garde jamais le mot de passe d'une salle ;
  - les clés partent toujours dans le corps de la demande, jamais dans une adresse, et ne sont jamais écrites dans les
    journaux.
- **La sonnette d'Anovator** : une adresse secrète, longue et aléatoire, qu'on peut changer. On ne croit pas ce
  qu'elle reçoit : on relit chaque mesure chez Anovator avec la clé de la salle. Elle répond toujours la même chose,
  pour ne pas révéler qui est membre.
- **Les autres clients de la salle** : leurs données sont jetées en mémoire avant toute écriture et tout journal.
- **Le QR code** : il contient seulement un numéro secret, plus l'âge, le sexe et éventuellement la taille. Pas de
  nom, pas de téléphone. Si quelqu'un le copie, il peut seulement **ajouter** une mesure, que le membre refusera avec
  « Ce n'est pas moi ».
- **Rien de chiffré ni de détaillé dans les notifications, e-mails, statistiques ou partages** : seulement des noms et
  des dates.
- **Les rapports et photos d'Anovator** s'ouvrent avec leur seul numéro. On ne garde, n'affiche et ne lie jamais ces
  numéros.
- **Le faux Anovator** ne fonctionne jamais en production. Le développeur ne touche jamais aux vraies données.

---

## 8. Questions à envoyer à Anovator (en anglais, prêtes à copier)

**Accounts and keys**

1. Can each partner gym generate its own store-scoped API key from its own admin site, ideally read-only (no
   startExam or cancelExam)? Please send the single-store "Anovator Health Data API Document" mentioned at the end of
   the Group document.
2. Does an apiKey expire? Does generating a new one revoke the previous one? Can the gym revoke it at any time?
3. Do all endpoints accept POST with an application/x-www-form-urlencoded body, so the key never appears in a URL?
   Must "+" in the key be percent-encoded? Which base URL is correct:
   https://www.anovator.com/open/OpenAPI!<method>.m or https://www.anovator.com/OpenAPI!<method>.msg?
4. Is the admin site available over HTTPS only (your guide links http://www.anovator.com/admin/)? Does it offer
   two-factor authentication and read-only or API-only sub-accounts?
5. What are the rate limits per key, the maximum pageSize for getExams, and is pageIndex 0-based? Which HTTP status
   codes do errors use, and what is the complete list of CODE values for each endpoint?

**QR code ("Machine scan mode")**

6. After a device is switched to Machine scan mode and factory-reset, can the gym still measure walk-in customers
   without a QR code? What does the reset erase (exams not yet uploaded, settings, Wi-Fi, store login)? Can the device
   be switched back? Which models and firmware support it (P5, A5, M3, M1, M0, T1, T2)?
7. The QR "id" field is described as "the unique ID of the physical test record". If we put our own random id there,
   is the exam created with exactly that id, so that we can then call getExamById with it? What format and length are
   allowed, what happens if that id was already used, and what happens if the same QR code is scanned twice?
8. May the QR code contain only customerId, age, sex and height, without name or phone? What does the device show on
   screen? What is the maximum payload size? Which customerId format and length do you accept, is it unique per store
   or across your platform, and what happens if it already exists?
9. Is customerId returned by getExams and in the callback, not only by getExamById? What is the difference between
   userId and customerId? Can getExams and getExamsCount filter by customerId?

**Callback (push)**

10. Please send the full callback specification: HTTP method, Content-Type, exact payload (full record or only ids),
    one or several exams per request, character encoding, the response you expect, timeout, retries, and whether
    missed callbacks can be replayed.
11. Can the callback be signed (for example HMAC-SHA256 of the body with a shared secret in a header) or carry a fixed
    header we provide? From which IP addresses is it sent?
12. Is the callback set per store or per group account? Can it be limited to exams that carry a customerId? How do we
    change or rotate the callback URL, and how long does that take?
13. Is the callback also sent when an exam is modified or deleted? Does getExams return deleted records
    (isDeleted = "y")?

**Data format**

14. Are all ids (exam, store, user, customer, device) always returned as JSON strings? Your examples show gymId as a
    bare number (15241515131515123), as a numeric string and as "gym…". Which exact gymId format must we send back?
15. In which time zone are timeStart and timeEnd read? Which field do they filter (gmtCreate or gmtModify)? Are the
    bounds inclusive? Is gmtCreate set by the device clock or by your server, and can an offline device upload an exam
    later with an older gmtCreate?
16. Please confirm the units of weight, muscle (the document says "muscle rate": % or kg?), bone, protein, water,
    subFat, inFat (a visceral fat level?), bmr, wc (waist-to-hip ratio?) and the segment muscle and fat values; the
    meaning of the segmentMap rates and of the "standard" ranges (fewest to most, age 0); and whether imperial units
    are ever returned by the API.
17. Are exams of people under 18 (K2 device, growth tables) flagged, and can they be excluded by a filter?
18. Do the P5 and M0 analyzers sold today use this same API and the same fields?

**Privacy and security**

19. Can body photos and pose data be switched off for a store, or left out of API responses and callbacks? Is there
    any access control on FileAction!loadFile.msg?
20. The report pages (body/mobile8.0.html?id= and report/index.html?id=) open with the exam id alone. Are exam ids
    sequential? Can a store disable public report links or require a token?
21. Where are exam data and photos hosted (country, provider)? Do you offer EU hosting? Will you sign a GDPR Data
    Processing Agreement with the EU Standard Contractual Clauses? Do you use customer data for your own purposes, and
    which sub-processors do you use?
22. Do your API terms allow a third-party app such as SahaFit to read a store's data with the store's written
    agreement? How does a store revoke that access?
23. Are your analyzers CE-marked medical devices or wellness products?
24. Can you provide a test store and device, or a sandbox key with fake exams, for our development?

**Safety and measurement preparation**

25. Please send the safety section of the instructions for use of each model (P5, A5, M3, M1, M0, T1, T2):
    contraindications (implanted or worn electronic medical devices, cardiac arrhythmia, pregnancy, metal implants,
    skin conditions), electrode material (metal allergy), measurement preparation (food, drinks, alcohol, exercise,
    shower or sauna, timing), the body-mass-index range for which results are reliable, minimum age, how long the
    person must stand on the device, whether there is an athlete mode, whether a weight-only mode exists that passes
    no current through the body (including through the hand electrodes), whether the device measures height itself,
    and the precautions for the blood-pressure, vital-capacity, balance and agility tests.

---

## 9. La liste juridique

*C'est une liste de travail pour toi et ton avocat, pas un avis juridique.*

### Ce que fait le développeur

- [ ] Des accords séparés :
  - garder les mesures ;
  - partager avec **chaque** coach ;
  - Coach IA ;
  - relier **chaque** salle.

  Rien de coché d'avance, des boutons « J'accepte » et « Pas maintenant », et un refus ne fait rien perdre d'autre.
- [ ] Une preuve de chaque accord : quoi, quelle version du texte, quelle langue, quand, et quand il a été retiré.
- [ ] Retirer est aussi simple que donner, avec un effet immédiat. L'accord santé du profil reste l'interrupteur
      général.
- [ ] Le tri des chiffres autorisés : jamais de photos, posture, signes vitaux, vue, ni d'identité venant d'Anovator.
      Les moins de 18 ans sont refusés des deux côtés.
- [ ] Les données sont effacées quand l'accord est retiré, et quand le compte est supprimé (le test existant de
      suppression de compte reste vert). Le membre peut télécharger ses mesures.
- [ ] Le coach n'a accès qu'avec son accord et une relation en cours. L'admin ne voit jamais les valeurs. La salle ne
      reçoit rien.
- [ ] Le Coach IA :
  - seulement les fournisseurs cochés, y compris pour l'historique et l'analyse ;
  - des règles de prudence ;
  - aucun chiffre dans les alertes ni dans la mémoire ;
  - jamais le nom du fournisseur.
- [ ] Aucune mesure dans les statistiques, les publicités, les e-mails marketing ou le ciblage des offres. Rien dans
      Santé (HealthKit) ni dans iCloud.
- [ ] « Estimation de l'appareil, pas un avis médical » partout. Jamais « diagnostic », « détecte », « obésité » ni
      « âge corporel ».
- [ ] Un journal des consultations (qui a vu, quand), visible par le membre.
- [ ] Les brouillons de la politique de confidentialité, des conditions et des textes d'accord, en 7 langues, pour
      relecture par ton avocat.
- [ ] Le masquage iPhone, les notes pour Apple et la mise à jour de la ligne « Santé » de `docs/app-store.md`.

### Ce que tu fais, avec ton avocat et les partenaires

- [ ] **Les rôles** : la salle est responsable de la mesure (Anovator travaille pour elle). SahaFit est responsable de
      la copie que le membre choisit d'importer. Les fournisseurs d'IA travaillent pour SahaFit.
- [ ] **L'analyse d'impact (AIPD)** avant l'étape 1 (données de santé et IA), complétée avant l'étape 5.
- [ ] **Le registre des traitements.**
- [ ] **Un représentant dans l'UE** (article 27 du RGPD). C'est sans doute déjà nécessaire aujourd'hui. Et la question
      d'un délégué à la protection des données.
- [ ] **Le Maroc** : savoir si SahaFit est concerné par la loi 09-08. Si oui, il faut l'autorisation de la CNDP pour
      les données de santé et pour les envois à l'étranger avant de commencer. Vérifier aussi que chaque salle
      marocaine a la sienne.
- [ ] **L'accord avec chaque salle** (avant l'étape 5). Il couvre :
  - les rôles ;
  - seulement les membres qui ont relié leur compte ;
  - jamais d'obligation de relier pour être client de la salle ;
  - pas de mineurs ;
  - la remise de la clé, jamais du mot de passe ;
  - les incidents signalés sous 48 h ;
  - les demandes des personnes ;
  - la fin du partenariat ;
  - les coachs salariés, qui n'extraient rien pour la salle ;
  - les clauses types de l'UE si la salle est dans l'UE.
- [ ] **Anovator** : leurs conditions autorisent-elles l'intégration ? Où sont hébergées les données ? Faut-il un
      contrat de protection des données avec clauses types et une analyse des transferts ? Ton avocat décide si le
      contenu du QR code compte comme un envoi de SahaFit vers la Chine.
- [ ] **Les contrats des fournisseurs d'IA** à vérifier avant de cocher une clé.
- [ ] **Les transferts déjà en place** : Software4u est-il inscrit au Data Privacy Framework ? Sinon, des clauses
      types avec Vercel, Neon et les fournisseurs d'IA.
- [ ] **Les textes** : relire et valider les textes d'accord, la politique de confidentialité et les conditions (dont
      la clause coach), puis prévenir les membres du changement, comme la politique le promet.
- [ ] **Une procédure en cas de fuite** : CNIL ou CNDP sous 72 h, puis les membres. Une mesure attribuée à la mauvaise
      personne compte comme une fuite.
- [ ] **Bien-être, pas médical** : demander à Anovator si ses appareils sont des dispositifs médicaux marqués CE.
- [ ] **Si tu as des membres aux États-Unis** : la règle FTC sur les fuites de données de santé et la loi « My Health
      My Data » de l'État de Washington.

---

## 10. Les risques, et ce qui les limite

- **Une mesure chez la mauvaise personne** : le numéro secret du QR, la confirmation sans chiffres, « Ce n'est pas
  moi », rien d'importé d'avant la liaison, et jamais de recherche par nom, téléphone, e-mail ou numéro de rapport.
- **Trop de données lues** (tous les clients de la salle) : le plan A du QR à usage unique, sinon tout est jeté en
  mémoire avant écriture. On demande aussi à Anovator un filtre par numéro client.
- **Une clé qui fuit** : une clé par salle, chiffrée, jamais dans une adresse ni dans un journal, qu'on peut changer
  ou couper.
- **Une fausse « sonnette »** : on relit toujours chez Anovator avant d'enregistrer.
- **Un coach qui voit trop** : un accord par coach, vérifié à chaque lecture avec la relation, la formule, le blocage
  et le bannissement.
- **Les chiffres qui partent vers une IA non vérifiée, ou chez le coach par une alerte** : les fournisseurs cochés
  seulement (historique et analyse compris), et le filtre sur les alertes et la mémoire.
- **Une dérive médicale ou un mal-être lié au corps** : pas de signes vitaux, pas de score ni d'étiquette, un ton
  neutre, et des règles de prudence pour le Coach IA.
- **Un appareil de salle « cassé » par le changement de mode** : uniquement après confirmation d'Anovator, et
  seulement dans les salles volontaires. Les autres continuent la saisie.
- **La fonction visible dans l'iPhone avant la validation d'Apple** : un seul réglage de masquage, utilisé partout.
- **Une doc Anovator floue** (traduction automatique, unités, fuseau horaire) : une lecture souple, des bornes de
  vraisemblance, des fenêtres de temps qui se chevauchent, et ta propre mesure pour vérifier.
- **La loi** : chaque étape a ses prérequis juridiques (point 9), à régler avant de la mettre en ligne.

---

## 11. Annexe pour le développeur

### Fichiers et dossiers

- `src/features/body-measurements/`, avec les sous-dossiers :
  - `model/` : schémas, versions des textes, champs autorisés, suggestions, `ios-gate.ts` ;
  - `server/` : `access.server.ts` (la seule porte), `measurements.server.ts` ;
  - `actions/` ;
  - `ui/` ;
  - `i18n/`, avec 7 fichiers et un test de parité.
- `src/features/partner-gyms/`, avec les sous-dossiers :
  - `server/` : `anovator-client.server.ts`, avec un transport « http » ou « fake » ;
  - `model/` : `anovator-json.ts` (lecture des grands numéros), `anovator-exam.ts` (schéma zod souple),
    `exam-to-measurement.ts` (le tri) ;
  - `fixtures/`, tirées de la doc ;
  - les pages admin.
- `src/shared/lib/crypto/secret-box.server.ts` : `key-crypto.server.ts` rendu générique, avec le nom de la clé dérivée
  en paramètre. Les clés d'IA gardent « ai-provider-keys » ; un test vérifie qu'une ancienne valeur chiffrée se lit
  toujours.
- Les routes :
  - `app/[locale]/(app)/profile/measurements/` ;
  - `app/[locale]/(app)/coach/clients/[memberId]/` ;
  - `app/[locale]/(admin)/admin/partner-gyms/` ;
  - `app/api/partners/anovator/callback/[token]/route.ts` ;
  - `app/api/partners/anovator/sync/route.ts` ;
  - `/api/measurements/export`.
- Un nouveau `vercel.json` avec une tâche quotidienne.

### Modèles Prisma (une migration par étape, toutes les clés étrangères en `ALTER TABLE … ADD CONSTRAINT`)

- **Étape 1** :
  - `BodyMeasurement` : utilisateur en cascade ; `source` manual|anovator ; `measuredAt` ; les valeurs autorisées,
    nullable, dont `muscleKg` et `musclePct` ; `segments` en Json pour l'étape 6.
  - `BodyDataConsent` : une ligne par membre, avec `keepAt`, `keepVersion`, `aiAt` et `aiVersion`.
  - `ConsentEvent` : ajout seulement, avec purpose, action, version, locale, coachId (cascade) et at.
- **Étape 2** :
  - `PartnerGym`, créée ici sans rien d'Anovator : nom, pays, statut draft|active|paused|ended (jamais supprimée).
  - `PartnerGymCoach` : salle en RESTRICT, coach en cascade, unique sur le couple, avec `addedAt`. La « porte »
    (`access.server.ts`) exige ce lien, sur une salle `active`, en plus du partage.
  - `MeasurementShare` : membre et coach, tous deux en cascade, unique sur le couple, avec `lastViewedAt`.
  - `MeasurementAccessLog` : membre et lecteur en cascade, action, et un `dedupeKey` unique (une ligne par jour).
  - La valeur `measurements_shared` dans `NotificationKind`.
- **Étape 3** :
  - `AiProviderKey.healthData`, faux par défaut ;
  - `AiConversation.bodyData`, faux par défaut ;
  - `withProviders` reçoit `need.healthData` ; la clé de secours (`id` null) n'est jamais autorisée.
- **Étape 4** :
  - `PartnerGym` reçoit `anovatorGymId` en texte et unique, la clé chiffrée et son indice, les dates d'accord, de
    test et de synchronisation.
  - `BodyMeasurement.partnerGymId` (RESTRICT) et `externalKey` : empreinte HMAC, unique.
  - `ConsentEvent.partnerGymId` (RESTRICT).
- **Étape 5** :
  - `GymLink` : membre en cascade, salle en RESTRICT ; `customerId` aléatoire de 128 bits, unique ; `consentVersion` ;
    `measuredAfter` ; `deviceSex` ; des compteurs pour limiter les demandes ; `pendingExamId` et son expiration
    (plan A seulement).
  - `GymExamCandidate` : membre en cascade ; `externalKey` unique ; `examRefCipher` effacé à la réponse ;
    `measuredAt` ; `status` ; `expiresAt`.
  - Les valeurs `measurement_to_confirm` et `measurement_disputed` dans `NotificationKind`.
- Les clés vers `partner_gyms` sont autorisées par le test de suppression de compte, parce que cette table ne
  disparaît pas avec un utilisateur.

### Variables d'environnement (`src/env.ts`, toutes facultatives : sans elles, la partie Anovator est éteinte)

- `ANOVATOR_KEYS_SECRET` (32 caractères au moins)
- `ANOVATOR_CALLBACK_TOKEN` et `ANOVATOR_CALLBACK_TOKEN_PREVIOUS`
- `ANOVATOR_API_BASE` : `fake` est refusé quand `VERCEL_ENV=production`
- `CRON_SECRET`
