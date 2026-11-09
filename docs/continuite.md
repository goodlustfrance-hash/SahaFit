# Si je ne suis pas disponible

Ce document dit à une personne de confiance comment garder SahaFit en marche si le propriétaire ne peut plus s'en
occuper pendant un temps (maladie, voyage sans connexion, accident). Il dit **quels comptes** existent, **à quoi ils
servent**, **quand ils se renouvellent** et **où sont les accès**.

À remplir par le propriétaire (les `____`), puis à relire tous les 3 mois.

**Règle absolue : aucun mot de passe, aucun code de secours, aucune clé, aucun numéro (de compte, de carte, de
téléphone, de société) dans ce fichier.** Il est dans le dépôt du code : il dit seulement où se trouvent les choses.
Tout le reste va dans le gestionnaire de mots de passe.

## 1. La personne de confiance

| | |
|---|---|
| Nom | ____ |
| Lien avec le propriétaire | ____ |
| Ses coordonnées | dans le gestionnaire de mots de passe, entrée « Personne de confiance » |
| Accès qu'elle a | ____ (par exemple : l'accès d'urgence du gestionnaire de mots de passe) |
| Développeur à prévenir pour le code | ____ (coordonnées dans le gestionnaire de mots de passe) |
| Dernière relecture de ce document | ____ |

## 2. Où sont les accès

