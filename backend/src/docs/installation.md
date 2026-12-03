# Installation et configuration du backend SeenFlix

## 1. Prérequis

Avant de commencer, installer :

- **Node.js** (version compatible avec les dépendances du projet).
- **npm** (installé avec Node.js).
- **Git**.

Le backend utilise :
- **Node.js / Express** : serveur et API REST.
- **SQLite** : système de gestion de la base de données.
- **Prisma 7** : ORM permettant de communiquer avec SQLite et de gérer les migrations.
- **Vitest** : exécution des tests.

## 2. Récupération du projet

Cloner le dépôt Git :

```bash
git clone https://github.com/Nathan-Sutre/Dev-Web-Enseirb.git
```

Se placer dans le dossier du backend :

```bash
cd Dev-Web-Enseirb/backend
```

Installer les dépendances :

```bash
npm install
```

Les dépendances sont définies dans `package.json` et leurs versions sont verrouillées dans `package-lock.json`.

## 3. Configuration des variables d'environnement

Créer un fichier `.env` à la racine du dossier `backend`.

À partir du fichier `.env.example`, le créer avec :

```bash
cp .env.example .env
```

Sous Windows, il est également possible de copier manuellement `.env.example` et de renommer la copie en `.env`.

Le fichier doit contenir au minimum :

```env
DATABASE_URL="file:../database/seenflix.db"
```

Cette variable indique à Prisma l'emplacement du fichier SQLite.

**Important :**
- Le dossier `database` est situé à la racine du projet, au même niveau que `backend`.
- Le fichier `seenflix.db` est généré automatiquement lors de l'initialisation de la base.
- Le fichier `.env` ne doit jamais être envoyé sur Git, car il contiendra notamment les secrets JWT par la suite.

## 4. Initialisation de la base de données

Le projet utilise Prisma 7 et SQLite.

Le schéma de la base est décrit dans :

```text
prisma/schema.prisma
```

Les migrations SQL sont stockées dans :

```text
prisma/migrations/
```

Le fichier SQL de référence est :

```text
../database/creation_base.sql
```

Il décrit les deux tables principales :

- `User` : informations des utilisateurs.
- `Favorite` : films et séries ajoutés aux favoris.

### Initialisation automatique

Les scripts npm sont configurés pour appliquer automatiquement les migrations au démarrage du serveur.

Il suffit donc d'exécuter :

```bash
npm run dev
```

Avant de démarrer le serveur, npm exécute automatiquement :

1. `npm run db:deploy` : applique les migrations enregistrées dans Git.
2. `npm run db:generate` : génère le client Prisma.
3. Démarrage du serveur Express avec Nodemon.

Le fichier `database/seenflix.db` est ainsi créé si nécessaire.

Pour un démarrage classique sans mode développement :

```bash
npm start
```

### Initialisation manuelle

Il est également possible d'initialiser la base manuellement :

```bash
npm run db:setup
```

Cette commande applique les migrations puis génère le client Prisma.

## 5. Gestion des migrations

Une migration permet de modifier progressivement la structure de la base de données tout en conservant un historique des changements.

Les migrations sont versionnées dans Git afin que tous les membres de l'équipe utilisent la même structure de base.

### Créer une nouvelle migration

Lorsqu'une modification est apportée au fichier `schema.prisma`, exécuter :

```bash
npm run db:migrate -- --name nom_de_la_migration
```

Exemple :

```bash
npm run db:migrate -- --name add_user_profile
```

Prisma génère un nouveau dossier dans `prisma/migrations/`, contenant un fichier `migration.sql`.

**Attention :** il faut vérifier le contenu de ce fichier avant de considérer la migration comme terminée.

### Particularité : contrainte CHECK sur les favoris

La table `Favorite` possède une contrainte SQL particulière :

```sql
"type" TEXT NOT NULL CHECK ("type" IN ('movie', 'tv'))
```

Cette contrainte garantit que le champ `type` ne peut contenir que deux valeurs :
- `movie` : film ;
- `tv` : série.

Prisma ne représente pas directement cette contrainte dans le modèle `schema.prisma`.

Par conséquent, lors de la génération d'une nouvelle migration, il peut supprimer cette contrainte lorsqu'il recrée la table `Favorite`.

**Il est donc indispensable de vérifier les migrations générées.**

Si le fichier `migration.sql` contient :

```sql
"type" TEXT NOT NULL,
```

Il faut le remplacer par :

```sql
"type" TEXT NOT NULL CHECK ("type" IN ('movie', 'tv')),
```

Cette vérification doit être effectuée avant d'appliquer la migration à la base de données.

### Appliquer les migrations existantes

Pour appliquer les migrations déjà enregistrées dans Git :

```bash
npm run db:deploy
```

Cette commande est utilisée lors de l'initialisation d'une base ou du déploiement du projet. Elle ne génère pas de nouvelle migration.

### Vérifier l'état des migrations

Depuis le dossier `backend`, utiliser le CLI Prisma 7 installé dans le projet :

```bash
npx prisma migrate status
```

Cette commande permet de vérifier que toutes les migrations enregistrées ont bien été appliquées.
Depuis la racine du dépôt, se placer d'abord dans `backend` avec `cd backend`.
Lancer `npx prisma` hors de ce dossier peut utiliser une autre version du CLI,
notamment Prisma 8, incompatible avec ces commandes de migration Prisma 7.

## 6. Visualiser la base de données

Prisma propose un outil graphique appelé Prisma Studio.

Pour l'ouvrir :

```bash
npm run db:studio
```

