#!/bin/sh
set -e

echo "[entrypoint] users-service: prisma generate..."
npx --no-install prisma generate

echo "[entrypoint] users-service: prisma db push..."
npx --no-install prisma db push --skip-generate --accept-data-loss || {
  echo "[entrypoint] db push failed - service will exit"
  exit 1
}

# Le seed insere des users avec un schoolId qui pointe vers schools_svc.schools.
# Ce schema est gere par schools-service. On attend qu'il soit pret avant de seed.
if [ -f "prisma/seed.ts" ]; then
  echo "[entrypoint] users-service: waiting for schools_svc schema..."
  attempts=0
  max_attempts=30
  while [ $attempts -lt $max_attempts ]; do
    if PGPASSWORD="$POSTGRES_PASSWORD" psql -h postgres -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
        -tAc "SELECT 1 FROM information_schema.tables WHERE table_schema = 'schools_svc' AND table_name = 'schools' LIMIT 1;" 2>/dev/null | grep -q 1; then
      echo "[entrypoint] schools_svc.schools is ready."
      break
    fi
    attempts=$((attempts + 1))
    echo "[entrypoint] schools_svc not ready yet (attempt $attempts/$max_attempts), retry in 2s..."
    sleep 2
  done

  if [ $attempts -eq $max_attempts ]; then
    echo "[entrypoint] WARNING: schools_svc.schools never became ready — seed may fail."
    echo "[entrypoint] You can run the seed later via: ./up.sh seed"
  fi

  echo "[entrypoint] users-service: seeding (idempotent)..."
  TS_NODE_TRANSPILE_ONLY=true \
  TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node","target":"ES2022","esModuleInterop":true,"resolveJsonModule":true}' \
  npx --no-install ts-node prisma/seed.ts || {
    echo "[entrypoint] seed completed with warnings (re-run later via ./up.sh seed)"
  }
fi

echo "[entrypoint] starting: $@"
exec "$@"
