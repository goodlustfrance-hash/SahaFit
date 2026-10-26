# Sécurité de la production

Ce guide dit comment savoir que le site marche, comment éviter qu'une version cassée arrive sur saha-fit.com, et
comment sauvegarder la base de données puis la remettre en place. Les vérifications sur les sites de Vercel, Neon,
GitHub et des services de surveillance datent du 21 octobre 2026 : leurs menus et leurs offres changent, relis leur
page avant de payer quoi que ce soit.

Aucun mot de passe, aucune clé, aucune chaîne de connexion ne va dans ce dépôt : seulement dans Vercel, dans les
secrets GitHub et dans ton gestionnaire de mots de passe.

## 1. Savoir que le site marche : `/api/health`

Le site a une adresse faite pour les robots de surveillance :

- `https://saha-fit.com/api/health` répond `{"status":"ok", ...}` avec l'heure et le numéro court de la version en
  ligne (`commit`). Elle **ne touche pas** à la base de données.
- `https://saha-fit.com/api/health?db=1` demande en plus à la base de répondre (une question minuscule,
  `SELECT 1`). Si la base ne répond pas en 3 secondes, l'adresse répond une erreur 503
  `{"status":"error","db":"error"}`, sans jamais dire pourquoi (aucun détail ne sort).

### Pourquoi deux surveillances, et pas la même fréquence

La base Neon s'endort quand personne ne s'en sert, et se réveille à la première question : c'est ce qui la rend peu
chère, car Neon compte le temps où elle est éveillée. Une question à la base toutes les 5 minutes la garderait éveillée
jour et nuit. Donc :

| Surveillance | Adresse | Fréquence | Ce qu'elle dit |
|---|---|---|---|
| Site | `https://saha-fit.com/api/health` | toutes les 3 minutes | Vercel et le site répondent |
| Base | `https://saha-fit.com/api/health?db=1` | toutes les 30 minutes (le plus long que propose Better Stack) | la base répond aussi |

### Quel service gratuit

