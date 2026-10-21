# Coach IA

Assistant conversationnel de SahaFit pour les membres (élèves et coachs). Il répond en s'appuyant sur le profil et
l'activité du membre, ouvre les modules de l'app (liens profonds) et fait remonter aux coachs et à l'équipe SahaFit
ce qui compte : douleurs, blessures, baisses de motivation, retours de séance, bugs de l'app.

- Page : `app/[locale]/(app)/ai-coach/` (réservée aux membres).
- Code : `src/features/ai-coach/` (modèle, serveur, interface) et `src/features/coach-alerts/` (alertes coach et admin).
- API : `app/api/ai-coach/` (chat en streaming, conversation, consentement).

## Architecture

| Couche | Fichiers | Rôle |
|---|---|---|
| Modèle (pur, testé) | `model/modules.ts` | Catalogue des modules ouvrables et construction des liens (jamais d'adresse venant du modèle). |
| | `model/protocol.ts` | Événements NDJSON du streaming, parseur côté client, types partagés. |
| | `model/prompts.ts` | Prompt système fixe, contexte membre, prompt de l'analyse. |
| | `model/signals.ts` | Types d'alertes, destinataires, regroupement, schéma de la sortie structurée de l'analyse. |
| | `model/quota.ts` | Messages : 20 offerts une seule fois au compte gratuit, 100 par mois en Premium (30 pendant l'essai), illimité admin ; ensuite les crédits IA. |
| Serveur | `server/member-context.server.ts` | Profil, IMC, séances, courses, programmes et mémoire IA du membre, relus à chaque message. |
| | `server/chat.server.ts` | Boucle de l'IA en streaming avec les outils `open_module` et `get_recent_activity`, sur la première clé IA qui répond. |
| | `server/analyzer.server.ts` | Analyse en tâche de fond du dernier message : alertes, mémoire, e-mail si urgent. |
| | `server/conversations.server.ts` | Conversations, messages, quota, consentement, effacement. |
| Routes | `app/api/ai-coach/chat` | `POST` : un message, réponse en NDJSON. |
| | `app/api/ai-coach/conversation` | `GET` : état du chat ; `DELETE` : effacer l'historique. |
| | `app/api/ai-coach/consent` | `POST` : acceptation des conditions. |
| Alertes | `app/[locale]/(app)/coach/alerts` | Alertes des élèves pour un coach. |
| | `app/[locale]/(admin)/admin/ai-signals` | Toutes les alertes pour l'équipe (bugs et détresse compris). |

## Base de données

Migration `20260929090000_add_ai_coach` :

- `ai_conversations`, `ai_messages` : l'historique (texte affiché, boutons de modules proposés, jetons consommés).
- `ai_member_context` : ce que le coach retient du membre (résumé, blessures en cours, motivation) et la date
  d'acceptation des conditions. Injecté dans chaque conversation.
- `ai_signals` : les alertes. Type (`injury`, `pain`, `demotivation`, `diet_slip`, `session_feedback`, `frustration`,
  `distress`, `bug`), gravité (`info`, `warning`, `urgent`), destinataires (`coach_and_admin` ou `admin`),
  statut (`open`, `acknowledged`, `resolved`), nombre d'occurrences.
- `ai_usage_days` : messages et jetons par membre et par jour (quota et suivi des coûts).

Le coach d'un élève est le propriétaire d'un programme que l'élève suit (`user_program_enrollments`), à condition
d'avoir un compte coach et une formule coach en cours : n'importe qui peut publier un programme ou choisir « coach » à
l'inscription. Sans formule, un compte coach ne reçoit ni ne voit aucune alerte (la page des alertes et la cloche
proposent les formules coach). Règle unique dans `server/signals.server.ts` (`isLiveCoach`, `coachesOf`,
`coachSignalsAccess`). Le chat ne présente comme « coach » que ce coach-là (`server/member-context.server.ts`) : l'auteur
d'un programme qui ne reçoit pas les alertes n'y est pas nommé.

Personne ne devient l'élève d'un coach sans l'avoir accepté : un programme envoyé par un coach
(`send-program.action.ts`) attend sous forme d'invitation (`program_invitations`), que le compte existe déjà ou soit
créé ensuite. Le membre l'accepte ou la refuse dans ses programmes ou sur la page du programme, après avoir lu que ce
coach verra son nom, son e-mail et pourra recevoir ses alertes (`program-invitations.ts`). Il n'est inscrit qu'en
acceptant.

## Déroulé d'un message

1. `POST /api/ai-coach/chat` vérifie la session, le consentement, une limite de 6 messages par minute et le quota :
   messages offerts une seule fois au compte gratuit, ou du mois en Premium (réservé avant l'appel, rendu si aucune
   réponse). Au-delà, un crédit IA paie le message.
2. Le message est enregistré, puis le serveur construit le prompt :
   - les instructions fixes (rôle, modules, règles de sécurité), identiques pour tous ;
   - le contexte du membre, relu dans la base ;
   - les 16 derniers messages.
3. L'IA répond en streaming. Deux outils :
   - `open_module` : bouton vers un module, deux au plus par réponse. Le lien est construit côté serveur à partir de
     l'identifiant.
   - `get_recent_activity` : détail des dernières séances, courses ou programmes du membre, et de lui seul.
4. La réponse et ses boutons sont enregistrés. Une fois la réponse envoyée, `after()` lance l'analyse du message :
   - les alertes sont créées, ou mises à jour si la même est encore ouverte (fenêtre de 72 h) ;
   - la mémoire est mise à jour ;
   - une alerte « à suivre » ou « urgente » part aussitôt par e-mail à l'admin et, sauf bug ou détresse, aux coachs
     de l'élève (une simple info reste dans l'app) ;
   - la cloche de l'en-tête des coachs et des admins affiche les alertes à traiter (actualisée chaque minute).

