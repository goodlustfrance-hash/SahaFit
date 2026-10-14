# Module Course (Running)

Suivi GPS d'une course sur le site SahaFit (onglet du navigateur ou PWA installée) et dans les applications SahaFit,
qui ouvrent le même site : Android (APK téléchargé sur saha-fit.com/android, il n'y a plus de fiche Google Play) et
iPhone (App Store). Ce document décrit le fonctionnement, les limites et la recette sur téléphone réel. Le code est dans
`src/features/running/`. Les routes sont `app/[locale]/(app)/running/` et `app/api/running/`.

## Ce que fait le module

- **Préparer** : course libre, objectif de distance ou de durée, fractionné, ou tapis (sans GPS). L'écran de
  préparation montre l'état du GPS et sa précision, la disponibilité des pas, l'état de la sauvegarde locale et le
  poids utilisé pour les calories.
- **Pendant la course** :
  - Mesures : distance, durée et allure, puis calories actives estimées, pas, cadence, progression et carte.
  - Commandes : Pause et Reprendre, Tour, et Terminer (appui maintenu 1,2 s).
  - Options : pause automatique (sauf en fractionné), annonces vocales, écran maintenu allumé.
  - Sur le site seulement : l'**écran noir** (touches bloquées, écran allumé) et les alertes d'interruption, voir
    « Course dans un navigateur ».
- **Après la course** :
  - Récapitulatif : mesures avec leur provenance (mesuré, estimé, partiel, indisponible), tours, interruptions,
    qualité des données, titre, note et ressenti.
  - Exports : GPX (un `<trkseg>` par segment) et CSV.
  - Partage : un résumé sans parcours par défaut.
- **Historique** :
  - Filtres par période et par type.
  - Totaux par semaine et par mois.
  - Records, avec leur provenance.
  - Export de toutes les données, suppression.

## Architecture

| Couche | Fichiers | Rôle |
|---|---|---|
| Modèle (pur, testé) | `model/` | Moteur GPS (validation, lissage, segments, distance, tours, durées), calories, pas, pause automatique, fractionné, formats, exports |
| Stockage local | `storage/` | IndexedDB : en-têtes de séance, journal d'enregistrements, file d'envoi |
| Synchronisation | `sync/` | Contenu envoyé au serveur, validation zod, envois idempotents avec attente croissante entre essais |
| Serveur | `server/`, `app/api/running/` | Tables `run_sessions`, `run_session_events`, `run_track_chunks`, contrôle du propriétaire, marqueurs de suppression |
| Service | `service/` | Fournisseurs de position (navigateur, application) et de pas, orchestrateur de séance, écran allumé, annonces, notification d'interruption |
| Interface | `ui/` | Préparation, écran de course, récapitulatif, historique, carte |

Une séance est un **journal d'enregistrements** (événements, positions GPS, relevés de pas) numérotés par un même
compteur `seq`. Toutes les mesures sont **recalculées** en rejouant ce journal dans l'ordre (`replay`). La même
fonction sert pendant la course, après une reprise et sur le récapitulatif : les chiffres ne peuvent pas diverger.
Les valeurs internes sont en mètres, millisecondes et kilogrammes. La conversion ne se fait qu'à l'affichage.

## Moteur GPS (résumé)

Les seuils sont dans `model/config.ts` et `model/engine/odometer.ts` (version `run-engine-5`). Ce sont des paramètres
de conception mesurés sur un banc synthétique (`track-engine-distance-benchmark.test.ts`), à valider sur le terrain :
pas des garanties. « Précision » désigne la précision annoncée par le téléphone, jamais moins de 3 m (une précision
de 0 m n'est jamais crue).

1. **Validation de chaque position** : coordonnées finies et dans les bornes, (0,0) refusé, précision négative refusée
   (une précision absente est acceptée). Une position est aussi refusée si c'est un doublon, si elle arrive dans le
   désordre, si c'est une position en cache (reçue plus de 30 s après son horodatage) ou si sa précision dépasse 75 m.
   Un décalage constant entre l'horloge GPS et celle du téléphone est corrigé (estimé sur les positions valides ; une
   position isolée datée dans le futur ne le fausse pas).
2. **Horloge** : événements, positions et pas sont datés par la même horloge. Si elle recule pendant la course
   (correction réseau, changement manuel), une seule correction s'applique à tous les enregistrements et à l'heure
   courante : durées et allure restent justes (drapeau « horloge ajustée »).
3. **Sauts** : un déplacement plus rapide que 12 m/s, marge de précision déduite, est un saut. Un point rejeté
   n'ajoute jamais de distance. Si 3 points cohérents confirment le nouvel endroit (sortie de tunnel, relocalisation),
   un nouveau segment commence : le suivi ne reste jamais bloqué. Si l'écart tient dans l'erreur annoncée par le point
   quitté (au plus 3 × sa précision) et que les nouveaux points sont au moins deux fois plus précis, c'est ce point qui
   était faux (position grossière au démarrage) : pas d'interruption.
4. **Segments** : un nouveau segment commence au départ, à chaque reprise, après 12 s sans position, après une
   relocalisation et après une réouverture de l'application. La distance n'est jamais comptée entre deux segments.
   Les zones non observées sont listées, jamais comblées. Un déplacement pendant une pause (bus, train) n'est pas une
   interruption.
5. **Lissage et distance** :
   - Un filtre de Kalman à vitesse constante, puis un lissage arrière des points pas encore comptés, donne la trace
     lissée. Une première ou une deuxième position grossière d'un segment ne compte jamais comme distance.
   - La distance est la longueur d'une ligne qui suit la forme du parcours : un virage (écart à la corde supérieur à
     2 × précision, entre 4 et 20 m) coupe la corde à l'angle ; une ligne droite est comptée par morceaux d'environ
     40 m + 2 cordes minimales (corde minimale : 3,5 × précision, entre 10 et 30 m) ; une courbe douce est mesurée
     comme un arc. Une corde n'est comptée que si elle est parcourue à 0,3 m/s au moins : la dérive lente d'un
     téléphone immobile n'est jamais comptée.
   - **Arrêts** : si les positions restent dans un rayon de 2 × précision (entre 8 et 30 m) pendant 2 × rayon ÷ 0,5 m/s
     (40 s à 5 m de précision, 64 s à 8 m), le coureur est arrêté : la distance reste celle de l'arrivée jusqu'à ce que
     les positions sortent du rayon pendant 3 s. Un tour, une pause ou la fin ne comptent jamais la dérive de l'arrêt,
     et aucun mètre du départ n'est perdu.
   - **Distance comptée et distance en direct** : pendant la course, la distance comptée (historique, records, envoi)
     a jusqu'à environ 100 m de retard, le temps de connaître la forme du parcours. L'affichage, les objectifs et le
     fractionné utilisent la distance en direct (distance comptée + progression pas encore comptée), qui ne recule
     jamais. Les deux sont égales à la fin.
   - Banc synthétique : moins de 1 % d'erreur sur des traces sans bruit (virages et lacets compris), au plus 2,5 % en
     moyenne avec un bruit GPS réaliste, au plus une dizaine de mètres pour 10 min à l'arrêt.