- **Better Stack** (betterstack.com, partie *Uptime*) : son offre gratuite donne 10 surveillances, avec une vérification
  toutes les 3 minutes au plus souvent, et l'alerte par e-mail
  ([documentation Better Stack, *Check frequency*](https://betterstack.com/docs/uptime/check-frequency.md)). C'est le
  choix conseillé.
- **UptimeRobot** : son offre gratuite est réservée à un usage non commercial
  ([centre d'aide UptimeRobot](https://help.uptimerobot.com/en/articles/11604710-who-is-uptimerobot-s-free-plan-for)).
  SahaFit vend des abonnements : avec UptimeRobot, il faudrait une offre payante.

### Mise en place (Better Stack)

1. Crée un compte sur betterstack.com avec l'adresse e-mail que tu lis tous les jours. Active la double
   authentification, et garde ses codes de secours dans ton gestionnaire de mots de passe.
2. Va dans **Uptime** → **Monitors** → **Create monitor**.
3. Première surveillance : **Alert us when** « URL becomes unavailable », URL
   `https://saha-fit.com/api/health`, fréquence **3 minutes** (celle que Better Stack met d'office), alerte par
   **e-mail** seulement (ni Call ni SMS). Enregistre.
4. Deuxième surveillance : même chose avec l'URL `https://saha-fit.com/api/health?db=1`. Avant d'enregistrer, ouvre
   **Advanced settings** : **Check frequency**, la valeur la plus longue proposée (30 minutes) ; **Confirmation
   period**, 3 minutes (la base met parfois quelques secondes à se réveiller : Better Stack revérifie avant d'alerter).
5. Teste : Better Stack doit montrer les deux surveillances « Up » (en vert) au bout de quelques minutes.

Fait le 22 octobre 2026 : compte Better Stack avec contact@software4u.cloud (mot de passe dans Bitwarden), les deux
surveillances ci-dessus, alertes par e-mail. L'incident d'exemple « software4u.cloud » créé à l'inscription a été
supprimé. Neon endort la base après 5 minutes sans question : avec une vérification toutes les 30 minutes, elle reste
éveillée au moins 5 minutes sur 30, environ 4 heures par jour. Regarde la consommation dans la console Neon après une
semaine ; si elle coûte trop, mets la surveillance « Base » en pause (bouton **Pause** de la surveillance).

Quand une alerte arrive :

- seule la surveillance **Base** est rouge : la base ne répond pas. Regarde l'état de Neon (neonstatus.com) et la
  console Neon. Le site affiche alors des erreurs aux membres connectés.
- les deux sont rouges : le site lui-même ne répond pas. Regarde Vercel (vercel-status.com, puis le dernier déploiement
  dans le projet).

## 2. Le plan Vercel : Hobby ou Pro

**Pour vérifier** : connecte-toi sur vercel.com. Le nom du plan est écrit à côté du nom de ton équipe, en haut à gauche
(« Hobby » ou « Pro »). Tu le retrouves aussi dans **Settings** → **Billing** de l'équipe.

**Pourquoi Hobby ne va pas** : les règles de Vercel disent que le plan Hobby est réservé à un usage personnel et non
commercial, et que tout usage commercial demande le plan Pro ou Enterprise. Elles comptent comme commercial un site qui
encaisse des paiements ou qui montre de la publicité
([Vercel, *Fair use guidelines*](https://vercel.com/docs/limits/fair-use-guidelines),
[Vercel, *Hobby plan*](https://vercel.com/docs/plans/hobby)). SahaFit encaisse des abonnements avec Stripe : le projet
doit être sur **Pro**. En cas de doute sur un cas précis, Vercel demande d'écrire à son support.

Si c'est Hobby : **Settings** → **Billing** → passer à **Pro** (Vercel affiche le prix au moment du choix). Garde le
même projet : le site et ses réglages ne bougent pas.

Le 22 octobre 2026, l'équipe Vercel est sur **Hobby**. Le passage à Pro était proposé à 20 $ par mois, payés tout de
suite puis chaque mois, plus les taxes et le palier « Flat Rate CDN » au-delà d'un million de requêtes par mois.
Le propriétaire a choisi d'attendre les premiers abonnés payants : il n'y en a encore aucun. Les règles de Vercel
parlent d'un site qui demande ou encaisse des paiements, pas d'un chiffre d'affaires : en attendant, Vercel peut
demander de passer à Pro ou bloquer le projet. **Passe à Pro dès le premier abonnement payé** (e-mail de Stripe ou
d'App Store Connect), et avant toute publicité pour SahaFit.

## 3. Bloquer une version cassée : les *Deployment Checks* de Vercel

Aujourd'hui, chaque envoi sur `main` part en ligne dès que Vercel a fini sa construction, même si les tests de GitHub
(le workflow **ci**) échouent. Les **Deployment Checks** de Vercel attendent ces tests : la nouvelle version est
construite, mais elle ne reçoit pas saha-fit.com tant que les tests ne sont pas verts. S'ils échouent, le site reste sur
la version d'avant.

Vercel annonce cette fonction pour tous les projets reliés à un dépôt GitHub, donc sans plan payant à part
([Vercel, *Deployment Checks*](https://vercel.com/docs/deployment-checks),
[Vercel, *Block Vercel deployment promotions with GitHub Actions*](https://vercel.com/changelog/block-vercel-deployment-promotions-with-github-actions)).

Mise en place, une seule fois :

1. Sur vercel.com, ouvre le projet SahaFit → **Settings** → **Deployment Checks**.
2. **Add Checks** → choisis **GitHub Checks** (les résultats des GitHub Actions).
3. Coche les deux tâches du workflow **ci** : **lint** (ESLint et les tests) et **build** (la construction du site).
   Enregistre.
4. Vérifie que la mise en ligne automatique est toujours active : **Settings** → **Environments** → **Production** →
   **Auto-assign Custom Production Domains** doit rester allumé (sinon chaque version attend un clic de ta part).

Ensuite, à chaque envoi sur `main` : la page **Deployments** montre la nouvelle version « en attente » pendant les
tests de GitHub (environ 5 minutes), puis en ligne. Si elle reste bloquée : ouvre l'exécution **ci** en rouge sur
GitHub (onglet **Actions**) et fais corriger l'erreur ; l'envoi suivant, s'il passe les tests, partira en ligne. Une
migration de base (`node scripts/migrate-neon.mjs`) se fait toujours avant l'envoi, comme aujourd'hui.

## 4. Sauvegarde de la base

Le workflow GitHub **db-backup** (`.github/workflows/db-backup.yml`) tourne chaque dimanche à 03:17 (heure UTC) :

1. il copie toute la base Neon (`pg_dump`, avec la même version de PostgreSQL que Neon) ;
2. il chiffre la copie avec ta phrase secrète (GnuPG, AES-256) : sans elle, le fichier est illisible ;
3. il garde le fichier chiffré **30 jours** dans l'exécution (onglet **Actions**), puis GitHub l'efface tout seul. La
   politique de confidentialité dit que les sauvegardes techniques sont effacées sous 30 jours : c'est cette durée ;
4. il fait un **test de restauration** (partie 6) : il déchiffre le fichier, le remet dans une base vide, et compte les
   tables et les lignes de quelques tables. Si la remise en place échoue, l'exécution est rouge.

Chaque exécution prend quelques minutes de GitHub Actions (Linux), et rien d'autre ne se lance.

### Les deux secrets à ajouter dans GitHub

Sans eux, rien n'est sauvegardé. L'exécution du dimanche est alors **rouge**, avec le message « No backup this week:
the … secret is missing », et GitHub t'envoie un e-mail : ajoute le secret que le message nomme, puis lance une
sauvegarde à la main (plus bas). Une exécution lancée à la main s'arrête en vert, avec le même conseil dans un message
« No backup this time ».

GitHub envoie l'e-mail d'une exécution du dimanche en échec au compte qui a mis le workflow sur `main`, ou à celui qui a
changé son heure (la ligne `cron`) en dernier. Si c'est un développeur, demande-lui de te transférer ces e-mails.

**A. `BACKUP_DATABASE_URL` : la chaîne de connexion directe de Neon**

1. Sur console.neon.tech, ouvre le projet de SahaFit, puis le bouton **Connect** (en haut du tableau de bord).
2. Choisis la branche de production, la base et le rôle qui servent au site.
3. **Décoche** *Connection pooling* : l'adresse ne doit pas contenir `-pooler` (par exemple
   `ep-xxxx.region.aws.neon.tech`, et non `ep-xxxx-pooler.region.aws.neon.tech`). La copie de la base a besoin de la
   connexion directe. Si tu colles quand même l'adresse avec `-pooler`, le workflow l'enlève tout seul.
4. Copie la chaîne entière (elle commence par `postgresql://`). Celle de Neon finit par
   `?sslmode=require&channel_binding=require` : garde-la telle quelle. `sslmode=require` (connexion chiffrée) est ce
   que le workflow attend.
   - Si tu prends la variante plus stricte que Neon décrit aussi, `sslmode=verify-full` (elle vérifie en plus le
     certificat de Neon), ajoute `&sslrootcert=system` : le workflow vérifie alors avec la liste des autorités de
     certification de la machine de GitHub. Sans `sslrootcert`, il se contente de `sslmode=require`.
   - Un `sslrootcert` qui donne le chemin d'un fichier de ton ordinateur ne marche pas : la machine de GitHub n'a pas
     ce fichier, et l'exécution est rouge (« sslrootcert names a file GitHub's machine does not have »).
5. Sur github.com, ouvre le dépôt → **Settings** → **Secrets and variables** → **Actions** → **New repository
   secret**. Nom : `BACKUP_DATABASE_URL`. Colle la chaîne → **Add secret**.

**B. `BACKUP_PASSPHRASE` : la phrase secrète du chiffrement**

1. Dans ton gestionnaire de mots de passe (Bitwarden, 1Password, KeePassXC…), crée une nouvelle entrée
   « SahaFit — sauvegardes de la base » et fais-lui générer une phrase de passe longue : 6 mots ou plus, ou 30
   caractères ou plus.
2. **Enregistre-la d'abord dans le gestionnaire.** GitHub ne la remontre jamais, et sans elle aucune sauvegarde ne
   s'ouvre : personne, pas même GitHub, ne peut la retrouver.
3. Même chemin dans GitHub : **New repository secret**, nom `BACKUP_PASSPHRASE`, colle la phrase → **Add secret**.

Si un jour tu changes la phrase, garde l'ancienne 30 jours dans le gestionnaire : les sauvegardes déjà faites ne
s'ouvrent qu'avec elle.

### Lancer la première sauvegarde à la main

Une fois le workflow sur `main` et les deux secrets ajoutés : GitHub → onglet **Actions** → **db-backup** (à gauche) →
**Run workflow** → branche `main` → **Run workflow**. Au bout de quelques minutes, l'exécution doit être verte, avec
en bas de sa page un artefact `sahafit-db-AAAA-MM-JJ` et, dans le résumé, le nombre de tables et de lignes. Ensuite,
elle tourne seule chaque dimanche.

Fait le 22 octobre 2026 : les deux secrets sont dans GitHub (la phrase est aussi dans Bitwarden, entrée « SahaFit —
sauvegardes de la base ») ; la première exécution à la main est verte, avec l'artefact `sahafit-db-2026-10-22` et le
test de restauration réussi.

### La place prise chez GitHub

Les artefacts comptent dans l'espace de stockage du compte GitHub, partagé avec GitHub Packages : 500 Mo avec GitHub
Free, 1 Go avec GitHub Pro, 2 Go avec GitHub Team
([GitHub, *GitHub Actions billing*](https://docs.github.com/en/billing/concepts/product-billing/github-actions)).
Comme chaque sauvegarde reste 30 jours, il y en a 4 ou 5 à la fois. Le résumé de chaque exécution donne la taille du
fichier chiffré : si 5 fois cette taille approche la limite, demande à un développeur de changer de rangement.

## 5. Ouvrir et remettre en place une sauvegarde (Windows)

Le fichier déchiffré contient les données de tous les membres. Ouvre-le seulement sur ton ordinateur, garde-le le
moins longtemps possible, et efface-le ensuite (corbeille comprise), au plus tard 30 jours après la date de la
sauvegarde, comme le promet la politique de confidentialité.

### Installer les outils (une seule fois)

1. **Gpg4win** (gpg4win.org) : installe-le avec les choix par défaut. Il apporte `gpg` et le logiciel Kleopatra.
2. **Les outils de PostgreSQL** : sur postgresql.org → *Download* → *Windows*, l'installateur d'EDB. Prends la même
   version que celle écrite dans le résumé de la sauvegarde (« Postgres 17 » par exemple). Pendant l'installation, tu
   peux ne cocher que **Command Line Tools**.

### Télécharger et déchiffrer

1. GitHub → **Actions** → **db-backup** → l'exécution verte de la date voulue → en bas, **Artifacts** →
   `sahafit-db-AAAA-MM-JJ`. GitHub donne un `.zip` : décompresse-le, il contient `sahafit-db-AAAA-MM-JJ.dump.gpg`.
2. Déchiffre, au choix :
   - avec **Kleopatra** : **Déchiffrer / vérifier**, choisis le fichier, tape la phrase secrète ;
   - ou dans PowerShell, dans le dossier du fichier :

     ```powershell
     gpg --output sahafit.dump --decrypt sahafit-db-AAAA-MM-JJ.dump.gpg
     ```

     Une fenêtre demande la phrase secrète. « Bad session key » veut dire que la phrase n'est pas la bonne.
3. Tu obtiens `sahafit.dump`.

### Remettre en place, dans une base **neuve**

Ne remets jamais une sauvegarde directement dans la base du site : on la met dans une base neuve, on vérifie, puis on
fait pointer le site dessus. C'est une opération rare et sérieuse : fais-la avec un développeur si tu peux.

1. Dans la console Neon, sur la branche de production, crée une base vide (**New database**, par exemple
   `restauration`) et copie sa chaîne de connexion **directe** (bouton **Connect**, cette base choisie, *Connection
   pooling* décoché) dans ton gestionnaire de mots de passe. Elle a la forme
   `postgresql://RÔLE:MOT_DE_PASSE@HÔTE/restauration?sslmode=require…` : le **rôle** est entre `//` et `:`, le **mot
   de passe** entre `:` et `@`, l'**hôte** entre `@` et `/` (il commence par `ep-` et ne contient pas `-pooler`).
2. Dans PowerShell, dans le dossier de `sahafit.dump` (remplace `17` par ta version, et `restauration` si ta base a un
   autre nom). Colle l'hôte, le rôle puis le mot de passe quand PowerShell les demande :

   ```powershell
   $env:PGHOST = Read-Host "Hôte de la base neuve (ep-..., sans -pooler)"
   $env:PGUSER = Read-Host "Rôle"
   $env:PGDATABASE = "restauration"
   $env:PGSSLMODE = "require"
   $motDePasse = Read-Host "Mot de passe" -AsSecureString
   $env:PGPASSWORD = [System.Net.NetworkCredential]::new("", $motDePasse).Password
   & "C:\Program Files\PostgreSQL\17\bin\pg_restore.exe" --no-owner --no-privileges --no-password --dbname $env:PGDATABASE sahafit.dump
   Remove-Item Env:PGPASSWORD, Env:PGHOST, Env:PGUSER, Env:PGDATABASE, Env:PGSSLMODE
   Remove-Variable motDePasse
   ```

   Le mot de passe se tape sans s'afficher et ne reste pas dans l'historique de PowerShell. `pg_restore` le lit dans
   la variable `PGPASSWORD` de cette fenêtre : il n'est jamais sur sa ligne de commande, que d'autres programmes de
   l'ordinateur peuvent lire. Les deux dernières lignes effacent ces variables ; si une erreur t'empêche d'y arriver,
   ferme la fenêtre PowerShell, elles disparaissent avec elle.
3. Vérifie dans la console Neon (**Tables**) que les tables `user`, `workout_sessions`… sont là et remplies.
4. Pour que le site s'en serve : Vercel → projet → **Settings** → **Environment Variables** → `DATABASE_URL` → mets la
   chaîne de la base neuve (cette fois **avec** *Connection pooling*) → **Save**, puis **Deployments** → le dernier →
   **Redeploy**.
5. Pour que la sauvegarde du dimanche copie la base neuve : GitHub → le dépôt → **Settings** → **Secrets and
   variables** → **Actions** → `BACKUP_DATABASE_URL` → le crayon (**Update**) → colle la chaîne **directe** de la base
   neuve, celle de l'étape 1 (sans `-pooler`) → **Update secret**. Sinon, chaque dimanche copierait encore l'ancienne
   base, en vert, avec des nombres qui ont l'air normaux.
6. Pour que les migrations aillent sur la base neuve : dans le fichier `.env` du dossier du code, sur l'ordinateur qui
   lance `node scripts/migrate-neon.mjs`, remplace la valeur de `DATABASE_URL` par la chaîne de la base neuve (avec ou
   sans `-pooler` : le script prend la connexion directe tout seul). Sinon, la prochaine migration changerait
   l'ancienne base, et le site tomberait sur des tables ou des colonnes manquantes. Si un développeur a son propre
   `.env`, préviens-le.
7. Lance db-backup à la main (partie 4, « Lancer la première sauvegarde à la main ») et ouvre le résumé de
   l'exécution : il doit y avoir un nouvel artefact `sahafit-db-AAAA-MM-JJ`, et le nombre de lignes de `user` doit être,
   à quelques inscriptions près, celui de la base neuve. Pour le connaître : console Neon → **SQL Editor** → choisis la
   base `restauration` → lance `select count(*) from "user";`.
8. Efface `sahafit.dump`.

### Restaurer avec Neon d'abord, quand c'est récent

Pour une erreur récente (des données effacées par erreur il y a quelques heures), Neon sait remettre la base comme
elle était à une minute près, sans fichier : console Neon → la branche → **Backup & Restore** → **Restore from
history**. Neon garde une copie de l'état d'avant (une branche « _old »), et la chaîne de connexion ne change pas
([Neon, *Instant restore*](https://neon.com/docs/introduction/branch-restore)).

Jusqu'où Neon remonte dépend du plan ([Neon, *History window*](https://neon.com/docs/introduction/history-window)) :

| Plan Neon | Par défaut | Au plus |
|---|---|---|
| Free | 6 heures | 6 heures |
| Launch | 1 jour | 7 jours |
| Scale | 1 jour | 30 jours |

Le réglage est dans la console Neon → **Settings** → **Instant restore**. Ton plan est écrit dans **Billing**. Garde la
durée à 30 jours au plus, pour rester d'accord avec la politique de confidentialité. Sur le plan Free, Neon ne remonte
que 6 heures : les sauvegardes du dimanche sont alors le seul moyen de revenir plus loin.

## 6. Le test de restauration

À chaque sauvegarde, le workflow démarre une base PostgreSQL vide, de la même version que Neon, sur la machine de
GitHub. Il y déchiffre et remet le fichier qu'il vient de ranger, comme tu le ferais (avec `--no-owner
--no-privileges`), puis il écrit dans le résumé de l'exécution :

- la taille du fichier chiffré et la version de PostgreSQL ;
- le nombre de tables ;
- le nombre de lignes de `user`, `workout_sessions`, `run_sessions` et `stripe_subscriptions`.

Il n'affiche aucune donnée de membre, aucune adresse et aucune phrase secrète. Cette base de test disparaît avec la
machine à la fin de l'exécution. Compare les nombres d'une semaine à l'autre : ils doivent monter doucement, jamais
tomber à zéro. Une exécution verte sans artefact `sahafit-db-AAAA-MM-JJ` ni ces nombres n'a rien sauvegardé (c'est
le cas d'une exécution lancée à la main sans les secrets).

### Si le test de restauration échoue

L'exécution est rouge et GitHub t'envoie un e-mail. Le message en rouge, sur la page de l'exécution, dit ce qui
s'est passé :

- « The restore test failed » : le fichier chiffré est quand même gardé, mais il ne se remet pas en place. Le message
  liste seulement le type et le nom des éléments refusés (une table, une extension…), jamais leur contenu. Une
  extension que seul Neon connaît, ou une nouvelle version de PostgreSQL, en sont les causes les plus probables :
  transmets cette liste à un développeur ;
- « Neon did not answer » : la chaîne `BACKUP_DATABASE_URL` est fausse ou le mot de passe de la base a changé.
  Recopie-la (partie 4, A) ;
- « sslrootcert names a file GitHub's machine does not have » : la chaîne demande un fichier de certificats de ton
  ordinateur. Remets la chaîne de Neon telle quelle, ou `sslrootcert=system` (partie 4, A) ;
- « No backup this week » : rien n'a été sauvegardé ce dimanche, car le secret que le message nomme est absent ou vide
  (effacé, ou vidé pendant un changement). Ajoute-le de nouveau (partie 4, A ou B), puis lance une sauvegarde à la
  main ;
- en attendant, la restauration de Neon (partie 5) reste disponible.

## 7. Les mises à jour de sécurité des bibliothèques

Le site repose sur des bibliothèques écrites par d'autres (Next.js, better-auth pour la connexion, sharp pour les
images, nodemailer pour les e-mails…). Quand une faille y est trouvée, la correction arrive dans une nouvelle version :
il faut la prendre. Un développeur le vérifie avec `pnpm audit --prod`, qui doit répondre « No known vulnerabilities
found ». Le faire au moins une fois par mois, et dès qu'un e-mail (Stripe, Vercel, GitHub) parle d'une faille.

Le 23 octobre 2026 :

- un e-mail de Stripe Alerts disait que la version de Node.js du serveur avait une faille grave (CVE-2026-111497,
  corrigée le 21 octobre dans Node.js 22.23.4, 24.22.1 et 26.12.1). Les faits du mail étaient exacts et il ne
  contenait aucun lien de connexion. Sur Vercel, on ne choisit que la grande version (**24.x**, à garder) : Vercel
  installe lui-même les corrections, et chaque mise en ligne prend la version corrigée. Ne jamais cliquer sur les liens
  d'un tel mail : taper soi-même dashboard.stripe.com ;
- `pnpm audit --prod` trouvait 145 failles connues. Mises à jour : Next.js 16.4.2 (dont une faille dans les images de
  partage des programmes), sharp 0.35.5, nodemailer 10, better-auth 1.6.33 (dont une faille qui permettait de prendre
  un compte en s'inscrivant avec l'adresse d'une autre personne sans la confirmer), et trois bibliothèques inutilisées
  retirées. Après la mise en ligne : aucune faille connue. Aucune migration de la base. Connexion par e-mail, par
  Google sur le site et par Google dans l'application Android vérifiées à la main après la mise en ligne ;
- journaux Stripe des 14 derniers jours regardés : rien d'anormal (le site lit les prix et crée des pages de
  paiement ; deux virements refusés le 22 octobre, faits par le propriétaire depuis le tableau de bord, sous le
  minimum de 200 €). L'onglet **Activité d'API suspecte** des clés API n'affiche rien, et son **blocage automatique
  des requêtes** est activé : le laisser ainsi ;
- la clé du site est une **clé limitée** (`rk_live_…`, nommée « Sahafit », créée le 29 septembre 2026), seule clé
  secrète du compte. Le propriétaire a choisi de la **garder** : Stripe conseillait de la renouveler par précaution,
  mais rien n'indique qu'elle ait fuité (aucune activité suspecte, droits limités, faille de Node.js sans lien avec le
  code du site et bloquée par Vercel dès le 21 octobre). La renouveler si Stripe signale un jour une activité
  suspecte, ou si quelqu'un d'autre que le propriétaire a eu accès au compte Vercel. Dans ce cas : Clés API → **⋯** de
  la clé → **Renouveler la clé** (jamais « Faire expirer la clé », qui coupe les paiements tout de suite), en gardant
  l'ancienne valable quelques heures ; coller la nouvelle directement dans Vercel (`STRIPE_SECRET_KEY`, Production),
  puis remettre le site en ligne (Deployments → la dernière → **Redeploy**) et vérifier la page des prix.

Le 26 octobre 2026, la connexion Google des applications a été durcie (code du site seulement, sans nouvelle version
des applications) : la dernière étape ne se fait plus par un simple lien, que quelqu'un aurait pu envoyer pour
connecter un autre téléphone ou navigateur à son propre compte, et le laissez-passer n'est créé que dans le navigateur
qui a commencé la connexion. Reste une faiblesse connue, propre aux adresses de retour `com.software4u.sahafit://` :
une application malveillante installée sur le téléphone pourrait les intercepter. La vraie solution est le retour
par lien vérifié (App Links sur Android, liens universels sur iPhone), à faire avec une prochaine version des
applications.

Après une mise à jour des bibliothèques, sur ton ordinateur (PowerShell, dans `C:\sahafit`) : `git pull`, puis
`pnpm install --ignore-scripts`, puis `pnpm prisma generate`.
