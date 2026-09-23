# Module Course (Running)

Suivi GPS d'une course dans la version web (PWA) de SahaFit. Ce document décrit le fonctionnement, les limites et
la recette sur téléphone réel. Le code est dans `src/features/running/`. Les routes sont `app/[locale]/(app)/running/`
et `app/api/running/`.

## Ce que fait le module

- **Préparer** : course libre, objectif de distance ou de durée, fractionné, ou tapis (sans GPS). L'écran de
  préparation montre l'état du GPS et sa précision, la disponibilité des pas, l'état de la sauvegarde locale et le
  poids utilisé pour les calories.
- **Pendant la course** :
  - Mesures : distance, durée et allure, puis calories actives estimées, pas, cadence, progression et carte.
  - Commandes : Pause et Reprendre, Tour, et Terminer (appui maintenu 1,2 s).
  - Options : pause automatique (sauf en fractionné), annonces vocales, écran maintenu allumé.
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
| Service | `service/` | Fournisseurs de position et de pas, orchestrateur de séance, écran allumé, annonces |
| Interface | `ui/` | Préparation, écran de course, récapitulatif, historique, carte |

Une séance est un **journal d'enregistrements** (événements, positions GPS, relevés de pas) numérotés par un même
compteur `seq`. Toutes les mesures sont **recalculées** en rejouant ce journal dans l'ordre (`replay`). La même
fonction sert pendant la course, après une reprise et sur le récapitulatif : les chiffres ne peuvent pas diverger.
Les valeurs internes sont en mètres, millisecondes et kilogrammes. La conversion ne se fait qu'à l'affichage.

## Moteur GPS (résumé)

Les seuils sont dans `model/config.ts` et `model/engine/odometer.ts` (version `run-engine-2`). Ce sont des paramètres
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
    - Capteur du téléphone : « Pas estimés par les mouvements du téléphone ».
    - À défaut, distance ÷ longueur d'un pas calibrée.
    - Sinon : indisponible.
    - Aucune longueur de pas n'est inventée.
11. **Export GPX** : l'heure de chaque point est celle du moteur (décalage d'horloge et recul corrigés), jamais avant
    le départ ni en arrière.

## Ce que la version web ne peut pas garantir

- **Suivi en arrière-plan.** Le navigateur peut suspendre le GPS dès que l'écran est verrouillé ou que l'on passe à une
  autre application. Le module le signale avant chaque course, enregistre ces moments comme des interruptions et
  ne comble jamais le trou. Ni le service worker, ni une notification, ni un son, ni l'écran allumé ne garantissent le
  GPS en arrière-plan.
- **Écran allumé.** La fonction Wake Lock garde l'écran allumé dans certaines conditions seulement, jamais après un
  verrouillage manuel.
- **Annonces vocales.** Elles ne sont pas garanties écran verrouillé.
- **Stockage.** Le stockage persistant est demandé au navigateur, mais un stockage navigateur peut être effacé (espace
  disque, navigation privée, nettoyage). « Non synchronisée » ne veut pas dire « non sauvegardée ».
- **Version native.** Une version native (Core Location sur iOS, service de localisation au premier plan sur Android)
  permettrait le suivi écran verrouillé. L'interface `LocationProvider` est prête pour un tel adaptateur, mais aucun
  n'existe aujourd'hui et l'application n'en affiche aucun.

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

Il lance aussi les tests du stockage (fake-indexeddb), de la synchronisation (fetch simulé) et des décisions du
serveur. Au 23 septembre 2026 : 68 fichiers, 631 tests, tous verts.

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
   position et le modèle de téléphone.
6. **Interruptions.** Pendant une course, séparément :
   - changer d'application 30 s ;
   - verrouiller l'écran 30 s ;
   - activer l'économie d'énergie.

   Vérifier que l'interruption apparaît dans le récapitulatif et qu'aucune distance n'est inventée.
7. **Fermeture.** Fermer l'application pendant une course, la rouvrir, puis choisir « Reprendre ». L'identifiant doit
   être conservé, sans doublon, avec une interruption visible. Refaire le test avec « Terminer avec les données
   disponibles ».
8. **Réseau.** Terminer une course en mode avion. La séance doit s'afficher « Synchronisation en attente », puis
   « Synchronisée » après le retour du réseau, sans doublon.
9. **Autorisations.** Refuser la localisation, puis la réactiver dans les réglages. Refuser les capteurs de mouvement
   sur iOS : la course doit fonctionner sans les pas.