6. **Durées** : elles sont calculées à partir des horodatages des événements (départ, pauses, reprises, fin), jamais
   avec un compteur incrémenté chaque seconde.
   - Durée écoulée : du départ à la fin.
   - Durée active : durée écoulée moins les pauses.
   - Durée observée : temps couvert par les segments.
   - Durée en mouvement : temps observé où la distance progresse d'au moins 0,5 m/s sur 10 s.

   L'allure moyenne utilise la distance et la durée observée (pendant la course, la distance en direct), qui couvrent
   les mêmes intervalles.
7. **Pause automatique** (option, pas en fractionné : le temps de récupération doit continuer quand on reste immobile) :
   la pause est datée du début de l'arrêt, la reprise du dernier point encore à l'arrêt, si bien que les mètres et les
   pas du départ sont comptés.
8. **Tours** : un tour automatique par kilomètre, plus les tours manuels. Le passage de la limite est interpolé
   entre deux points ; un tour manuel prend sa distance à l'instant de l'appui, comme sa durée, et ne compte rien
   lui-même. Un tour qui contient une interruption est marqué incomplet.
9. **Calories actives estimées** (`model/calories.ts`) :
   - Méthode : MET du Compendium 2011, marche et course, avec `kcal ≈ max(MET − 1, 0) × 3,5 × poids / 200 × minutes`.
   - Le calcul se fait par fenêtres d'au moins 30 s ou 100 m, à la vitesse de chaque fenêtre (des cordes plus courtes
     surestimaient la marche avec le bruit GPS).
   - Sans poids dans le profil : indisponible. Avec des interruptions : partiel.
   - Le poids utilisé est enregistré dans la séance.
10. **Pas** : une seule source par séance.
    - Podomètre du téléphone, dans les applications qui l'ont (voir « Podomètre des applications ») : « Mesuré »,
      « Podomètre du téléphone ». Il compte aussi écran verrouillé.
    - Sinon les capteurs de mouvement : « Pas estimés par les mouvements du téléphone », écran allumé seulement.
    - À défaut, distance ÷ longueur d'un pas calibrée.
    - Sinon : indisponible.
    - Aucune longueur de pas n'est inventée.
    - Couverture (« Les capteurs couvrent X % de la durée active ») : pour les mouvements, seuls les intervalles de
      15 s au plus entre deux relevés comptent (un silence, écran verrouillé, n'est pas couvert). Pour le podomètre,
      tout l'intervalle entre deux relevés compte, si long soit-il : il a compté pendant ce temps (`run-engine-4`).
      Le service n'écrit un relevé qui ferme un intervalle qu'avec un total frais (voir « Podomètre des
      applications ») : un total en retard ne couvre rien, et page cachée aucun relevé ne va au-delà du dernier
      relevé reçu du podomètre. Une pause touchée, une reprise après fermeture et la fin coupent la référence. Une
      pause automatique aussi, sauf pour le podomètre quand aucun total frais n'a fermé l'intervalle avant l'arrêt :
      la référence est alors gardée à travers la pause (`run-engine-5`, voir « Intervalle gardé à travers une pause
      automatique »). Pour le podomètre, le temps d'une pause n'est pas couvert (à quelques secondes près, voir
      « Limites connues »). Les courses enregistrées avant (mouvements seulement) gardent exactement les mêmes
      chiffres (rejeu identique à `run-engine-3`, testé).
11. **Export GPX** : l'heure de chaque point est celle du moteur (décalage d'horloge et recul corrigés), jamais avant
    le départ ni en arrière.

## Ce que le navigateur ne peut pas garantir

- **Suivi en arrière-plan.** Dans un navigateur, la page ne reçoit plus aucune position dès que l'écran s'éteint ou
  qu'une autre application passe devant. Sur Android, Chrome (onglet ou PWA installée) le fait à chaque fois, et aucun
  code web ne peut l'empêcher : ni le service worker, ni une notification, ni un son, ni l'écran allumé. Le module rend
  donc la course **sûre écran allumé** (voir ci-dessous), enregistre ces moments comme des interruptions et ne comble
  jamais le trou.
- **Écran allumé.** La fonction Wake Lock garde l'écran allumé dans certaines conditions seulement (page visible, pas
  d'économie d'énergie selon les navigateurs), jamais après un verrouillage manuel.
- **Annonces vocales.** Elles ne sont pas garanties écran verrouillé.
- **Notification d'interruption.** Elle n'apparaît que si le site a la permission des notifications. La course ne la
  demande jamais d'elle-même : sur Android, la liste pour Chrome propose « Me prévenir si le suivi s'arrête », qui la
  demande au toucher (voir plus bas).
- **Stockage.** Le stockage persistant est demandé au navigateur, mais un stockage navigateur peut être effacé (espace
  disque, navigation privée, nettoyage). « Non synchronisée » ne veut pas dire « non sauvegardée ».
