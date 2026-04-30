#!/bin/sh
set -e

echo "[entrypoint] users-service: prisma generate…"
npx --no-install prisma generate

echo "[entrypoint] users-service: prisma db push…"
npx --no-install prisma db push --skip-generate --accept-data-loss || {
  echo "[entrypoint] db push failed — service will exit"
  exit 1
}

if [ -f "prisma/seed.ts" ]; then
  echo "[entrypoint] users-service: seeding (idempotent)…"
  npx --no-install ts-node --transpile-only prisma/seed.ts || echo "[entrypoint] seed completed with warnings"
fi

echo "[entrypoint] starting: $@"
exec "$@"