- **Le gestionnaire de mots de passe** (Bitwarden, compte créé le 22 octobre 2026 sur le serveur européen : se
  connecter sur vault.bitwarden.eu, ou choisir « bitwarden.eu » dans l'application) : une entrée par compte du tableau
  plus bas, avec l'adresse e-mail de connexion, le mot de passe, et les **codes de secours** de la double
  authentification (ceux qu'un site donne une seule fois quand on l'active). Jamais dans le dépôt, jamais dans un
  e-mail, une conversation ou une note du téléphone.
- **L'accès d'urgence** : la plupart des gestionnaires (Bitwarden, 1Password, KeePassXC avec une copie confiée…)
  permettent de donner un accès à une personne de confiance, après un délai d'attente. Réglé : oui / non, délai ____.
- **Le kit de secours** du gestionnaire (le papier qui permet de rentrer dans le coffre) : rangé ____ (lieu physique,
  pas sur l'ordinateur).
- **La boîte e-mail principale** : presque tous les comptes ci-dessous y envoient leurs factures, leurs alertes et
  leurs liens « mot de passe oublié ». Elle passe avant tout le reste.
- **Le téléphone du propriétaire** : il reçoit les codes de double authentification de ____. Prévoir une deuxième
  méthode (codes de secours, clé de sécurité) pour chaque compte important.

## 3. Les comptes dont dépend l'entreprise

| Compte | À quoi il sert | Si on le perd ou s'il n'est pas payé | Renouvellement, paiement |
|---|---|---|---|
| **Vercel** | Héberge le site saha-fit.com ; les applications Android et iPhone ouvrent ce site | Le site et les applications s'arrêtent | Plan **Hobby** (gratuit) au 22 octobre 2026 ; à passer à **Pro** (20 $ par mois) au premier abonné payant, voir `securite-production.md` |
| **Vercel Blob** (dans Vercel) | Stocke les vidéos et photos ajoutées par l'admin, et l'APK Android | Les médias et le téléchargement de l'application Android disparaissent | Compris dans la facture Vercel |
| **Neon** | La base de données : membres, séances, courses, programmes, abonnements | Plus aucune donnée ; le site ne marche plus | Plan ____, facture mensuelle |
| **GitHub** | Le code, les tests, la fabrication des applications, les sauvegardes de la base (chaque dimanche, gardées 30 jours) | Plus de mises à jour ni de sauvegardes | Plan ____ ; secrets dans le dépôt → Settings → Secrets and variables → Actions |
| **Stripe** | Encaisse les abonnements et les crédits IA du site et de l'application Android ; verse l'argent à la banque | Plus de paiements ; les abonnés ne sont plus prélevés | Sans abonnement (commission par paiement) |
| **Apple Developer** | Publie l'application iPhone (App Store, TestFlight) | L'application iPhone disparaît de l'App Store | Adhésion annuelle, prochaine échéance : ____ |
| **App Store Connect** (même compte Apple) | Fiche de l'application, achats intégrés, versements d'Apple | Plus de ventes sur iPhone | Contrats et coordonnées bancaires à jour dans **Business** |
| **Android Developer Console** | Enregistre l'application Android distribuée hors de Google Play (compte créé le 21 octobre 2026) | Les téléphones Android peuvent refuser d'installer l'application | Paiement unique à l'inscription |
| **Google Search Console** | Prouve que saha-fit.com appartient à l'entreprise (demandé par Google pour l'application Android) ; suit la présence du site dans Google (plan du site `https://saha-fit.com/sitemap.xml` envoyé le 26 octobre 2026, 168 pages). Dans **Pages**, « Exclue par la balise noindex » et « Page avec redirection » sont normales (pages des membres, inscription, www et http, et depuis le 9 novembre 2026 les adresses sans langue comme `/tools/bag-rounds`, qui renvoient vers `/fr/tools/bag-rounds` : c'est la correction des « Page en double : Google n'a pas choisi la même URL canonique ») | La validation de l'application Android peut tomber ; plus d'alerte d'indexation | Gratuit ; tient à l'enregistrement TXT de la zone DNS |
| **PawnHoster** | Le nom de domaine **saha-fit.com**, et sa zone DNS dans le **cPanel** de PawnHoster (adresses vers Vercel, e-mail, validation Google) | Le site et l'e-mail s'arrêtent à l'expiration | Renouvelé jusqu'au **23 août 2027** ; renouveler avant, et ne jamais toucher aux enregistrements existants de la zone |
| **Domaine software4u.cloud** | Adresse contact@software4u.cloud, utilisée pour le compte Android Developer Console | Plus d'accès à ce compte par e-mail | Chez ____, échéance ____ |
| **Service d'e-mail** | Envoie les e-mails du site (inscription, alertes, programmes ; réglages SMTP dans Vercel) et reçoit contact@saha-fit.com | Plus d'e-mails envoyés ni reçus | Fournisseur ____, échéance ____ |
| **Fournisseurs d'IA** (Anthropic, et ceux ajoutés dans Admin → Fournisseurs IA : OpenAI, Gemini, Mistral, DeepSeek, OpenRouter) | Font marcher le Coach IA et le Chef IA | Le Coach IA et le Chef IA ne répondent plus | Crédits payés d'avance : surveiller le solde de chacun ; fournisseurs actifs : ____ |
| **RevenueCat** | Suit les achats faits dans les applications (App Store) et prévient le site | Les achats iPhone ne donnent plus accès au Premium | Gratuit jusqu'à un certain revenu, puis commission |
| **Firebase** (Google) | Envoie les notifications de l'application Android | Plus de notifications sur Android | Gratuit pour cet usage |
| **Better Stack** (surveillance, une fois créé) | Prévient par e-mail quand le site ou la base ne répond plus | Plus d'alerte | Offre gratuite |
| **Banque américaine** de Software4u LLC | Reçoit les versements de Stripe et d'Apple, paie les factures des comptes ci-dessus | Les factures ne passent plus, les comptes s'arrêtent un par un | Banque ____ ; carte qui paie les services : ____ (seulement son nom, jamais son numéro) |
| **Agent enregistré au Wyoming** (*registered agent*) | Adresse légale de Software4u LLC ; reçoit les courriers officiels | La société peut perdre son statut | Prestataire **Registered Agents Inc** (30 N Gould St Ste R, Sheridan) ; rapport annuel au Wyoming à déposer avant le **1er août** de chaque année (60 $ au minimum) ; celui de 2026 a été déposé en retard, le 5 septembre 2026, après un avis de retard (« Delinquency Notice - Tax ») du 11 août 2026. Vérifié le 5 novembre 2026 sur wyobiz.wyo.gov : statut **Active**, tout « Good ». Prochain rapport : avant le **1er août 2027** |
| **Gestionnaire de mots de passe** (Bitwarden) | Garde tous les accès ci-dessus, dont la phrase des sauvegardes de la base | Plus rien n'est accessible, et les sauvegardes ne s'ouvrent plus | Offre gratuite : rien à renouveler. L'accès d'urgence n'existe que dans l'offre payante (Premium) |

## 4. Ce que la personne de confiance fait en premier

1. **Payer ce qui arrive à échéance**, surtout : Vercel, Neon, le nom de domaine saha-fit.com (avant le 23 août 2027),
   l'adhésion Apple Developer, les crédits des fournisseurs d'IA.
2. **Lire les e-mails** de la boîte principale : alertes de Better Stack, de GitHub, de Stripe, d'Apple. Un e-mail de
   GitHub sur **db-backup** en échec veut dire que la sauvegarde du dimanche n'a pas été faite (un secret manque, la
   base n'a pas répondu) ou ne se remet pas en place : le transmettre au développeur. L'absence d'e-mail ne prouve pas
   qu'une sauvegarde existe : voir la vérification de la partie 5.
3. **Ne rien supprimer** : aucun compte, aucune base, aucune branche Neon, aucun secret, aucun projet Vercel.
4. **Ne pas changer le code ni les réglages** sans le développeur.
5. **Répondre aux membres** (contact@saha-fit.com) : une réponse courte suffit (« le service continue, réponse
   détaillée sous quelques jours »).
6. **Si le site est arrêté** : prévenir le développeur et lui donner ce document ; `securite-production.md` dit
   comment vérifier le site, la base et les sauvegardes.

## 5. À relire tous les 3 mois

- Les dates d'échéance du tableau sont-elles à jour ?
- La carte qui paie les services est-elle encore valable ?
- La sauvegarde du dimanche existe-t-elle vraiment ? GitHub → **Actions** → **db-backup** → l'exécution du dernier
  dimanche (marquée *Scheduled*) : en bas de sa page, un artefact `sahafit-db-AAAA-MM-JJ` à la date de ce dimanche, et
  dans son résumé le nombre de tables et les lignes de `user`, `workout_sessions`… (jamais zéro). Une exécution verte
  ne suffit pas : sans artefact ni ces nombres, rien n'a été sauvegardé. Pas d'exécution ce dimanche-là : prévenir le
  développeur.
- Les codes de secours de chaque compte sont-ils bien dans le gestionnaire de mots de passe ?
- La personne de confiance sait-elle toujours où trouver ce document et le gestionnaire ?