- **Applications.** Les applications SahaFit enregistrent le GPS écran verrouillé : `service/native-location-provider.ts`
  (`@capgo/background-geolocation`, service au premier plan avec une notification sur Android, mode « location » en
  arrière-plan sur iOS), choisi par `getLocationProvider()` dans l'application. Ni l'écran noir, ni la notification
  d'interruption, ni la liste pour Chrome n'y apparaissent : on y verrouille simplement le téléphone. L'application
  iPhone ne mentionne jamais l'application Android.

## Podomètre des applications

Les pages ne reçoivent plus aucun mouvement écran verrouillé : avec les capteurs de mouvement, une course faite
téléphone en poche affichait « Pas : PARTIEL, les capteurs couvrent 11 % de la durée active ». Les applications
comptent donc avec le podomètre du téléphone (`service/native-step-provider.ts`, `@capgo/capacitor-pedometer` 8.0.43) :

- **Où.** Seulement dans une version de l'application qui contient le plugin (`Capacitor.isPluginAvailable`) et sur un
  téléphone qui a un capteur de pas. Le site, l'APK 1.1.1 et l'iPhone 1.0.0 (3) déjà installés gardent les capteurs de
  mouvement. Le paquet n'est jamais importé par le site : `registerPlugin("CapacitorPedometer")`
  avec une interface locale, et aucune promesse n'est résolue avec l'objet du plugin (il répond à `then`).
- **Autorisation.** « Activité physique » sur Android, « Mouvements et forme » sur iPhone, demandée une fois par
  ouverture de l'application : en touchant « Préparer le GPS » (avant la position, jamais deux dialogues à la fois),
  ou « Démarrer » sur tapis. Le panneau « Avant de partir » l'annonce (« Podomètre du téléphone »). Refusée : les pas
  sont estimés par les mouvements, écran allumé seulement, et le panneau dit où l'autoriser (iPhone : Réglages ›
  Confidentialité et sécurité › Mouvements et forme, d'abord l'interrupteur général « Suivi de la forme », puis
  SahaFit). La page de téléchargement de l'APK demande aussi d'autoriser « Activité physique » après l'installation.
  Un podomètre qui ne démarre pas (autorisation retirée entre-temps) passe la main aux mouvements.
- **Android 7 à 9.** L'autorisation « Activité physique » n'existe qu'à partir d'Android 10 : avant, le plugin répond
  « à demander » pour toujours alors que la demande répond « autorisée » sans dialogue. Une réponse « autorisée » de
  la demande vaut donc pour toute la page (sauf si le système dit ensuite « refusée »), et sur Android 7, 8 ou 9
  (d'après l'agent utilisateur) le panneau l'affiche autorisée d'emblée, sans expliquer de dialogue qui ne viendra pas.
- **Total frais, total en retard.** Le total du podomètre n'est sûr que s'il est arrivé après le dernier passage de
  la page en arrière-plan ou au premier plan : l'heure de mise en arrière-plan est notée pour tout type de position
  (pas seulement le GPS du navigateur), celle du retour aussi. Tant qu'aucun relevé n'est arrivé depuis, le total est
  « en retard » : aucun relevé qui ferme un intervalle n'est écrit (seul le total 0 du départ du podomètre, exact, peut
  l'être), la référence reste, et le premier total frais ferme tout l'écart d'un coup, compté et couvert. Une mise en
  arrière-plan avec un total frais écrit un relevé juste avant. Page cachée, même frais, le total n'est sûr que
  jusqu'au dernier relevé reçu : le système peut cesser de les transmettre en cours de verrouillage (Android corrigé
  compris), si bien que les relevés écrits page cachée, et celui du retour, sont datés de ce dernier relevé (s'il
  vient après le dernier relevé écrit), jamais de l'instant présent. Sans total frais avant une pause touchée, la fin
  ou une reprise après fermeture de la page, l'écart depuis le dernier relevé n'est ni compté ni couvert (avant une
  pause automatique, le podomètre garde l'intervalle jusqu'au prochain total frais, voir « Intervalle gardé à travers
  une pause automatique ») : le récapitulatif affiche « Partiel » avec la vraie couverture. Ces règles ne dépendent
  d'aucune version du plugin : un vieux build ou un téléphone qui cesse de transmettre n'annonce jamais une
  couverture qu'il n'a pas.
- **Origine.** Le premier relevé (0 pas) est daté du moment où le podomètre commence à compter : le début de la
  mesure sur iPhone (son premier relevé peut n'arriver qu'après un verrouillage, avec tous les pas faits depuis),
  son premier relevé sur Android (rien n'est compté avant : un Android verrouillé avant ce premier relevé ne compte
  pas les pas faits jusque-là, et le récapitulatif dit « Partiel »). Cette origine ne recule ni n'avance avec le
  temps passé sans relevé : un verrouillage avant le premier relevé ne donne jamais une cadence absurde. Une reprise
  avant le premier relevé de l'iPhone abandonne cette origine (le premier total compterait la pause) : ce total
  devient la nouvelle référence.
- **Comptage écran verrouillé.** L'application Android garde le podomètre à l'écoute écran verrouillé (plugin
  corrigé) : ses relevés arrivent en arrière-plan, tant que le système les transmet, et le total reste frais. Le
  plugin corrigé demande aussi au capteur, toutes les 5 secondes, les pas qu'il retient : certains téléphones ne les
  livrent sinon que par paquets, à plusieurs minutes d'intervalle (voir docs/app-android.md). Avec le plugin tel que
  publié, Android ne transmet rien tant que l'écran est éteint, puis le premier relevé après le déverrouillage
  apporte tous les pas comptés entre-temps. Sur iPhone les relevés s'arrêtent en arrière-plan et le total rattrape
  son retard au retour ; le système garde l'historique (`getMeasurement`). Les pas faits pendant une pause ne sont
  pas comptés (sauf les quelques pas sur place d'une reprise automatique, et ceux d'un intervalle gardé à travers une
  pause automatique, voir « Limites connues »).
