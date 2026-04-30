# sen-lab-users-service

> 👥 **Service de gestion des utilisateurs** Sen Lab Visa (NestJS + Prisma).

**Port** : `3002` · **Schéma BDD** : `public` (table `users` partagée avec `auth-service`)

---

## Rôle

CRUD utilisateurs + import en masse (CSV) + reset password. **Quatre rôles** supportés :

| Rôle | Permissions |
|---|---|
| `sysadmin` | Tout (catalogue TPs, écoles, utilisateurs globaux) |
| `admin` | Utilisateurs et classes de son école |
| `teacher` | Ses classes, ses élèves, ses TPs assignés |
| `student` | Ses TPs et tentatives |

## Endpoints principaux

| Méthode | Route | Rôles autorisés |
|---|---|---|
| `GET`  | `/users/me` | tous (auth) |
| `GET`  | `/users` | sysadmin/admin |
| `POST` | `/users` | sysadmin/admin |
| `POST` | `/users/bulk-import` | sysadmin/admin (CSV) |
| `POST` | `/users/:id/reset-password` | sysadmin/admin |

---

## Seed automatique

Le service exécute `prisma/seed.ts` au démarrage Docker (idempotent). Comptes seedés en mode dev :

| Identifiant | Mot de passe | Rôle |
|---|---|---|
| `sysadmin/root` | `sysadmin123` | sysadmin |
| `admin/root` | `admin123` | admin (legacy) |
| `lycee-limamou/proviseur` | `proviseur123` | admin école |
| `lycee-limamou/diallo` | `diallo123` | enseignant |
| `lycee-limamou/moussa` | `moussa123` | élève |
| `lycee-limamou/fatou` | `fatou123` | élève |

L'école de démo `Lycée Limamou Laye` (Dakar) est aussi créée automatiquement.

---

## Stack

- **NestJS 10**
- **Prisma 5** (PostgreSQL)
- **argon2id**

## Variables d'environnement

```env
PORT=3002
DATABASE_URL=postgresql://senlab:...@postgres:5432/senlab
JWT_SECRET=...
SEED_ADMIN_IDENTIFIER=admin/root
SEED_ADMIN_PASSWORD=admin123
SEED_ADMIN_FULLNAME=Super Admin
```

## Lancement

```bash
pnpm install
pnpm prisma:generate
pnpm prisma db push                  # schema → DB
pnpm exec ts-node prisma/seed.ts     # comptes de démo (idempotent)
pnpm start:dev
```

## Lien parent

🔗 [`sen-lab-infra`](https://github.com/senlabvisa/sen-lab-infra) · [`sen-lab-shared-types`](https://github.com/senlabvisa/sen-lab-shared-types) · [`sen-lab-auth-service`](https://github.com/senlabvisa/sen-lab-auth-service)
