# @senlabvisa/users-service

Gestion des profils utilisateurs. Endpoints : `GET /users/me` (JWT requis), `GET /users/health`.

## Dev local

```bash
cp .env.example .env
pnpm install
pnpm prisma:generate
pnpm prisma:push
pnpm seed           # crée le seed admin
pnpm start:dev
```

## Tests

```bash
pnpm test
```