- **Données.** Le podomètre « a des données » à partir de son premier relevé de ce départ. Un podomètre qui ne
  transmet jamais rien affiche les pas « indisponibles » après 3 s, sans aucun relevé écrit ; ils redeviennent actifs
  à son premier relevé. Aucun comptage exact n'est demandé avant ce premier relevé (pause, fin, pause automatique) :
  une séance sans relevé reste « indisponible », jamais « Mesuré » par la seule réponse de la fin.
- **Fin de course.** La fin attend au plus 1,5 s le dernier total (GPS déjà coupé, « Enregistrement… » affiché) :
  sur Android le premier relevé après le retour quand le total est en retard (avec une application dont le module a
  `flush`, voir docs/app-android.md, le rattrapage demande au capteur les pas qu'il retient : le total est complet
  jusqu'à la demande, sans attendre un pas), sur iPhone toujours (après un premier relevé) le nombre exact de pas
  depuis le départ, demandé au système et écrit comme un relevé ordinaire (le rejeu donne le même résultat). Le
  dernier relevé et la fin sont datés de l'appui. Sans réponse dans ce délai, aucun relevé n'est écrit avec le total
  en retard : l'écart depuis le dernier relevé frais n'est pas couvert. Sur iPhone, dont les relevés ont 2 à 3 s de
  retard même page visible, le dernier relevé est alors daté de la dernière mise à jour reçue, jamais de l'appui : la
  couverture s'arrête là. Fin touchée pendant une pause automatique : le dernier relevé du podomètre est écrit aussi,
  après le même rattrapage et daté par les mêmes règles ; reçu pendant la pause, il ne compte rien par lui-même, mais
  ferme un intervalle gardé à travers la pause (voir plus bas). Rien de tel pendant une pause touchée ni pour les
  capteurs de mouvement.
- **Pause touchée** : le même rattrapage de 1,5 s au plus que pour la fin, le relevé et la pause datés de l'appui.
  Sur Android seulement quand le total est en retard (juste après un déverrouillage : avec le plugin corrigé il est
  frais, la pause est immédiate). Sur iPhone à chaque pause, page visible comprise : ses relevés ont 2 à 3 s de
  retard, le nombre exact jusqu'à l'appui les compte. Pendant l'attente, les commandes sont ignorées (une deuxième
  pause, un tour), une fin touchée attend la pause, et les positions et changements de page reçus sont appliqués
  après la pause. Sans réponse de l'iPhone, le relevé est daté de sa dernière mise à jour, comme pour la fin.
- **Reprise touchée** : sur iPhone, le même rattrapage (au plus 1,5 s, la course en attente comme pour une pause)
  demande le nombre exact jusqu'à l'appui ; la référence de la reprise est datée de l'appui avec ce total. Ses
  relevés en retard n'ont pas encore apporté les derniers pas de la pause : pris comme référence, ils seraient comptés
  après la reprise. Sans réponse dans ce délai, la référence est le relevé du moment. Sur Android rien n'est attendu :
  avec un total en retard, la référence attend le premier total frais.
- **Pause automatique décidée écran verrouillé** (ou dont l'arrêt n'a pas été vu en entier : page revenue sans relevé
  écrit depuis). Sur iPhone, quel que soit le total, les pas sont fermés au début de l'arrêt (`since`) avec le nombre
  exact demandé au système jusqu'à ce moment (la course attend au plus 1,5 s, comme pour une pause touchée ; la
  réponse est écrite comme un relevé ordinaire, et gardée comme total de ce moment pour la reprise). Sans cette
  réponse, et sur Android, quand la page est cachée ou le total en retard : le total du dernier relevé, daté de ce
  relevé, s'il est arrivé avant `since` ; sinon le dernier total connu à `since` ou avant (l'historique des relevés
  reçus), daté de son propre relevé, jamais de `since` : le système a pu retenir les relevés de l'écran verrouillé, et
  un lot livré après `since` ne dit pas combien de ses pas ont été faits avant. Android ne garde pas d'historique :
  l'intervalle ouvert depuis son dernier relevé n'est pas fermé à l'arrêt, il est gardé à travers la pause (voir
  ci-dessous). Page visible avec un total frais (Android) : le relevé du moment, comme avant.
- **Intervalle gardé à travers une pause automatique** (`run-engine-5`, `model/engine/steps.ts`). Quand le dernier
  relevé d'avant l'arrêt est daté avant son début (`since`), aucun total frais n'a fermé l'intervalle (page cachée,
  total en retard) et le podomètre a compté ces pas. Le moteur garde alors cette référence pendant la pause et retient
  la fenêtre de la pause (du `since` de la pause à celui de la reprise) : le prochain relevé compté ferme tout
  l'intervalle. Sa couverture est l'intervalle moins le temps des pauses qu'il traverse (plusieurs pauses peuvent
  passer avant un total frais), et tous ses pas sont comptés tant qu'ils tiennent dans 250 pas par minute de ce temps
  actif (`MAX_CARRIED_CADENCE_SPM`) : une pause automatique veut dire que le GPS n'a vu aucun déplacement, pas
  qu'aucun pas n'a été fait, et les pas sur place de l'arrêt sont comptés avec la marche jusqu'à cette cadence.
  Au-delà, ils ont été faits pendant la pause (un magasin, la maison avant la fin) : l'intervalle n'est ni compté ni
  couvert, comme avant. À la reprise, un relevé reçu pendant la pause, daté au plus tard du départ et pas plus bas
  que la référence, ferme l'intervalle et devient la référence ; sinon la référence reste. Au-delà de 10 minutes de
  pause cumulées dans l'intervalle (`MAX_CARRIED_PAUSE_MS`), la référence est abandonnée à la reprise (ou à la fin),
  comme avant : un long arrêt peut cacher beaucoup de pas sur place. Une fin pendant la pause ferme l'intervalle avec
  le relevé écrit pour la fin (la pause comptée jusqu'à lui). Une pause touchée pendant la pause automatique, une
  reprise touchée, une reprise après fermeture ou un nouveau départ du podomètre coupent la référence, comme avant ;
  une référence datée après le début de l'arrêt (intervalle fermé par un total frais) aussi. Dans tous les cas, un
  intervalle qui part d'un relevé daté dans une pause (relevé reçu pendant la pause, ou écrit après la reprise mais
  daté d'un relevé d'avant son `since`) ne couvre que le temps actif, avec la même limite de cadence. Les capteurs de
  mouvement ne sont pas concernés : mêmes chiffres qu'avant.