Il permet notamment de :
- consulter les utilisateurs ;
- consulter les favoris ;
- ajouter ou modifier des données ;
- vérifier les relations entre les tables.

## 7. Tests

Exécuter les tests :

```bash
npm test
```

Lancer les tests en mode surveillance :

```bash
npm run test:watch
```

Générer le rapport de couverture :

```bash
npm run test:coverage
```

## 8. Scripts npm disponibles

| Commande | Description |
|---|---|
| `npm install` | Installe les dépendances |
| `npm run dev` | Initialise la base si nécessaire et démarre le serveur en développement |
| `npm start` | Initialise la base si nécessaire et démarre le serveur |
| `npm run db:setup` | Applique les migrations et génère le client Prisma |
| `npm run db:generate` | Génère le client Prisma |
| `npm run db:migrate -- --name nom` | Crée une migration en développement |
| `npm run db:deploy` | Applique les migrations existantes |
| `npm run db:studio` | Ouvre Prisma Studio |
| `npm test` | Exécute les tests |
| `npm run test:watch` | Exécute les tests en mode surveillance |
| `npm run test:coverage` | Génère un rapport de couverture |

### Couverture du backend

Depuis la racine du dépôt, lance cette commande avec la même version de Node.js que celle utilisée pour installer les dépendances natives du backend.

```bash
npm --prefix backend run test:coverage
```

Le résumé s’affiche dans le terminal et le rapport détaillé se trouve dans `backend/coverage/index.html`.

Si `better-sqlite3` signale un écart de `NODE_MODULE_VERSION`, vérifie la version active avec `node -v`. Sur une installation compilée avec Node.js 24.22.3, `nvm use 24.22.3` sélectionne la version correspondante avant de relancer les tests.

## 9. Fichiers à versionner sur Git

Les fichiers suivants doivent être versionnés :

- `package.json`
- `package-lock.json`
- `prisma/schema.prisma`
- `prisma.config.ts`
- `prisma/migrations/`
- `.env.example`
- `src/`
- `../database/creation_base.sql`

Les fichiers suivants ne doivent pas être versionnés :

- `.env` : contient les variables locales et les secrets.
- `node_modules/` : dépendances réinstallables.
- `../database/seenflix.db` : base SQLite locale générée.
- `generated/` : client Prisma généré.

Le fichier `.gitignore` doit donc exclure ces éléments.

## 10. Résumé : première installation d'un membre de l'équipe

Pour un nouveau membre de l'équipe, les étapes sont :

1. Cloner le dépôt Git.
2. Se placer dans `backend/`.
3. Exécuter `npm install`.
4. Copier `.env.example` vers `.env`.
5. Vérifier la variable `DATABASE_URL`.
6. Exécuter `npm run dev`.

La base SQLite est alors initialisée automatiquement à partir des migrations versionnées dans Git.

**Chaque membre dispose de sa propre base SQLite locale.** Les migrations garantissent que les structures des bases restent cohérentes entre les membres de l'équipe.

## 11. Organisation du catalogue et de TMDB

- `src/routes/catalog.js` relie les URL aux fonctions du controller.
- `src/controllers/catalog.controller.js` valide les paramètres HTTP et gère les réponses REST et les erreurs.
- `src/services/catalog.service.js` compose le catalogue et effectue les tirages aléatoires.
- `src/services/tmdb.service.js` effectue les appels à l'API TMDB avec `TMDB_TOKEN`.

TMDB est un service externe, pas un routeur Express : les URL publiques du catalogue restent inchangées.

Les tests d’intégration du catalogue utilisent Vitest et simulent les réponses TMDB.

```bash
npm test -- src/tests/catalog.test.js
```

## 12. Commentaires des favoris

Chaque favori peut avoir un seul commentaire, stocké dans `Favorite.comment`.
La date de publication est stockée dans `Favorite.commentCreatedAt` et reste inchangée lors d'une modification.
Pour les commentaires antérieurs à cette date, la migration utilise la date d'ajout du favori comme approximation.

Toutes les opérations nécessitent un access token dans `Authorization: Bearer <token>`.
L'identifiant dans l'URL est celui du favori, pas celui du média TMDB.

| Méthode | URL | Résultat |
|---|---|---|
| GET | `/me/favorites/reviews` | Avis de l'utilisateur, du plus récent au plus ancien |
| GET | `/me/favorites/reviews/:type/:tmdbId` | Avis des membres pour un film ou une série |
| GET | `/me/favorites/:id/comment` | `200` avec `{ "comment": "..." }` |
| POST | `/me/favorites/:id/comment` | `201` avec le commentaire créé ; `409` s'il existe déjà |
| PUT | `/me/favorites/:id/comment` | `200` avec le commentaire modifié |
| DELETE | `/me/favorites/:id/comment` | `204` sans corps ; conserve le favori et sa note |

POST et PUT attendent `{ "comment": "Un excellent film." }`.
Le texte doit être non vide après suppression des espaces aux extrémités, sinon la réponse est `400`.
PUT ne crée pas implicitement de commentaire.
Un commentaire absent renvoie `404` pour GET, PUT et DELETE.
Un favori inexistant ou appartenant à un autre utilisateur renvoie toujours `404` avec un corps valide.
Sans token valide, la réponse est `401`. Une erreur de base de données renvoie `500`.

Les routes sont définies dans `src/routes/comment.js`, le REST est géré dans
`src/controllers/comment.controller.js` et les accès Prisma dans `src/services/comment.service.js`.
Le contrat détaillé figure dans `openapi.yaml`.

Les tests utilisent une base SQLite en mémoire, sans modifier la base de développement :

```bash
npm test -- src/tests/comment.test.js
```