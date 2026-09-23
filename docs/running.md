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
  - Options : pause automatique, annonces vocales, écran maintenu allumé.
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

Les seuils sont dans `model/config.ts`. Ce sont des paramètres de conception à valider sur le terrain, pas des
garanties.

1. **Validation de chaque position** : coordonnées finies et dans les bornes, (0,0) refusé, précision négative refusée
   (une précision absente est acceptée). Une position est aussi refusée si c'est un doublon, si elle arrive dans le
   désordre, si c'est une position en cache (reçue plus de 30 s après son horodatage) ou si sa précision dépasse 75 m.
2. **Sauts** : un déplacement plus rapide que 12 m/s, marge de précision déduite, est un saut. Un point rejeté
   n'ajoute jamais de distance. Si 3 points cohérents confirment le nouvel endroit (sortie de tunnel, relocalisation),
   un nouveau segment commence : le suivi ne reste jamais bloqué.
3. **Segments** : un nouveau segment commence au départ, à chaque reprise, après 12 s sans position, après une
   relocalisation et après une réouverture de l'application. La distance n'est jamais comptée entre deux segments.
   Les zones non observées sont listées, jamais comblées.
4. **Lissage et distance** : un filtre de Kalman à vitesse constante lisse la trace. La distance (formule de Haversine)
   n'est ajoutée que lorsque la position lissée s'est éloignée d'au moins 3 à 10 m (selon la précision) du dernier
   point compté. Les petits déplacements lents s'additionnent, et le tremblement à l'arrêt n'est pas compté.
5. **Durées** : elles sont calculées à partir des horodatages des événements (départ, pauses, reprises, fin), jamais
   avec un compteur incrémenté chaque seconde.
   - Durée écoulée : du départ à la fin.
   - Durée active : durée écoulée moins les pauses.
   - Durée observée : temps couvert par les segments.
   - Durée en mouvement : temps observé à plus de 0,5 m/s.

   L'allure moyenne utilise la distance et la durée observée, qui couvrent exactement les mêmes intervalles.
6. **Tours** : un tour automatique par kilomètre, plus les tours manuels. Le passage de la limite est interpolé
   entre deux points. Un tour qui contient une interruption est marqué incomplet.
7. **Calories actives estimées** (`model/calories.ts`) :
   - Méthode : MET du Compendium 2011, marche et course, avec `kcal ≈ max(MET − 1, 0) × 3,5 × poids / 200 × minutes`.
   - Le calcul se fait par intervalle, à la vitesse de chaque intervalle.
   - Sans poids dans le profil : indisponible. Avec des interruptions : partiel.
   - Le poids utilisé est enregistré dans la séance.
8. **Pas** : une seule source par séance.
   - Capteur du téléphone : « Pas estimés par les mouvements du téléphone ».
   - À défaut, distance ÷ longueur d'un pas calibrée.
   - Sinon : indisponible.
   - Aucune longueur de pas n'est inventée.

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

## Tests automatisés

`pnpm test` lance les tests déterministes du modèle :
- unités, distances, allures, pauses, tours ;
- calories, sources de pas, changements d'état ;
- sauts, doublons, désordre, interruptions ;
- rejouer le journal donne les mêmes chiffres que le suivi en direct.

Il lance aussi les tests du stockage (fake-indexeddb), de la synchronisation (fetch simulé) et des décisions du
serveur.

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