- **Reprise automatique** (datée du départ, `since`, avant sa décision) : le relevé de référence daté du départ, avec
  le total de ce moment, n'est écrit que si la page est restée visible depuis le dernier relevé reçu avant le départ
  (aucun passage en arrière-plan ni retour depuis) ; les pas du départ sont alors comptés comme sa distance. Pour le
  podomètre c'est un relevé ordinaire : il ferme l'intervalle gardé à travers la pause s'il y en a un (ci-dessus ;
  écran déverrouillé pendant l'arrêt, par exemple, le lot retenu arrivé avant le départ), sinon il est la référence.
  Page cachée (les relevés retenus par le système arrivent avec les pas de la pause, ou ne viennent plus) ou revenue
  depuis : le premier relevé après la reprise ferme l'intervalle gardé à travers la pause s'il y en a un (ci-dessus),
  sinon il est la référence, comme après une reprise touchée. Sans intervalle gardé, les pas de la pause ne sont pas
  comptés (à quelques pas sur place près, voir « Limites connues »). Les pas d'avant l'arrêt ne sont jamais comptés
  deux fois, et aucun lot retenu ne fait de cadence absurde : le temps de la pause n'est pas couvert, et un intervalle
  qui la traverse avec plus de 250 pas par minute de temps actif n'est pas compté (ci-dessus).
