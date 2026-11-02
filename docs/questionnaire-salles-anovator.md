# Questionnaire avant une mesure Anovator : les questions

*Pour toi, en mots simples. Brouillon du 2 novembre 2026, relu sous trois angles (sécurité de la mesure, pas d'avis
médical, données de santé). Il complète le plan `docs/plan-salles-anovator.md`. Rien n'est encore dans le code : ce
sont les questions à faire valider avant de construire la page.*

---

## Comment lire ce document

- Le texte **entre « »** est celui que le membre lit à l'écran, en français, avec « tu ». Il sera ensuite traduit
  dans les 7 langues, avec les mêmes clés et les mêmes `{repères}` (par exemple `{coach}`, `{gym}`, `{age}`).
- Les lignes **« Pour toi : »** sont des explications pour toi et le développeur. Le membre ne les voit pas.
- Les marques **[À valider : …]** montrent ce que quelqu'un doit confirmer avant la mise en ligne :
  - **Anovator** : leur notice (je ne l'ai pas trouvée en ligne) ;
  - **salle** : la salle pilote (son matériel, ses habitudes, ses règles) ;
  - **médecin** : un médecin relit les questions de santé ;
  - **avocat** : ton avocat (données de santé, textes d'accord).
- **Important** : la notice d'Anovator n'a pas été trouvée. Les règles de sécurité viennent des notices d'autres
  fabricants d'appareils du même type (Tanita, InBody, seca) et des recommandations européennes de nutrition clinique
  (ESPEN). Avant la mise en ligne, il faut les comparer à la notice d'Anovator (question 25 à Anovator, en
  annexe A).

---

## Le parcours en bref

| Partie | Quand on la pose | Durée pour le membre |
|---|---|---|
| 1. Ce que l'appareil doit savoir | Une fois, avant la première mesure. Ensuite, on montre seulement ce qui est déjà rempli. | 30 secondes |
| 2. La mesure est-elle possible pour toi ? | **Avant chaque mesure** (une grossesse ou une plaie peuvent arriver entre deux mesures) | 1 minute |
| 3. Pour une mesure fiable | **Avant chaque mesure** | 30 secondes |
| 4. Avant de faire plus de sport | Le jour de la première mesure (juste après la mesure, avant la séance), puis tous les 12 mois, ou quand ta santé change | 1 minute |
| 5. Pour ton programme | Une fois (presque tout est déjà rempli), puis quand quelque chose change | 2 minutes |
| 6. Tes accords | Une fois chacun, au bon moment ; modifiables à tout moment | quelques secondes chacun |

**Où on les trouve.** Une page « **Avant ta mesure** » :

- elle s'ouvre depuis le QR code de l'affiche de la salle et depuis « Mes mesures » ;
- elle marche **sans compte** et tout se calcule **sur le téléphone** : les réponses des parties 2, 3 et 4 ne partent
  jamais chez SahaFit. Seule exception, et seulement si le membre la coche lui-même en ajoutant sa mesure : la note
  « conditions différentes » (partie 3) ;
- en haut : « **Proposé par {gym} avec SahaFit.** » **[À valider : avocat]** (qui est responsable de ce
  questionnaire : la salle, SahaFit, ou les deux).

**Dans l'ordre, le jour de la première mesure (saisie à la main, étape 1 du plan)** :

1. parties 1, 2 et 3 ;
2. la mesure à la salle ;
3. la partie 4, juste après la mesure et **avant la séance** qui suit souvent (c'est elle qui parle de l'effort) ;
4. l'accord 6.1, puis le membre recopie ses chiffres ;
5. les accords 6.2 et 6.3 (« Qui peut voir tes mesures ? ») ;
6. la partie 5, avant le premier programme.

Les fois suivantes : seulement les parties 2 et 3 (et la partie 4 si elle a plus de 12 mois).

Pour toi : cette page fait partie de l'étape 1 du plan.

**Plus tard, avec l'import automatique (étape 5 du plan)** : l'accord 6.4 une fois, puis à chaque mesure les
parties 1 (vérification), 2 et 3. Le QR code ne s'affiche **qu'après** l'écran vert de la partie 2.

**Phrase en haut de la page** : « Ce questionnaire ne remplace pas un avis médical. »

---

## Partie 1. Ce que l'appareil doit savoir

« Pour faire son calcul, l'appareil a besoin de ton âge, de ton sexe et de ta taille. Il te pèse lui-même. »

Pour toi : SahaFit a déjà ces informations dans le profil sportif (avec l'accord santé du profil). On ne les redemande
pas : on les montre, et le membre confirme ou corrige. Sans l'accord santé, SahaFit demande seulement « 18 ans ou
plus ? » et le membre donne son âge, son sexe et sa taille directement sur l'appareil (ou au personnel).

### 1.1 Ton âge

- **Pré-rempli** depuis l'année de naissance du profil (`birthYear`).
- « Âge : {age} ans (d'après ton année de naissance). »
- Réponses : **[C'est bien ça]** **[Corriger]** (« Corriger » ouvre le profil).
- **Si le profil donne moins de 18 ans** : « Les mesures corporelles dans SahaFit sont réservées aux adultes (18 ans
  et plus). » Le questionnaire s'arrête là.
- **Si l'année de naissance donne tout juste 18 ans** : « Confirme : j'ai bien 18 ans ou plus. » **[Oui]** **[Non]**.
  « Non » : même message que ci-dessus.
- **S'il n'y a pas d'année de naissance** : « As-tu 18 ans ou plus ? » **[Oui]** **[Non]**. « Oui » : « Tu donneras
  ton âge directement à l'appareil. » « Non » : même message que ci-dessus.

Pour toi : la salle peut mesurer des mineurs avec ses propres règles, mais SahaFit ne garde jamais leurs mesures
(plan, point 4).

### 1.1 bis Ton anniversaire (seulement pour l'import par QR code)

- « Ton anniversaire est-il déjà passé cette année ? » **[Oui]** **[Non]**
- Pour toi : l'année de naissance donne l'âge à un an près. Cette réponse donne l'âge exact envoyé à l'appareil dans
  le QR code. Elle n'est pas gardée.

### 1.2 Ton sexe, pour la formule de l'appareil

- **Pré-rempli** depuis le profil (`sex`).
- **Si le profil dit « Homme » ou « Femme »** : « L'appareil utilisera la formule « {sex} », comme dans ton profil. »
  **[C'est bien ça]** **[Modifier]**
- **Si le profil dit « Autre »** : « L'appareil ne connaît que deux formules de calcul : « homme » et « femme ».
  Laquelle veux-tu qu'il utilise pour toi ? » **[Formule homme]** **[Formule femme]**
  Puis : « Garde le même choix à chaque mesure pour pouvoir comparer. Tu peux le changer quand tu veux. »
- **Si le profil est vide** : « Tu le choisiras directement sur l'appareil. »

Pour toi : le choix « formule » n'est gardé que pour l'import par QR code (`GymLink.deviceSex` dans le plan). Il ne
change pas le profil.

### 1.3 Ta taille

- **Pré-remplie** depuis le profil (`heightCm`), **seulement comme point de départ**.
- « Taille : {height} cm (d'après ton profil). Pour une mesure juste, demande au personnel de te mesurer pieds nus le
  jour de ta première mesure, puis corrige ici si besoin. » **[C'est bien ça]** **[Corriger]**
- **Si le profil est vide** : « Tu donneras ta taille à l'appareil ou au personnel. »

Pour toi : les recommandations européennes (ESPEN) disent qu'une taille donnée de mémoire n'est pas fiable pour ce
calcul : la salle doit la mesurer. La correction met à jour le profil (accord santé nécessaire).
**[À valider : salle et Anovator]** l'appareil mesure-t-il la taille lui-même ? La salle a-t-elle une toise ?

### 1.4 Ton poids

- Rien à demander : « Pas besoin de donner ton poids : l'appareil te pèse. »

### 1.5 Entraînement très intense (seulement si l'appareil a un réglage « sportif »)

- « T'entraînes-tu de façon intense environ 12 heures par semaine ou plus (sport de haut niveau, culturisme) ? »
  **[Oui]** **[Non]**
- **Si Oui** : « Dis-le au personnel : l'appareil a un réglage « sportif » qui adapte le calcul. »
- Pour toi : seul Tanita parle d'un tel réglage. Le profil ne peut pas servir ici : « Séances par semaine » compte des
  séances, pas des heures. Réponse non gardée. **[À valider : Anovator]** ce réglage existe-t-il ? Sinon, on retire
  la question.

---

## Partie 2. La mesure est-elle possible pour toi aujourd'hui ?

« L'appareil fait passer dans ton corps un courant électrique très faible pour estimer sa composition (graisse,
muscle, eau). Certaines situations empêchent la mesure ou la rendent fausse. Réponds honnêtement : c'est pour ta
sécurité. Tes réponses restent sur ton téléphone : SahaFit ne les reçoit pas et ne les garde pas. »

### 2A. Les situations qui empêchent la mesure

Pour toi : une réponse est obligatoire pour chaque question (**Oui**, **Non**, ou **Je ne sais pas** quand c'est
proposé), sans rien de pré-coché. Chaque « Oui » affiche son propre conseil au membre. L'écran à montrer au personnel
est ensuite **le même quelle que soit la raison** (voir « Résultat de la partie 2A »), pour que le personnel
n'apprenne pas laquelle.

#### 2.1 Appareil médical électronique

- « As-tu un appareil médical électronique dans ton corps ou sur toi ? Par exemple :
  - dans ton corps : stimulateur cardiaque (pacemaker), défibrillateur implanté, neurostimulateur, implant cochléaire
    (pour l'audition) ;
  - sur toi : pompe à insuline, capteur de glucose sous la peau, holter (enregistreur du cœur porté sur toi) ou
    autre appareil médical relié à ton corps. »
- Réponses : **[Oui]** **[Non]**
- **Si Oui** : « Ne fais pas la mesure de composition : le courant de l'appareil pourrait perturber ton appareil
  médical. Parles-en au personnel de la salle, et demande à ton médecin quelles mesures sont possibles pour toi. »
  Puis, si l'appareil le permet, la phrase « pesée simple » (plus bas).
- Pour toi : **sûr** pour le stimulateur cardiaque et le défibrillateur (tous les fabricants l'interdisent). Pour les
  autres appareils, les fabricants disent « implant médical électronique » en général ; seca cite le capteur de
  glucose et les pompes, et aussi les « prothèses actives » (une prothèse avec un moteur ou une électronique) : elles
  entrent dans « autre appareil médical ». J'ai ajouté le neurostimulateur et l'implant cochléaire par prudence :
  aucune source ne les cite. **[À valider : Anovator et médecin]**

#### 2.1 bis Le rythme du cœur

- « Un médecin t'a-t-il dit que ton cœur bat de façon irrégulière (trouble du rythme, arythmie, fibrillation) ? »
- Réponses : **[Oui]** **[Non]**
- **Si Oui** : « Fais la mesure de composition seulement si ton médecin est d'accord. Parles-en au personnel de la
  salle. » Puis, si l'appareil le permet, la phrase « pesée simple ».
- Pour toi : un seul fabricant le dit (seca, page d'aide officielle) : « Cardiac
  arrhythmia » fait partie des cas où la mesure se fait « seulement après avis du médecin », comme la grossesse.
  Tanita et InBody n'en parlent pas. J'ai pris la règle prudente. **[À valider : Anovator et médecin]** si le médecin
  et Anovator disent que ce n'est pas utile, on retire la question.

#### 2.2 Grossesse

- « Es-tu enceinte, ou est-ce possible ? »
- Réponses : **[Oui]** **[Non]** **[Ça ne me concerne pas]** (« Ça ne me concerne pas » compte comme « Non »).
- **Si Oui** : « La mesure de composition n'est pas conseillée pendant la grossesse. Après ta grossesse, demande à
  ton médecin ou à ta sage-femme quand tu peux la reprendre. » Puis, si l'appareil le permet, la phrase « pesée
  simple ».
- Pour toi : les fabricants **ne sont pas d'accord entre eux** (InBody le déconseille ; la balance Tanita grand public
  dit « poids seulement » ; seca dit « seulement après avis du médecin » ; l'appareil professionnel Tanita parle
  seulement d'un résultat moins fiable). J'ai pris la règle la plus prudente. La question est posée à tout le monde :
  c'est plus simple, et le profil peut être vide ou dire « Autre ». **[À valider : Anovator et médecin]**

#### 2.3 Peau des mains ou des pieds

- « As-tu une plaie, une coupure, une irritation, une inflammation ou une infection de la peau (par exemple une
  mycose ou une verrue) sur les mains ou sous les pieds ? »
- Réponses : **[Oui]** **[Non]**
- **Si Oui** : « Une plaie, une irritation ou une inflammation : pas de mesure aujourd'hui, car tes mains et tes pieds
  touchent les plaques de l'appareil. Reviens quand ta peau est guérie. Une mycose ou une verrue : elles peuvent
  passer aux autres par les plaques, alors parles-en au personnel avant : c'est la salle qui décide. »
- Pour toi : ce sont deux règles différentes, réunies dans une seule question pour rester court :
  - la plaie et l'inflammation : une règle de **sécurité** des fabricants (Tanita et ESPEN) : pas de mesure ;
  - l'infection : une règle d'**hygiène** (InBody : ne pas toucher l'appareil avec une maladie contagieuse) ; la
    mycose et la verrue sont mes exemples. Une verrue peut durer des mois : c'est à la salle de dire si elle nettoie
    les plaques après le membre et mesure quand même.
  - **[À valider : salle]** sa règle pour une mycose ou une verrue.

#### 2.4 Allergie aux métaux

- « Es-tu allergique à certains métaux (par exemple des bijoux ou une boucle de ceinture qui te donnent des
  rougeurs) ? »
- Réponses : **[Oui]** **[Non]**
- **Si Oui** : « Avant de monter sur l'appareil, demande au personnel en quel métal sont les plaques. Dans le doute,
  ne fais pas la mesure. »
- Pour toi : seul Tanita le signale (plaques en acier inoxydable). **[À valider : Anovator]** en quoi sont les
  plaques ? Si Anovator dit qu'il n'y a pas de risque, on retire la question.

#### 2.5 Tenir la position

- « Peux-tu rester debout pieds nus, sans bouger, environ une minute, en tenant les poignées de l'appareil ? »
- Réponses : **[Oui]** **[Non]** **[Je ne sais pas]**
- **Si Non ou Je ne sais pas** : « Demande l'aide du personnel avant de monter. Si tu ne peux pas garder cette
  position, la mesure n'est pas possible sur cet appareil. »
- Pour toi : InBody et Tanita demandent qu'une personne aide celles qui ont du mal à bouger ; c'est aussi une question
  de chute. **[À valider : Anovator]** combien de temps dure la mesure ?

#### La phrase « pesée simple » (après un « Oui » à 2.1, 2.1 bis ou 2.2)

- « Si l'appareil de ta salle sait faire une pesée simple, sans faire passer de courant dans ton corps, le personnel
  peut te peser. »
- **[À valider : Anovator]** ce mode existe-t-il, et ne fait-il vraiment passer aucun courant dans le corps (même
  quand on tient les poignées) ? Sinon, on retire la phrase.

#### Résultat de la partie 2A (l'écran à montrer au personnel)

- **Tout est « Non » (et « Oui » à 2.5)**, écran vert :
  « Fait le {date} à {time}. Tu as répondu « non » à chaque question de sécurité de l'appareil. Ce questionnaire ne
  remplace pas un avis médical. »
- **Au moins un « Oui » (ou « Non » / « Je ne sais pas » à 2.5)**, écran orange,
  **le même pour toutes les raisons** : « Fait le {date} à {time}. Parle au personnel avant toute mesure. »
- Pour toi :
  - l'écran vert dit seulement ce que le membre a répondu. Il ne dit pas « la mesure est sans danger » ou « rien ne
    l'empêche » : ce serait une forme d'accord médical, que ni SahaFit ni la salle ne peuvent donner ;
  - la date et l'heure rendent plus difficile de montrer une vieille capture d'écran (sans l'empêcher : le personnel
    regarde la date) ;
  - le conseil propre à chaque « Oui » s'affiche **avant** cet écran, pour le membre seul ;
  - dans l'import par QR code, l'écran orange n'affiche **pas** le QR code ;
  - jamais les mots « apte », « autorisé », « certificat », « sans danger » ou « aucun risque ».

### 2B. Les situations qui rendent le résultat moins fiable

« Ces situations n'empêchent pas toujours la mesure, mais le résultat peut être faux. Lis la liste : si une
situation te concerne, suis le conseil à côté. Tu n'as rien à cocher ni à répondre. »

Pour toi : on ne fait pas cocher ces situations (dialyse, cortisone, prothèse…) : une simple liste à lire donne le
même conseil sans rien demander : c'est la règle « ne demander que ce qui est
nécessaire » (RGPD, article 5). Un seul bouton en bas : **[J'ai lu]**. La partie 2B ne change pas la couleur de
l'écran : ce sont des questions de fiabilité, pas de sécurité. Le membre qui est dans un de ces cas peut cocher
« conditions différentes » quand il ajoute sa mesure (partie 3).

| N° | Situation | Conseil |
|---|---|---|
| 2.6 | Une prothèse, une plaque, des vis ou des broches en métal dans le corps (hanche, genou…) | « Tu peux faire la mesure. Le métal peut fausser un peu le résultat, surtout pour le bras ou la jambe concernés. Compare-toi seulement avec tes propres mesures. » |
| 2.7 | Une partie d'un bras ou d'une jambe en moins, ou un côté du corps paralysé | « Demande au personnel si la mesure est possible. Les résultats par bras et par jambe seront faux, et le résultat global seulement approximatif. » |
| 2.8 | La dialyse ; des jambes, des chevilles ou des mains qui gonflent souvent ; une maladie du cœur, des reins ou du foie qui fait garder de l'eau | « L'eau en trop fausse le calcul : les chiffres de l'appareil ne sont pas fiables pour toi. Si tu fais la mesure, n'en tire aucune conclusion et ne change ni ton alimentation ni ton traitement à cause d'elle. Parles-en à ton médecin. » |
| 2.9 | Un traitement de tous les jours qui fait éliminer l'eau (diurétique), ou de la cortisone en comprimés | « Le résultat peut varier avec ton traitement. Mesure-toi toujours au même moment après la prise. Ne change jamais ton traitement sans ton médecin. » |
| 2.10 | Aujourd'hui : de la fièvre, la grippe, une gastro, de la diarrhée ou des vomissements, ou très peu bu | « Reviens un autre jour, quand tu vas mieux : la fièvre et le manque d'eau faussent le résultat. » |
| 2.11 | Une fracture ou une opération récente, pas encore guérie | « Attends que ce soit guéri : le gonflement autour fausse le résultat. Demande aussi l'avis de ton médecin avant de reprendre le sport. » |

Sous le tableau, une phrase pour tous : « Pour un poids très bas ou très élevé, l'appareil est moins précis :
compare-toi surtout avec tes propres mesures. »

Pour toi, d'où ça vient :

- 2.6 : InBody dit « résultat faussé », seca dit « aucun effet ». Personne n'en fait un risque pour la sécurité.
- 2.7 : ESPEN et InBody.
- 2.8 : Tanita et ESPEN (avec un gonflement visible, ce type de mesure n'est pas valable). Les sources parlent de
  **fiabilité**, pas de danger : le conseil dit donc « chiffres pas fiables, n'en tire aucune conclusion », et non
  « ne fais pas la mesure sans l'avis de ton médecin », qui irait plus loin que les sources.
- 2.9 : Tanita et ESPEN.
- 2.10 : une étude de 2015 sur la grippe, seca et Tanita.
- 2.11 : seca seulement.
- La phrase sur le poids : ESPEN (le suivi n'est conseillé que pour un IMC entre 16 et 34). On ne donne ni chiffre ni
  étiquette au membre (jamais « obèse »).

**[À valider : médecin]** la formulation de 2.8 et 2.9, et la phrase sur le poids.

---

## Partie 3. Pour une mesure fiable (liste à cocher, à chaque mesure)

« Pour que tes mesures soient justes et que tu puisses les comparer, coche ce qui est vrai : »

- [ ] 3.1 « Je n'ai pas mangé depuis au moins 3 heures. »
- [ ] 3.2 « Je n'ai pas fait de sport ni de gros effort depuis au moins 3 heures : je me fais mesurer avant ma séance,
  pas après. »
- [ ] 3.3 « Je n'ai pas bu d'alcool depuis au moins 12 heures. »
- [ ] 3.4 « J'ai bu normalement, sans avaler une grande quantité d'un coup juste avant. »
- [ ] 3.5 « Je viens de passer aux toilettes. »
- [ ] 3.6 « Je n'ai pas pris de sauna, de hammam, de bain ni de douche dans les 20 dernières minutes. »
- [ ] 3.7 « Je suis debout depuis quelques minutes. »
- [ ] 3.8 « Je suis pieds nus, sans chaussettes, avec les mains et les pieds propres, secs et sans crème. »
- [ ] 3.9 « J'ai enlevé ma montre, mes bijoux et ma ceinture, et vidé mes poches (clés, portefeuille). »
- [ ] 3.10 « Mon téléphone n'est pas sur moi : je le pose à au moins 30 cm de l'appareil. » Dans l'import par QR
  code : « … après avoir montré mon QR code. »
- [ ] 3.11 « Je me fais mesurer à peu près à la même heure que la dernière fois. » (cachée la première fois)

**À savoir (rien à cocher)** :

- « Évite de te mesurer juste après ton réveil. Choisis une heure que tu peux garder à chaque fois. »
- « Pendant tes règles, ton poids et ton eau peuvent varier un peu. Tu peux faire la mesure ou attendre la fin de tes
  règles. Pour comparer, le mieux est de te mesurer au même moment de ton cycle. »
- « Peau très sèche ou talons durs : demande au personnel s'il faut les humidifier un peu. »

**Résultat** :

- **Tout est coché** : « C'est prêt. Bonne mesure ! »
- **Au moins une case n'est pas cochée** : « Ce qui se règle tout de suite (toilettes, chaussettes, montre,
  téléphone), fais-le maintenant. Pour le reste (repas, sport, alcool, sauna…), le mieux est de revenir à un autre
  moment. Tu peux aussi faire la mesure quand même : quand tu l'ajoutes, coche « conditions différentes », pour ne
  pas la comparer trop vite avec les autres. » **[Je reviens plus tard]** **[Je mesure quand même]**

Pour toi :

- Cette partie ne bloque jamais la mesure : c'est une question de précision, pas de sécurité.
- 3.2 est le point le plus important dans une salle : **mesurer avant la séance**.
- Les durées varient selon les sources : pour le repas, 2 heures (InBody), 3 heures (Tanita), plus de 8 heures
  (ESPEN, pour la recherche) ; pour le sport, de « avant » (InBody) à plus de 8 heures (ESPEN) ; pour l'alcool, plus
  de 8 heures (ESPEN). J'ai choisi des règles simples : 3 heures pour le repas et le sport, 12 heures pour l'alcool
  (une nuit ; « depuis hier » ne voudrait pas dire la même chose pour tout le monde).
  **[À valider : salle]** ces durées lui conviennent-elles ?
- 3.6 : « pas de sauna ni de douche avant » vient d'InBody ; les « 20 minutes » viennent d'une page d'InBody aux
  États-Unis, pas d'une notice. **[À valider : Anovator]**
- Pendant les règles : InBody dit de ne pas mesurer, ESPEN dit seulement de le noter, et la plupart des études ne
  trouvent pas de grand changement pour la graisse et le muscle. D'où une simple information, pas une case, qui
  laisse le choix au membre (dire seulement « tu peux faire la mesure » contredirait InBody).
- 3.10 vient de Tanita : un téléphone peut perturber un appareil électrique médical à moins de 30 cm.
- La seule chose gardée est la note « conditions différentes », sans dire quelle case manquait, et seulement si le
  membre garde ses mesures (accord 6.1). Dans la saisie à la main, c'est une case **décochée** dans « Ajouter une
  mesure », que le membre coche lui-même : la liste ne la remplit pas, car ses réponses ne sont gardées nulle part,
  même pas dans le téléphone. Dans l'import par QR code, la même case est proposée sur l'écran « Oui, c'est moi ».

---

## Partie 4. Avant de faire plus de sport

Pour toi :

- Cette partie couvre les mêmes sujets que les questionnaires connus (le PAR-Q+ international, les recommandations de
  l'ACSM américain, le questionnaire de santé QS-SPORT français), **mais avec nos propres mots**.
- Le texte du PAR-Q+ ne peut pas être mis dans une app sans l'accord écrit de ses auteurs (eparmedx@gmail.com,
  peut-être payant). Donc : ne jamais l'appeler « PAR-Q+ », ne jamais dire qu'il est « validé ».
  **[À valider : avocat]** nos propres mots suffisent-ils ? **[À valider : médecin]** la formulation.
- Elle **ne bloque pas** la mesure (la mesure ne demande aucun effort) : seule la partie 2 décide de la mesure.

« Ces questions t'aident à savoir s'il vaut mieux demander l'avis d'un médecin avant de faire du sport ou d'augmenter
tes efforts. Tes réponses restent sur ton téléphone. »

Pour toi : il y a deux petites listes, chacune avec une seule réponse. Pour quelqu'un qui a **en ce moment** une
douleur dans la poitrine ou des malaises (4A), les recommandations de l'ACSM demandent l'avis d'un médecin **avant
toute séance**, même douce ; pour le reste (4B), l'avis du médecin vient avant d'augmenter les efforts. Un seul
conseil pour tout ne serait pas assez prudent dans le premier cas. Et le personnel d'une salle n'est pas médecin : ce
n'est pas à lui de « décider la suite ». On ne sait pas quelle phrase concerne le membre, mais le conseil reste
prudent dans tous les cas.

### 4A. Des signes ces derniers temps

« Est-ce qu'une de ces phrases te concerne ? »

- 4.1 « Tu ressens parfois une douleur, une gêne ou un serrement dans la poitrine, ou qui monte vers le cou, la
  mâchoire ou le bras, au repos ou pendant un effort. »
- 4.2 « Ces 12 derniers mois, tu as perdu connaissance, fait un malaise, ou perdu l'équilibre à cause d'un vertige.
  (Ne compte pas la tête qui tourne parce que tu as respiré très fort pendant un très gros effort.) »
- 4.3 « Tu manques de souffle de façon inhabituelle au repos, la nuit dans ton lit ou pour un petit effort (monter
  un étage, marcher vite) ; ou ton cœur bat très vite ou de façon irrégulière sans raison ; ou tes chevilles gonflent
  souvent ; ou tu as mal aux jambes quand tu marches, et ça passe quand tu t'arrêtes. »

Réponses : **[Aucune ne me concerne]** **[Au moins une me concerne]**

### 4B. Ta santé en général

« Et est-ce qu'une de ces phrases te concerne ? »

- 4.4 « Un médecin t'a déjà dit que tu as un problème au cœur ou aux vaisseaux sanguins, ou une tension trop
  élevée. »
- 4.5 « Tu as une maladie de longue durée (par exemple diabète, asthme, maladie des reins ou des poumons), ou tu
  prends un traitement régulier pour une maladie. »
- 4.6 « En ce moment, ou ces 12 derniers mois, tu as un problème d'os, d'articulation, de muscle ou de tendon (dos,
  genou, épaule…) qui pourrait s'aggraver si tu bouges plus. »
- 4.7 « Un médecin t'a dit de ne faire du sport que sous surveillance médicale. »
- 4.8 « Tu penses avoir besoin de l'avis d'un médecin avant de faire plus de sport. »

Réponses : **[Aucune ne me concerne]** **[Au moins une me concerne]**

Pour toi : deux réponses en tout révèlent moins de choses que huit « oui/non ». Exprès, on ne demande pas la liste des
maladies ni des médicaments, ni les maladies de la famille. 4.1 et 4.3 reprennent des signes que l'ACSM cite et
qu'on oublie souvent : douleur qui monte vers le cou, la mâchoire ou le bras ; essoufflement au repos ou la nuit au
lit ; douleur des jambes à la marche qui passe à l'arrêt.

### Ce qui s'affiche

**Si une phrase de 4A te concerne** (quelle que soit la réponse à 4B) :

- « Avant ta prochaine séance de sport, même douce (y compris aujourd'hui), vois un médecin et montre-lui ces
  questions. Ce questionnaire ne remplace pas un avis médical. »
- « Si une douleur dans la poitrine, un malaise ou un gros essoufflement arrive en ce moment : appelle le
  {emergency}. »
- « La mesure de composition ne demande aucun effort : pour elle, seule la partie « La mesure est-elle possible pour
  toi ? » compte. »

**Si une phrase (ou plus) de 4B te concerne, mais aucune de 4A** :

- « Avant de commencer un nouveau sport ou d'augmenter tes efforts, demande l'avis de ton médecin (ou de ton kiné
  pour un problème d'os, d'articulation, de muscle ou de tendon). En attendant, ne force pas plus que d'habitude. Ce
  questionnaire ne remplace pas un avis médical. »
- « Tu peux en parler à ton coach ou au personnel de ta salle, pour adapter tes séances en attendant. »

**Dans ces deux cas** : « Un questionnaire plus détaillé existe en ligne : eparmedx.com. »

- **[À valider : salle]** ce que la salle fait concrètement après un « oui » (attendre l'avis du médecin, séances
  adaptées une fois l'avis reçu…).
- **[À valider : avocat]** le lien vers eparmedx.com (un lien n'est pas une copie, mais à confirmer).

**Si aucune phrase ne te concerne** :

- « Commence doucement et augmente petit à petit. »
- Si le membre a 45 ans ou plus (d'après `birthYear` ; si l'âge est inconnu, la phrase commence par « Si tu as 45 ans
  ou plus, ») : « Avant des efforts très intenses dont tu n'as pas l'habitude, demande conseil à un professionnel
  qualifié (médecin ou coach diplômé). »
- Pour toi : jamais « Tu peux augmenter ton activité ». Ce serait une forme d'accord médical, comme le « cleared »
  du PAR-Q+.

**Toujours affiché, dans tous les cas** :

- « Attends d'aller mieux si tu as de la fièvre, un rhume ou une grippe. »
- « Si tu es enceinte, demande à ton médecin ou à ta sage-femme quel sport te convient. »
- « Si ta santé change, refais ce questionnaire. » (Un bouton « **Ma santé a changé** » sur le profil le relance.)
- « Pendant le sport, si tu as une douleur dans la poitrine, un malaise ou beaucoup de mal à respirer : arrête-toi,
  préviens quelqu'un et appelle le {emergency}. »

Pour toi :

- `{emergency}` : le numéro d'urgence du **pays de la salle**, pris dans la liste que SahaFit a déjà pour le Coach IA
  (`src/features/ai-coach/model/crisis-lines.ts`, numéros vérifiés le 21 octobre 2026 ; au Maroc : 141 et 150). Sans
  salle connue, le pays de la connexion, comme pour le Coach IA ; sinon 112. Rien n'est gardé.
- Ces conseils vont dans le même sens que les règles de prudence du Coach IA (douleur dans la poitrine ou malaise :
  arrêter et appeler les secours ; jamais d'avis médical).

---

## Partie 5. Pour ton programme (ton coach et le Coach IA)

« Ces réponses aident ton coach et le Coach IA à construire un programme qui te va. Ce qui vient de ton profil est
déjà rempli : vérifie et corrige si besoin. »

### Déjà dans ton profil sportif (pré-rempli, à confirmer)

| N° | Question | Réponses | Champ du profil |
|---|---|---|---|
| 5.1 | « Ton objectif » | Perdre du poids / Prendre du muscle / Gagner en force / Améliorer l'endurance / Rester en forme / Préparer une compétition | `goal` |
| 5.2 | « Ton niveau » | Débutant / Intermédiaire / Avancé | `fitnessLevel` |
| 5.3 | « Tes disciplines » (plusieurs choix) | Fitness général / Boxe / MMA / Boxe thaï / Grappling / Pilates | `disciplines` |
| 5.4 | « Séances par semaine » | de 1 à 7 | `weeklyFrequency` |
| 5.5 | « Durée d'une séance » | en minutes (de 10 à 180) | `duration` |

Aide nouvelle proposée sous 5.2 : « Débutant : tu commences, ou tu reprends après une longue pause. Intermédiaire :
tu t'entraînes régulièrement depuis quelques mois. Avancé : tu t'entraînes régulièrement depuis plus d'un an. »

Pour toi : les textes 5.1 à 5.5 existent déjà dans les 7 langues (profil sportif). On ne les réécrit pas.

### Nouvelles questions (toutes facultatives)

#### 5.6 Ton activité ces 3 derniers mois

- « Ces 3 derniers mois, as-tu fait au moins 3 séances par semaine d'au moins 30 minutes d'effort moyen (tu respires
  plus vite, mais tu peux encore parler) ? »
- Réponses : **[Oui, régulièrement]** **[Parfois]** **[Non]**
- Pour toi : vient des recommandations de l'ACSM. Avec la partie 4, ça dit au coach à quelle vitesse commencer. Ce
  n'est pas une donnée de santé en soi (la CNIL dit qu'une donnée sportive peut le devenir quand on la croise avec
  d'autres : elle reste donc dans le profil, avec les mêmes protections).

#### 5.7 Où et avec quoi tu t'entraînes

- « Où vas-tu t'entraîner ? » (plusieurs choix)
- Réponses : **[Salle de sport]** **[À la maison, avec un peu de matériel]** **[Sans matériel]** **[TRX / sangles]**
- Pour toi : les mêmes 4 choix que le générateur de programmes (`gym`, `home`, `bodyweight`, `trx`). L'app mobile
  envoie déjà une liste de matériel, mais le profil du site n'a pas encore ce champ.

#### 5.8 Tes disponibilités

- « Quels jours peux-tu t'entraîner ? » **[Lun]** **[Mar]** **[Mer]** **[Jeu]** **[Ven]** **[Sam]** **[Dim]**
- « Plutôt : » **[Le matin]** **[Le midi]** **[Le soir]** **[Ça dépend]**
- Pour toi : à n'ajouter que si le coach ou le générateur de programmes s'en sert vraiment (aujourd'hui, le
  générateur utilise seulement le nombre de séances). Sinon, on ne la pose pas : on ne demande que ce qui sert.

#### 5.9 Une partie du corps à ménager

- « Y a-t-il une partie de ton corps à ménager (douleur, ancienne blessure, gêne) ? » **[Non]** **[Oui]**
- **Si Oui**, pour chaque partie :
  - « Où ? » **[Nuque]** **[Épaule]** **[Coude ou poignet]** **[Haut du dos]** **[Bas du dos]** **[Hanche]**
    **[Genou]** **[Cheville ou pied]** **[Autre]**
  - « Quel côté ? » **[Gauche]** **[Droite]** **[Les deux]** **[Pas de côté]**
  - « Depuis quand ? » (texte court, facultatif, par exemple « 2 mois »)
  - « Aujourd'hui : » **[Ça fait encore mal ou ça gêne]** **[Ça va mieux, c'est en train de guérir]**
  - « Un mouvement à éviter, ou qui fait mal ? » (texte court, facultatif)
  - Aide : « Décris simplement ce qui gêne : pas besoin d'écrire le nom d'une maladie ou d'un médicament. Si la
    douleur est forte ou dure, vois un médecin. »
- Pour toi :
  - c'est une **donnée de santé** : elle n'est gardée qu'avec l'accord santé du profil (voir 6.0) ;
  - seuls le membre et les coachs avec qui il partage (6.2) la voient ;
  - le Coach IA ne la reçoit qu'avec l'accord 6.3 ;
  - même **format** que la mémoire du Coach IA (`AiMemberContext.injuries` : zone, note, depuis, en cours ou en train
    de guérir ; le côté va dans la note ou dans un champ en plus), mais **rangée à part**. Ce qui est écrit dans la
    mémoire du Coach IA s'affiche aujourd'hui sur la page admin du membre (le panneau « Coach IA ») et repart vers le
    Coach IA à chaque message. L'écrire là contournerait les accords 6.2 et 6.3 et la règle « l'admin ne voit
    jamais ». Donc : jamais copiée dans `AiMemberContext`, ni dans les alertes envoyées au coach et à l'équipe ;
  - **[À valider : avocat]**.

#### 5.10 Tes préférences

- « Ce que tu aimes : » **[Machines]** **[Poids libres (haltères, barres)]** **[Cardio]** **[Poids du corps]**
  **[Sports de combat]** **[Étirements, mobilité]**
- « Ce que tu préfères éviter : » mêmes choix.
- « Autre chose à dire à ton coach ? » (texte libre, facultatif). Aide : « Pour une douleur ou une blessure, utilise
  plutôt la question « partie du corps à ménager ». »

Pour toi :

- 5.6, 5.7, 5.8 et 5.10 rejoignent le profil sportif. Ce ne sont pas des données de santé en soi.
- Le Coach IA lit déjà le profil sportif aujourd'hui ; il lirait aussi ces réponses, **sauf le texte libre de
  5.10** : un membre peut y écrire quelque chose sur sa santé malgré l'aide. Ce texte n'est montré qu'aux coachs avec
  l'accord 6.2, et jamais envoyé au Coach IA.
- Aujourd'hui, le coach ne voit pas le profil sportif de ses membres. Avec l'accord 6.2, il verrait aussi la partie 5.
- Comme 5.8, la question 5.10 n'est utile que si le coach s'en sert : sinon, on ne la pose pas.

---

## Partie 6. Tes accords

Pour toi, les règles (celles du plan, point 9) :

- chaque accord est **séparé** ;
- **rien n'est coché d'avance** ;
- le texte entier de l'accord est visible au-dessus du bouton (pas caché derrière un lien) ;
- aucun accord n'est demandé pour pouvoir faire la mesure ou utiliser la page « Avant ta mesure » ;
- les boutons sont « **J'accepte** » et « **Pas maintenant** » (ou un interrupteur éteint au départ) ;
- un refus ne fait rien perdre d'autre ;
- retirer est aussi simple que donner, avec un effet immédiat ;
- on garde la preuve de chaque accord : quoi, quelle version du texte, quelle langue, quand, et quand il a été
  retiré ;
- l'accord santé du profil reste l'interrupteur général : le retirer efface aussi les mesures et les parties du corps
  à ménager (le membre est prévenu avant) ;
- adultes seulement ;
- jamais le nom du fournisseur d'IA ;
- la salle ne reçoit rien, en dehors de ce que contient le QR code de l'accord 6.4.

**[À valider : avocat]** tous les textes ci-dessous.

### 6.0 L'accord santé du profil (existe déjà, à compléter)

- Texte actuel : « J'accepte que SahaFit enregistre mon sexe, mon âge, ma taille et mon poids pour personnaliser mes
  programmes. Je peux retirer cet accord à tout moment : ces données sont alors supprimées. »
- Texte proposé : « J'accepte que SahaFit enregistre mon sexe, mon âge, ma taille, mon poids **et les parties de mon
  corps à ménager** pour personnaliser mes programmes. Je peux retirer cet accord à tout moment : ces données sont
  alors supprimées. »
- Pour toi : c'est une nouvelle version du texte. On ne la redemande qu'aux membres qui remplissent la question 5.9.
  Autre solution : un petit accord à part pour 5.9, qui demande aussi l'accord santé du profil :
  « J'accepte que SahaFit enregistre les parties de mon corps à ménager pour adapter mes programmes. Je peux retirer
  cet accord à tout moment : elles sont alors supprimées. » **[J'accepte]** **[Pas maintenant]**
  Mon conseil : **l'accord à part**. Un accord « explicite » doit viser un usage précis. Avec un accord à part, le
  membre peut garder sa taille et son poids sans confier ses douleurs, et retirer l'un sans l'autre ; et on ne
  touche pas au texte que tous les membres ont déjà accepté. **[À valider : avocat]** laquelle des deux ?

### 6.1 Garder mes mesures dans SahaFit

- **Quand** : la première fois que le membre ouvre « Mes mesures », avant d'ajouter une mesure. Il faut avoir 18 ans
  et l'accord santé du profil ; sans lui, on le demande d'abord.
- « J'accepte que SahaFit garde mes mesures corporelles : la date, la salle, mon poids, ma taille, ma masse grasse,
  ma graisse viscérale, mon muscle, mon eau, mes protéines, mes os, mon métabolisme de base et mon rapport
  taille/hanches, avec la note « conditions différentes » si je la coche. Elles servent à me montrer mon évolution.
  Ce sont des estimations d'un appareil de mesure, pas un avis médical. Je peux retirer cet accord à tout moment :
  mes mesures sont alors effacées. »
- **[J'accepte]** **[Pas maintenant]**
- **Si « Pas maintenant »** : « Rien n'est gardé. Tu peux utiliser SahaFit normalement. »
- Pour toi : « un appareil de mesure », et non « l'appareil de ma salle », car le plan dit que « Mes mesures » sert
  aussi à ceux qui ont une balance chez eux. Ça marche dans les deux cas (et ne dépend pas du genre, à la différence
  de « qui m'a mesuré » ou « mesurée »).

### 6.2 Partager avec un coach de ma salle (un accord par coach)

- **Quand** : juste après la première mesure (écran « Qui peut voir tes mesures ? »), après avoir accepté le
  programme d'un coach de {gym}, et à tout moment sur la page « Mes mesures ».
- Un interrupteur par coach de {gym}, éteint au départ : « **Partager avec {coach}** ».
- « J'accepte que {coach} voie mes mesures corporelles et leur évolution, les parties de mon corps à ménager et mes
  réponses « Pour ton programme », pour adapter mes programmes. SahaFit ne donne à {coach} aucun bouton pour les
  télécharger ou les imprimer, et lui demande de ne pas les copier. Je peux arrêter ce partage à tout moment ;
  {coach} ne reçoit pas de message. »
- **Si l'interrupteur reste éteint** : le coach ne voit rien de tout ça et peut quand même envoyer des programmes.
- Pour toi :
  - **seuls les coachs de la salle partenaire** ont cette option, et c'est la salle qui la paie (ta décision du 2
    novembre 2026). Un autre coach du membre, qui n'est pas de la salle, n'a pas d'interrupteur ici ;
  - ce sont leurs comptes coach SahaFit, un par un. Il n'y a pas d'interrupteur « toute la salle » ;
  - le texte ne promet pas « {coach} ne peut ni les télécharger ni les imprimer » : ce serait faux (une capture
    d'écran suffit), et un texte d'accord ne doit rien promettre de faux. Le plan (point 3, « Le coach ») parle des
    boutons, pas de la copie ;
  - le coach perd l'accès dans les cas du plan (accord retiré, coach bloqué, plus de programme suivi, fin de sa
    formule, coach banni, coach qui n'est plus dans la salle, salle qui arrête l'option) ;
  - **[À valider : avocat]** un seul interrupteur pour tout, ou un pour les mesures et un pour le reste ?

### 6.3 Le Coach IA

- **Quand** : sur le même écran que 6.2, et à tout moment sur la page « Mes mesures ».
- Un interrupteur éteint au départ : « **Le Coach IA** ».
- « J'accepte que le Coach IA utilise ma dernière mesure, son évolution sur 3 mois et les parties de mon corps à
  ménager, pour adapter ses conseils et mes programmes. Ces informations ne passent que par notre fournisseur d'IA
  vérifié pour les données de santé. Le Coach IA ne donne pas d'avis médical. Je peux retirer cet accord à tout
  moment. »
- **Si l'interrupteur reste éteint** : le Coach IA marche comme aujourd'hui, sans ces informations.
- Pour toi :
  - « vérifié pour les données de santé » = les fournisseurs que tu as cochés dans Admin → Fournisseurs IA (plan,
    point 3) ;
  - **[À valider : avocat]** faut-il dire où ces données sont traitées (pays) ?

### 6.4 Relier ma salle (plus tard, import automatique ; un accord par salle)

- **Quand** : quand le membre appuie sur « Relier ma salle ». Il faut l'accord 6.1.
- « J'accepte que les mesures faites sur l'appareil Anovator de {gym}, à partir d'aujourd'hui, arrivent dans SahaFit
  quand je montre mon QR code. Mon QR code contient seulement un numéro secret, mon âge, la formule (homme ou femme)
  et ma taille, que l'appareil de {gym} lit pour faire la mesure : ni mon nom, ni mon téléphone. Chaque nouvelle mesure
  m'est d'abord proposée sans aucun chiffre : rien n'est gardé avant que je réponde « Oui, c'est moi ». En dehors de
  ce QR code, {gym} ne reçoit rien de SahaFit. Je peux délier ma salle à tout moment. »
- **[J'accepte]** **[Pas maintenant]**
- **Si « Pas maintenant »** : le membre continue à recopier ses chiffres à la main.
- Pour toi : le texte ne dit pas seulement « {gym} ne reçoit rien de SahaFit », car l'âge, la formule et la taille
  du QR code arrivent bien sur l'appareil de la salle (et chez Anovator).
- **[À valider : avocat]** faut-il nommer Anovator comme prestataire de la salle, et dire où ses données sont
  hébergées (peut-être en Chine) ?
- **[À valider : Anovator]** le contenu exact du QR code (questions 7 et 8 du plan).

---

## Ce que SahaFit garde, et ce qu'il ne garde pas

| Partie | Ce que SahaFit garde | Ce que SahaFit ne reçoit ni ne garde jamais | Qui le voit |
|---|---|---|---|
| 1. L'appareil | Rien de nouveau : l'âge, le sexe et la taille restent dans le profil (avec l'accord santé). Seulement pour l'import par QR : la formule « homme » ou « femme » quand le profil dit « Autre ». | La réponse « anniversaire passé », la réponse « sportif 12 heures » | Le membre. L'appareil reçoit l'âge, la formule et la taille par le QR code. |
| 2. Sécurité | **Rien** (et la partie 2B ne demande rien du tout : c'est une liste à lire) | Toutes les réponses, et même la couleur de l'écran | Le membre. Le personnel voit l'écran vert ou orange si le membre le montre. |
| 3. Préparation | Seulement la note « conditions différentes » sur la mesure, si le membre la coche lui-même en ajoutant sa mesure et garde ses mesures (accord 6.1) | Quelles cases manquaient | Le membre, et les coachs avec qui il partage ses mesures |
| 4. Avant plus de sport | Au plus la date et la version du questionnaire, pour le reproposer après 12 mois. **[À valider : avocat]** même ça, ou rien du tout ? | Toutes les réponses, et le résultat | Personne d'autre que le membre |
| 5. Programme | Le profil sportif (déjà gardé), plus l'activité, le lieu, et (seulement si quelqu'un s'en sert) les disponibilités et les préférences. Les parties du corps à ménager : seulement avec l'accord santé, rangées à part, jamais dans la mémoire du Coach IA. | Rien d'autre | Le membre ; les coachs avec l'accord 6.2 ; le Coach IA : le profil comme aujourd'hui (sans le texte libre de 5.10), les parties du corps à ménager seulement avec l'accord 6.3 |
| 6. Accords | Chaque accord : quoi, version du texte, langue, date, date de retrait (la preuve demandée par la loi) | Rien d'autre | Le membre. L'admin voit les accords donnés, jamais les valeurs. |

**Toujours** :

- l'admin ne voit jamais les valeurs, ni les parties du corps à ménager ;
- la salle ne reçoit rien de SahaFit, en dehors du QR code (accord 6.4) ;
- aucune réponse ni aucun résultat dans les statistiques de visite (OpenPanel), ni dans l'adresse des pages, ni dans
  les journaux ;
- le pays qui donne le numéro d'urgence n'est pas gardé (comme pour le Coach IA aujourd'hui) ;
- rien dans Santé (HealthKit) ni dans iCloud ;
- les parties du corps à ménager sont effacées quand le membre les supprime, quand il retire l'accord santé du profil,
  et quand il supprime son compte.

**La phrase à mettre partout où il y a un chiffre** : « **Estimation de l'appareil de ta salle, pas un avis
médical.** » Pour une mesure faite ailleurs (une balance chez soi, « saisie par toi ») : « **Estimation de ton
appareil de mesure, pas un avis médical.** »

**Si la salle veut une fiche de santé signée** pour ses propres dossiers, c'est la sienne, gardée chez elle, en dehors
de SahaFit. **[À valider : avocat]**

---

## Les mots à ne jamais utiliser (dans les 7 langues)

- « apte », « inapte », « autorisé », « certificat », « diagnostic », « dépistage », « détecte », « risque
  cardiaque », « obèse » ou « obésité », « âge corporel », « validé », « PAR-Q+ » ;
- « sans danger », « aucun risque », « tu peux reprendre / augmenter » après un questionnaire : ce serait donner un
  accord médical ;
- des mots qui dépendent du genre quand on peut l'éviter (« prêt », « allé », « mesuré ») : on tourne la phrase
  autrement ;
- jamais le nom du fournisseur d'IA : dire « notre fournisseur d'IA ».

Pour toi : les traductions des parties 2 et 4 doivent être relues par une personne de chaque langue. Une erreur sur
« stimulateur cardiaque » ou « douleur dans la poitrine » compte beaucoup.

---

## Tout ce qu'il faut faire valider, au même endroit

**Anovator** (question 25, en annexe A) :

- les contre-indications et la préparation de leur notice, pour chaque modèle ;
- le trouble du rythme du cœur (2.1 bis : seul seca en parle) ;
- le métal des plaques (allergie) ;
- s'il existe une pesée simple sans courant ;
- s'il existe un réglage « sportif » ;
- si l'appareil mesure la taille lui-même ;
- la durée de la mesure ;
- l'âge minimum ;
- les précautions des tests T1 et T2 ;
- le contenu exact du QR code.

**La salle pilote** :

- 3 heures sans manger et sans sport, 12 heures sans alcool avant la mesure ;
- mycose ou verrue : pas de mesure, ou nettoyage des plaques ;
- ce qu'elle fait concrètement après un « oui » à la partie 4 (son personnel n'est pas médecin) ;
- une toise pour mesurer la taille ;
- le pays de la salle, pour le bon numéro d'urgence (pris dans la liste de SahaFit) ;
- qui aide un membre qui a du mal à tenir la position.

**Un médecin** :

- la formulation des parties 2 et 4 ;
- la liste des appareils médicaux de 2.1 ;
- la question sur le rythme du cœur (2.1 bis) : utile ou trop prudente ;
- la règle de la grossesse ;
- les conseils de 2.8 et 2.9, et la phrase sur les poids très bas ou très élevés ;
- les deux listes de la partie 4 (4A « signes » : avis médical avant toute séance ; 4B « santé en général » : avant
  d'augmenter) ;
- la relecture des traductions avec des personnes de chaque langue.

**Ton avocat** :

- qui est responsable du questionnaire (la salle, SahaFit, ou les deux) ;
- nos propres mots pour la partie 4 (pas de PAR-Q+), et le lien vers eparmedx.com ;
- garder ou non la date de la partie 4 ;
- les textes des accords 6.0 à 6.4 (en particulier « aucun bouton pour télécharger » en 6.2, et « en dehors de ce
  QR code » en 6.4) ;
- les parties du corps à ménager : accord santé élargi ou accord à part (mon conseil : à part) ;
- un interrupteur ou deux pour le coach ;
- Anovator et la Chine dans l'accord 6.4 ;
- une éventuelle fiche signée gardée par la salle ;
- la situation au Maroc (CNDP), comme dans le plan.

---

## Annexe A. Question 25 à Anovator (déjà ajoutée au point 8 du plan, en anglais, prête à copier)

**Safety and measurement preparation**

25. Please send the safety section of the instructions for use of each model (P5, A5, M3, M1, M0, T1, T2):
    contraindications (implanted or worn electronic medical devices, cardiac arrhythmia, pregnancy, metal implants,
    skin conditions), electrode material (metal allergy), measurement preparation (food, drinks, alcohol, exercise,
    shower or sauna, timing), the body-mass-index range for which results are reliable, minimum age, how long the
    person must stand on the device, whether there is an athlete mode, whether a weight-only mode exists that passes
    no current through the body (including through the hand electrodes), whether the device measures height itself,
    and the precautions for the blood-pressure, vital-capacity, balance and agility tests.

---

## Annexe B. Les tests en plus des T1 et T2 : pour la salle, en dehors de SahaFit

SahaFit ne garde jamais ces mesures (plan, point 4). Si la salle fait ces tests, elle pose ses propres questions,
par exemple :

- **équilibre et agilité** : vertiges, chute récente, problème de genou ou de cheville. Il y a un risque de chute :
  quelqu'un doit rester à côté ;
- **tension (brassard)** : pas sur un bras avec une fistule de dialyse, une perfusion ou une blessure. Après une
  opération du sein ou un retrait des ganglions de l'aisselle, demander d'abord au médecin. (Ça vient des notices de
  tensiomètres Omron, vues seulement en extrait.)
- **capacité pulmonaire (souffler fort dans un tube)** : à voir dans la notice d'Anovator. Les règles européennes et
  américaines de la spirométrie (ATS/ERS 2019, vues en extrait) demandent de réfléchir avant de faire souffler fort
  quelqu'un qui a eu, par exemple, un infarctus ou une opération des yeux la semaine passée, une opération de la
  poitrine ou du ventre ces 4 dernières semaines, un pneumothorax (poumon décollé), qui crache du sang, ou qui a une
  infection respiratoire contagieuse.

**[À valider : salle, médecin et Anovator]**

---

## Annexe C. Pour le développeur (court)

- La page « Avant ta mesure » marche sans compte et se calcule entièrement sur le téléphone. Aucune réponse des
  parties 2, 3 et 4 n'est envoyée au serveur, ni mise dans l'adresse, les statistiques (OpenPanel), les journaux ou
  le stockage du navigateur. Concrètement :
  - un composant client, sans Server Action ni appel `fetch` qui porte une réponse ou un résultat ;
  - une seule adresse pour toute la page : pas d'adresse à part pour l'écran vert ou l'écran orange (une adresse
    visitée arrive dans les journaux de Vercel et dans OpenPanel) ;
  - aucun événement OpenPanel sur les réponses ou la couleur de l'écran ;
  - la seule chose qui part, c'est la note « conditions différentes », cochée par le membre dans « Ajouter une
    mesure » ou sur l'écran « Oui, c'est moi » (case décochée au départ) ;
  - l'écran vert ou orange ne repose pas que sur la couleur : une icône et le texte disent la même chose
    (daltonisme, lecteur d'écran).
- Clés de traduction proposées (7 fichiers dans `src/features/body-measurements/i18n/`, test de parité) :
  - `screening.device.*` (partie 1) ;
  - `screening.safety.*` (partie 2A : 2.1, 2.1 bis, 2.2 à 2.5) et `screening.reliability.*` (partie 2B, la liste
    à lire) ;
  - `screening.prep.*` (partie 3) ;
  - `screening.readiness.*` (partie 4 : `signs.*` pour 4A, `health.*` pour 4B) ;
  - `screening.program.*` (partie 5) ;
  - `consent.*` (partie 6).
- Les repères sont identiques dans les 7 langues : `{age}`, `{sex}`, `{height}`, `{coach}`, `{gym}`, `{date}`,
  `{time}`, `{emergency}`.
- `{emergency}` : le premier numéro de `emergency` dans `COUNTRY_NUMBERS`
  (`src/features/ai-coach/model/crisis-lines.ts`), pour le pays de la salle ; sans salle, le pays de la requête
  (`countryFromHeader`, lu à chaque requête et jamais gardé) ; sinon `FALLBACK_EMERGENCY` (112). Le serveur met le
  numéro dans la page : ça ne demande aucune réponse du membre.
- Réutilisé du profil :
  - pour la partie 1 : `birthYear`, `sex`, `heightCm` (pré-remplissage seulement) ;
  - pour la partie 5 : `goal`, `fitnessLevel`, `disciplines`, `weeklyFrequency`, `duration` ;
  - l'accord : `healthDataConsent` ;
  - jamais `weightKg` : l'appareil pèse.
- Nouveaux champs du profil :
  - activité des 3 derniers mois ;
  - matériel (les valeurs du générateur : `bodyweight`, `home`, `gym`, `trx`) ;
  - jours et moment préférés ;
  - ce que le membre aime et évite ;
  - les parties du corps à ménager (donnée de santé, au **format** de `AiMemberContext.injuries` mais rangées à part :
    jamais écrites dans `AiMemberContext`, que montrent le panneau « Coach IA » de la page admin d'un membre
    (`AiMemberPanel`) et le résumé envoyé au Coach IA ; lues par le Coach IA seulement avec l'accord 6.3, et effacées
    avec l'accord santé du profil et avec le compte) ;
  - le texte libre de 5.10 : montré seulement aux coachs avec l'accord 6.2, jamais mis dans le résumé du Coach IA.
- Import par QR code : le QR code ne s'affiche qu'après l'écran vert de la partie 2 ; `GymLink.deviceSex` vient de 1.2.
- Dans l'app iPhone : la page fait partie de la fonction « mesures ». Elle reste cachée avec `iosBuildAtLeast(userAgent,
  N)` jusqu'à la version validée par Apple. Elle ne parle ni d'Android, ni de paiement.