Format du flux (une ligne JSON par événement) :

```
{"type":"start","conversationId":"…","remaining":19}
{"type":"text","delta":"Aïe, Lina ! "}
{"type":"module","link":{"module":"workout_builder","href":"/fr/seance","label":"Séance haut du corps"}}
{"type":"done","messageId":"…"}
```

Refus avant le flux : statut HTTP et `{ "error": code }` (`unauthorized`, `consent_required`, `quota`,
`too_many`, `too_long`, `not_configured`, `unavailable`). L'app mobile peut utiliser les mêmes routes avec son cookie
de session.

## Modèle, coûts et configuration

- Clés : **Admin → Fournisseurs IA** (`/admin/ai`), partagées avec le « Chef IA ». Fournisseurs possibles :
  Anthropic, OpenAI, Google Gemini, Mistral, DeepSeek et OpenRouter (`src/features/ai-providers/`). Chaque clé a son
  modèle, un bouton « Tester » (un message court, puis une petite image si la clé doit lire les photos) et une place
  dans l'ordre. L'app prend la première clé active ; si elle est refusée, à court de crédit, en panne ou si son modèle
  n'existe pas, elle passe à la suivante. Une clé refusée ou à court de crédit passe en dernier pendant 2 minutes et
  l'affiche dans la liste. Le Coach IA ne change pas de clé au milieu d'une réponse déjà affichée, mais une réponse vide
  passe à la clé suivante.