- **Cadence.** Android : calculée sur les 10 dernières secondes de relevés, jamais à partir du saut d'un
  déverrouillage. iPhone : celle du système. Page cachée : la pause automatique ne reçoit aucune cadence (inconnue,
  pas « à l'arrêt »), même quand le plugin corrigé transmet encore des relevés.
- **Limites connues.**
  - Un relevé arrivé à la même milliseconde qu'un passage en arrière-plan ou au premier plan compte comme en retard.
  - Le total d'Android qui arrive après l'appui d'une fin ou d'une pause peut contenir les pas faits après l'appui
    (ils sont attribués à l'appui) ; sur iPhone le compte exact s'arrête à l'appui.
  - Page cachée, la couverture s'arrête au dernier relevé reçu, même quand le système en transmet encore (Android
    corrigé) : immobile écran verrouillé (aucun pas, donc aucun relevé), le temps depuis ce relevé n'est couvert que
    si un relevé arrive après le retour avant une pause touchée ou la fin (avant une pause automatique, l'intervalle
    est gardé jusqu'au prochain total frais). Quand le système a cessé de transmettre en cours de verrouillage, les
    pas faits depuis ne sont comptés que par ce relevé (Android) ou par le nombre exact de l'iPhone ; sinon
    « Partiel », jamais « Mesuré » avec des pas manquants.
  - Avec une application compilée avant le correctif `flush` (1.2.0 comprise), ou quand le capteur ne répond pas à
    sa demande, juste après un déverrouillage, une pause ou une fin touchée immobile attend jusqu'à 1,5 s un relevé
    d'Android, qui ne vient qu'au pas suivant : l'écart depuis le dernier relevé reçu (écran verrouillé, avec le
    plugin corrigé ; la mise en arrière-plan, sans lui) n'est alors pas couvert.
  - Une pause, une fin ou une pause automatique avant le premier relevé de l'iPhone ne demande aucun nombre exact :
    les pas faits jusque-là ne sont pas comptés (après une reprise, seulement ceux qui suivent le premier relevé).
  - Une pause automatique page visible sur iPhone prend le total du moment de la décision (quelques secondes après
    l'arrêt, les relevés en retard sont alors arrivés), sans nombre exact.
  - Une reprise (manuelle ou automatique) avec un total en retard, ou une reprise automatique page cachée ou revenue
    depuis le dernier relevé d'avant le départ, ne prend sa référence qu'au premier total qui suit : les pas entre la
    reprise et ce total ne sont pas comptés, ce temps n'est pas couvert. Sauf pour une reprise automatique dont
    l'intervalle d'avant l'arrêt est gardé (podomètre) : ce total ferme alors tout l'intervalle, départ compris.
  - Sur iPhone, quand le système ne répond pas au nombre exact (pause, fin, reprise), ses relevés gardent leurs 2 à
    3 s de retard : la couverture s'arrête au dernier relevé reçu, mais les pas de ces dernières secondes manquent à
    chaque arrêt ainsi fermé. Sur une course de quelques minutes c'est peu ; sur moins d'une minute, cela peut dépasser
    10 % des pas avec une couverture au-dessus de 90 %.
  - Pendant une pause automatique écran verrouillé, Android ne sépare pas les quelques pas de l'arrêt.
  - Les pas d'un intervalle gardé à travers une pause automatique (Android qui livre ses relevés par lots écran
    verrouillé, un total en retard à l'arrêt, ou le dernier relevé d'une page cachée, une seconde avant l'arrêt) sont
    comptés comme des pas de marche : les pas sur place pendant l'arrêt y sont inclus tant que l'intervalle ne dépasse
    pas 250 pas par minute de temps actif. Un lot de 4 minutes de marche à 100 pas par minute peut ainsi contenir
    jusqu'à 600 pas sur place. Au-delà de cette cadence, ou de 10 minutes de pause dans l'intervalle, l'intervalle
    n'est ni compté ni couvert (la couverture le dit ; « Partiel » sous 90 % de la durée active).
  - Les relevés écrits entre le début d'un arrêt et la décision de la pause automatique (quelques secondes, page
    visible) restent couverts, bien que ce temps soit en pause : la couverture peut en être surestimée de quelques
    secondes (elle est plafonnée à 100 %).
  - Pas sur place autour d'une pause automatique (piétiner à un feu) : sur iPhone page visible, la référence de la
    reprise vient d'un relevé en retard de 2 à 3 s ; écran verrouillé, les relevés datés entre l'arrêt et la décision
    de pause restent comptés. Quelques pas de la pause (au plus une dizaine par reprise) peuvent alors être comptés ;
    la couverture reste exacte.
  - Sur iPhone, quand le nombre exact ne répond pas à une reprise touchée, la référence est le total en retard de ce
    moment : les pas des 2 à 3 dernières secondes de la pause peuvent être comptés. CMPedometer répond normalement en
    quelques millisecondes : ce cas reste théorique.
  - Les noms des réglages de l'iPhone (« Suivi de la forme » et ses traductions) et d'Android (« Activité physique »)
    sont ceux connus des systèmes français et anglais ; les autres langues sont à vérifier sur un appareil.

## Course dans un navigateur (site ou PWA)

- **Écran allumé dès la préparation.** Avec l'option « Garder l'écran allumé » (activée par défaut), le Wake Lock est
  demandé dès « Préparer le GPS » (un téléphone qui se met en veille pendant la recherche du signal arrête le GPS),
  gardé au départ, et rendu si la préparation est annulée ou s'arrête d'elle-même. Libéré par le navigateur alors que
  la page reste visible (économie d'énergie activée en route), il est redemandé aussitôt ; refusé, il est redemandé au
  prochain toucher de l'écran. Perdu pendant l'enregistrement, page visible, sans pouvoir être repris : vibration, puis
  la voix (ou un bip si les annonces vocales sont coupées), et l'avis « L'écran peut s'éteindre »
  (`service/wake-lock.ts`, `service/run-tracker.ts`). L'écran noir verrouillé garde aussi le Wake Lock, même option
  coupée (voir ci-dessous).
- **Écran noir** (`ui/live/black-screen.tsx`, `ui/live/use-black-screen.ts`) :
  - Un calque noir pur (#000) au-dessus de tout, barre de navigation comprise. Il ne montre que le temps, la distance
    et l'allure du moment, en grands chiffres atténués : un écran OLED ne dépense presque rien pour le noir. Les
    chiffres se décalent de quelques pixels chaque minute contre le marquage de l'écran (sans animation avec « réduire
    les animations »).
  - Toutes les touches arrivent sur le calque et ne font rien : rien en poche ne met en pause, ne marque un tour ou ne
    coupe la voix. Le premier toucher affiche « Maintiens pour déverrouiller ». Pour sortir : maintenir 1,5 s le bouton
    Déverrouiller (plus long que Terminer, 1,2 s).
  - On y entre par le grand bouton « Écran noir » de l'écran de course. Il s'active seul après 20 s sans toucher pendant
    l'enregistrement, sur un écran tactile (`pointer: coarse`) et sur le site seulement ; ce délai ne court pas page
    cachée (écran éteint, autre application) et repart de zéro au retour : on retrouve l'écran de course et son
    bandeau d'interruption, jamais un écran noir à déverrouiller d'abord (`createAutoEnterTimer`,
    `ui/live/black-screen-model.ts`). Le plein écran est demandé quand le navigateur le permet, et quitté au
    déverrouillage.
  - Tant qu'il est verrouillé, le Wake Lock est tenu quelle que soit l'option « Garder l'écran allumé »
    (`tracker.holdScreen(true)`, demandé dans le toucher du bouton, ce qui lui donne le plus de chances après un refus),
    sans changer l'option enregistrée ; au déverrouillage, l'option décide de nouveau. Perdu pendant ce temps : la même
    alerte que ci-dessus. C'est ce qui rend vrai « l'écran noir le garde allumé » des textes (quand le navigateur le
    permet ; sinon l'écran noir affiche « L'écran peut s'éteindre »).
  - La page reste visible : le GPS, le Wake Lock et les annonces vocales continuent. Pour les lecteurs d'écran, c'est
    une boîte de dialogue modale : le reste de la page est inerte, le focus reste sur le bouton, l'entrée est annoncée.
- **Interruption en direct** :
  - Page cachée pendant l'enregistrement (ou pendant une pause automatique, qui ne peut pas finir sans position) :
    notification système « Ta course n'est plus suivie : reviens dans SahaFit », avec vibration, par le service worker,
    si la permission est accordée (`service/interruption-notice.ts`). Une seule à la fois (tag), retirée au retour, et
    aussi quand une course est démarrée, reprise, terminée avec les données disponibles ou supprimée dans une page
    visible : un onglet supprimé en arrière-plan puis rechargé laisserait sinon dans la barre de notifications celle de
    la page disparue, à propos d'une course déjà terminée ou supprimée (elle est fermée par son tag, quelle que soit la
    page qui l'a montrée). La toucher ramène la page de la course sans la recharger (`public/sw.js`,
    `data.focusOnly` : la course vit dans cette page, un rechargement l'arrêterait).
  - Une autre notification touchée pendant la course (alertes coach, Web Push) ne recharge pas non plus la page : le
    service worker met une fenêtre du site au premier plan et lui demande la page (`notification-navigate`), que la page
    ouvre avec le routeur Next (`src/features/push/ui/notification-navigation.tsx`, monté par `RunBackgroundServices`).
    Pendant une course en cours ou en pause, le coureur reste sur son écran et un petit avis « Nouvelle notification :
    ta course continue ici » propose la page (sous l'écran noir, qui couvre tout). L'avis appartient à cette course : il
    disparaît quand elle est terminée ou supprimée (`src/features/push/model/held-notification.ts`), il ne reste ni sur
    le récapitulatif ni sur les pages suivantes, et une course suivante ne le fait pas revenir. Sans fenêtre du site, une nouvelle
    est ouverte comme avant. Seule une page du site est ouverte : l'adresse est résolue puis son origine comparée
    (`/\evil.com` mène à un autre site, c'est la racine du site qui s'ouvre).
  - Au retour, si aucune position n'est arrivée pendant plus de 12 s : un bandeau en haut de l'écran de course donne
    la durée de l'interruption et la distance à vol d'oiseau non comptée, prises dans l'interruption (`signal_lost`) que
    le moteur enregistre à la première position après le retour : seules comptent celles enregistrées après le retour,
    jamais un trou plus court survenu pendant que le navigateur envoyait encore des positions à la page cachée. Avant
    cette position, il affiche la durée passée hors de la page et « en attente d'une position GPS ». Une courte annonce (selon le réglage des annonces vocales)
    et une vibration l'accompagnent. Sur Android, le bandeau propose l'application Android.
  - Rien ne change dans les données : la ligne droite n'est jamais comptée, l'algorithme, `RUN_ALGORITHM_VERSION` et
    le contenu envoyé au serveur sont les mêmes ; le récapitulatif liste la même interruption.
- **Avant de partir, sur Android** (`ui/setup/android-web-checklist.tsx`, site seulement, quand le user agent contient
  « Android ») : une carte « Pour une course bien suivie dans Chrome » avant « Préparer le GPS » : garder SahaFit à
  l'écran (écran noir, jamais le bouton de verrouillage), lancer la musique avant de partir et la piloter avec les
  écouteurs, désactiver l'économie d'énergie, baisser la luminosité, et pour un GPS qui continue écran éteint le lien
  vers `/{langue}/android` (l'APK). Le bouton « Me prévenir si le suivi s'arrête » demande, dans le toucher, la
  permission des notifications dont l'alerte d'interruption a besoin (`ui/setup/notification-permission.ts`) : affiché
  seulement si l'API Notification existe et que la permission n'est pas encore décidée, il laisse ensuite un court
  état (alerte activée, ou notifications bloquées à autoriser dans les paramètres du site). Il n'abonne à rien : les
  notifications Web Push et leur réglage restent à part. « J'ai compris » la replie sur cet appareil (localStorage) ; un
  lien la rouvre.
  L'avis web y prend sa version Android ; les autres navigateurs gardent l'avis général, qui parle du navigateur et non
  d'une « version web » sous-entendant une application que le membre n'a pas.

## Fonctionnement sans réseau et sur plusieurs onglets

- **Session injoignable.** Si la vérification de connexion échoue (hors ligne, erreur serveur), le module ne bloque
  jamais : il utilise le dernier compte confirmé sur l'appareil, ou le mode invité si aucun ne l'a été. L'envoi au
  serveur exige toujours une vraie session. La session est redemandée quand le réseau revient.
- **Récapitulatif hors ligne.** Le récapitulatif s'ouvre à l'adresse `/{langue}/running?run=<id>`, servie par la page
  Course déjà en cache. Les anciennes adresses `/running/<id>` redirigent vers elle hors ligne.
- **Préparation du GPS.** Elle s'arrête d'elle-même après 10 min sans départ, ou après 2 min en arrière-plan.
- **Un seul enregistrement par navigateur.** Un deuxième onglet ou une deuxième fenêtre affiche « Une course est en
  cours dans un autre onglet » et refuse d'en démarrer une autre.
- **Historique.** Les courses de l'appareil s'affichent tout de suite. Celles du compte arrivent ensuite, avec des
  délais maximaux sur chaque requête. Une course supprimée sur un autre appareil est retirée de celui-ci après
  vérification auprès du serveur. Une course dont la suppression n'est pas encore envoyée n'est plus affichée.
- **Compte de la page.** Chaque requête indique le compte de la page. Le serveur refuse (409) si le cookie désigne un
  autre compte, par exemple un onglet resté ouvert après un changement de compte.
- **Distance du tapis.** Une distance saisie est refusée si la vitesse moyenne dépasse 30 km/h.

## Carte

- **Tuiles.** Leaflet et les tuiles OpenStreetMap standard, avec l'attribution. L'adresse des tuiles se change avec
  `NEXT_PUBLIC_MAP_TILE_URL` (et `NEXT_PUBLIC_MAP_ATTRIBUTION`) pour passer à un fournisseur commercial si le trafic
  augmente. La politique d'OpenStreetMap interdit le téléchargement massif : il n'y a donc pas de fond de carte hors
  ligne.
- **Panne de carte.** Sans fond de carte, le tracé est dessiné sans tuiles. Une panne de carte n'interrompt jamais
  l'enregistrement.
- **Tracé.** Il n'est jamais recalé sur les routes.

## Confidentialité

- **Visibilité.** Les séances sont privées. La position n'est utilisée que pendant une séance.
- **Journaux.** Aucune coordonnée, aucun poids et aucune donnée personnelle n'est écrit dans les journaux ou envoyé
  aux outils d'analyse.
- **Partage.** Il envoie un résumé sans parcours. La trace n'est ajoutée que sur demande, avec les 200 premiers et
  derniers mètres masqués.
- **Comptes.** Sur un appareil partagé, les courses d'un autre compte ne sont ni affichées ni envoyées avec le compte
  connecté. Une course faite sans compte reste sur l'appareil jusqu'à ce qu'on l'associe à un compte.
- **Retrait du consentement santé.** Retirer ce consentement dans le profil efface le poids enregistré dans les
  courses, sur le serveur et sur l'appareil. Les calories déjà estimées sont gardées.

## Tests automatisés

`pnpm test` lance les tests déterministes du modèle :
- unités, distances, allures, pauses, tours ;
- calories, sources de pas, changements d'état ;
- sauts, doublons, désordre, interruptions ;
- rejouer le journal donne les mêmes chiffres que le suivi en direct.

Il lance aussi les tests du stockage (fake-indexeddb), de la synchronisation (fetch simulé), des décisions du serveur,
du service worker, et des limites du navigateur (`service/run-tracker-browser.test.ts` : écran allumé dès la
préparation, alerte quand il est perdu, notification et bandeau d'interruption, rien de tel dans l'application ni sur
tapis). Au 12 octobre 2026, `npx vitest run src/features/running` : 70 fichiers, 653 tests, tous verts.

## Tests de bout en bout SIMULÉS (23 septembre 2026)

Ces tests ont été faits dans Chrome sans interface, sur la version de production lancée en local, avec un écran de
téléphone émulé (390 × 844). Le GPS était simulé : une position par seconde sur une boucle de 1 km, à 3 m/s, précision
6 m. **Ce n'est pas une validation terrain.** 22 vérifications sur 22 sont passées :

| Scénario | Résultat |
|---|---|
| Préparation, GPS stable, départ | OK |
| Écran en course après 2 min | 356 m mesurés pour 360 m, durée 2:01, allure 5:37 |
| Pause manuelle de 60 m, reprise, tour | les 60 m ne sont pas comptés, et la reprise ouvre un nouveau segment |
| Navigation vers Outils puis retour | mini-barre visible, même course, aucun doublon |
| Fin (appui maintenu), récapitulatif | 572 m mesurés pour 579 m (−1,2 %) |
| Exports | GPX avec 2 segments (193 points), CSV de 31 lignes |
| Historique | une seule course, totaux affichés |
| Application fermée en pleine course, puis rouverte | carte de reprise, même identifiant, 198 m pour 210 m enregistrés, les 60 m non observés ne sont pas inventés, interruption affichée |
| Fin de course sans réseau | le récapitulatif s'ouvre, 174 m pour 180 m, « Enregistrée sur cet appareil » |
| Tapis | 2,5 km en 16 s refusés (plus de 30 km/h), 50 m acceptés et marqués « Saisie manuelle » |
| Localisation refusée | message expliquant comment la réactiver |
| Session injoignable au démarrage | l'écran de préparation s'affiche quand même |
| Arabe | droite à gauche, aucun débordement horizontal, textes traduits |

Non couvert par ces simulations : GPS réel, capteurs de mouvement réels (les pas), verrouillage de l'écran,
économie d'énergie, installation de la PWA, synchronisation avec un vrai compte (couverte par des tests
d'intégration avec une base simulée).

## Recette sur téléphone réel (à faire)

Les essais ci-dessous sont physiques. Une simulation dans un navigateur ne les remplace pas.

### Matrice

| Appareil | Système | Navigateur | Mode | Testé | Résultat |
|---|---|---|---|---|---|
| (à compléter) | Android … | Chrome … | onglet | Non testé sur appareil réel | |
| (à compléter) | Android … | Chrome … | PWA installée | Non testé sur appareil réel | |
| (à compléter) | iOS … | Safari … | onglet | Non testé sur appareil réel | |
| (à compléter) | iOS … | Safari … | PWA sur l'écran d'accueil | Non testé sur appareil réel | |

### Protocole

1. **Distance connue, ligne droite.** Sur une piste d'athlétisme ou un segment mesuré (au moins 400 m), en extérieur
   dégagé, écran visible, faire 3 passages. Noter la distance mesurée et l'écart en %. Objectif : moins de 5 %, puis
   3 % ou moins.
2. **Distance connue avec virages.** Faire 4 tours de piste (1 600 m en couloir 1). Noter l'écart.
3. **Immobile.** Rester 5 min immobile, le module en enregistrement et la pause automatique désactivée. La distance
   doit rester sous 25 m. Refaire le test avec la pause automatique : une pause doit se déclencher, sans reprise
   intempestive.
4. **Pause et reprise.** Mettre en pause 1 min en marchant 100 m. Cette distance ne doit pas être comptée, et la
   reprise doit ouvrir un nouveau segment.
5. **Pas.** Compter 200 pas à la main, téléphone en main, puis en poche, puis au brassard. Noter l'écart pour chaque
   position et le modèle de téléphone. Dans l'application avec le podomètre : refaire le test écran verrouillé
   (5 min de marche, téléphone en poche) ; le récapitulatif doit afficher « Mesuré, Podomètre du téléphone », sans
   « Partiel ». Refuser l'autorisation : les pas doivent être « estimés par les mouvements du téléphone ».
6. **Interruptions.** Pendant une course, séparément :
   - changer d'application 30 s ;
   - verrouiller l'écran 30 s ;
   - activer l'économie d'énergie.

   Vérifier que l'interruption apparaît dans le récapitulatif et qu'aucune distance n'est inventée. Dans Chrome sur
   Android, avec la permission des notifications : la notification « Ta course n'est plus suivie » arrive (avec
   vibration) dès l'écran éteint, la toucher ramène la course sans la recharger, et au retour le bandeau donne la durée
   et la distance à vol d'oiseau, avec une annonce et une vibration. Toucher pendant la course une alerte coach (Web
   Push) : la course n'est ni rechargée ni quittée, un avis propose la page.
7. **Fermeture.** Fermer l'application pendant une course, la rouvrir, puis choisir « Reprendre ». L'identifiant doit
   être conservé, sans doublon, avec une interruption visible. Refaire le test avec « Terminer avec les données
   disponibles ».
8. **Réseau.** Terminer une course en mode avion. La séance doit s'afficher « Synchronisation en attente », puis
   « Synchronisée » après le retour du réseau, sans doublon.
9. **Autorisations.** Refuser la localisation, puis la réactiver dans les réglages. Refuser les capteurs de mouvement
   sur iOS : la course doit fonctionner sans les pas.
10. **Écran noir (Chrome sur Android).** Courir 10 min téléphone en poche, écran noir activé (à la main, puis seul après
    20 s sans toucher) : aucune pause, aucun tour ni changement de réglage dû aux touches de la poche, les annonces
    vocales continuent, le parcours n'a pas d'interruption. Refaire le test avec « Garder l'écran allumé » coupé :
    l'écran reste allumé tant que l'écran noir est verrouillé. Le déverrouillage demande bien 1,5 s d'appui. Vérifier que
    les chiffres se décalent chaque minute et que TalkBack annonce l'écran noir.
11. **Économie d'énergie (Chrome sur Android).** L'activer pendant une course : l'alerte « l'écran peut s'éteindre »
    (vibration, voix ou bip) doit arriver si le navigateur rend l'écran, et toucher l'écran doit le redemander.