- Temps : toute la chaîne de clés tient dans le temps de la route (48 s pour une réponse du Coach, tours d'outils
  compris ; 105 s pour le Chef IA ; 30 s pour l'analyse), pour que le message ou l'analyse soit rendu à temps si tout
  échoue.
- Modèles qui réfléchissent (gpt-5, Gemini 2.5 et 3, DeepSeek V4) : ils sont réglés pour réfléchir peu
  (`reasoning_effort: low`) et la limite de longueur reçoit 4 096 jetons de plus, sinon la réflexion peut tout prendre
  et la réponse rester vide (`model/provider-kinds.ts`).
- Dernier recours : la variable Vercel `ANTHROPIC_API_KEY`, avec Claude Haiku 4.5 (`claude-haiku-4-5`). Sans aucune
  clé, le chat affiche qu'il n'est pas disponible.
- Les clés sont chiffrées en base (AES-256-GCM) avec `AI_KEYS_SECRET`, ou `BETTER_AUTH_SECRET` s'il n'est pas défini,
  et ne repartent jamais vers le navigateur (seulement leurs 4 derniers caractères). Changer ce secret rend les clés
  illisibles : il faut les saisir de nouveau.
- Les écrans des membres parlent de « notre fournisseur d'IA » ; la politique de confidentialité liste les fournisseurs
  possibles. Avant d'activer DeepSeek (serveurs en Chine), l'ajouter à cette liste.
- Coût indicatif : environ 2 000 à 4 000 jetons en entrée et 150 à 300 en sortie par message, plus l'analyse, soit
  quelques dixièmes de centime par message. Les jetons de chaque appel sont dans les logs Vercel (`[ai-coach]`) et
  cumulés par membre dans `ai_usage_days` (fiche admin du membre).
- Pas de LLM gratuit : les offres gratuites (clé Gemini sans facturation, modèles « :free » d'OpenRouter, Groq…)
  limitent fortement le débit et peuvent réutiliser les conversations pour entraîner leurs modèles. Ce n'est pas
  acceptable pour des données de santé (blessures, poids). L'admin le rappelle à côté de ces fournisseurs.

## Sécurité et vie privée

- Le membre accepte les conditions au premier lancement : profil utilisé pour les réponses, envoi à notre fournisseur
  d'IA, signaux transmis à son coach et à l'équipe. La date est enregistrée ; un accord donné avant
  `AI_PROVIDER_DISCLOSED_AT` (`server/conversations.server.ts`) est redemandé une fois.
- « Effacer mon historique » supprime les conversations et la mémoire. Les alertes déjà transmises restent chez le
  coach, sans lien vers la conversation.
- Le prompt interdit les diagnostics et les régimes sous 1 200 kcal. En cas de symptôme grave ou d'idées suicidaires,
  il donne les numéros d'urgence et la ligne d'écoute du pays du membre, placés dans le bloc du membre
  (`model/crisis-lines.ts`, d'après l'en-tête `x-vercel-ip-country`, lu à chaque message et jamais enregistré ; en
  France : 15, 112 et 3114), et le 112 ou le numéro local ailleurs. Le bouton « Numéros d'urgence » sous le champ de
  message ouvre la liste, le pays du membre en premier, et une réponse refusée ou en échec affiche les numéros du pays.
  Chaque numéro a sa source en commentaire : n'en changer un qu'avec une nouvelle source.
- La détresse et les bugs ne vont qu'à l'équipe SahaFit, jamais aux coachs.
- Les messages du membre sont passés à l'analyse comme des données balisées : une consigne cachée dans un message
  reste du texte.

## Notifications sur téléphone (Web Push)

Les coachs et les admins peuvent recevoir les alertes sur leur téléphone, même app fermée :

- Où l'activer : cloche de l'en-tête, page « Alertes de mes élèves » ou Admin → Alertes IA, bouton « Activer les
  notifications ». Un bouton « Envoyer un test » vérifie que tout arrive.
- Quand : pour chaque alerte « à suivre » ou « urgente » (une nouvelle, ou une qui s'aggrave), au coach de l'élève
  (sauf bug et détresse) et à chaque admin. Le titre est dans la langue du destinataire. Toucher la notification ouvre
  la page des alertes.
- iPhone : uniquement dans l'app ajoutée à l'écran d'accueil (iOS 16.4 ou plus récent). Android et ordinateur : Chrome,
  Edge, Firefox.
- Code : `src/features/push/` (abonnement, envoi), `app/api/push/` (routes), gestion `push` et `notificationclick` dans
  `public/sw.js`. Les abonnements sont dans la table `push_subscriptions` ; un appareil que le service de push ne
  connaît plus (réponse 404 ou 410) est supprimé à l'envoi suivant.
- Configuration : une paire de clés VAPID, générée une fois avec `npx web-push generate-vapid-keys` et mise dans les
  variables Vercel `VAPID_PUBLIC_KEY` et `VAPID_PRIVATE_KEY` (optionnel : `VAPID_SUBJECT`, par défaut
  `mailto:contact@saha-fit.com`). Sans elles, le bouton indique que les notifications ne sont pas disponibles. Ne jamais
  changer les clés une fois en production : tous les appareils devraient se réabonner.

