#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

(
  cd backend
  ./node_modules/.bin/prisma migrate deploy
  if [[ "${CRM_SEED_DEMO:-}" == "1" ]]; then
    npm run db:seed
  else
    npm run db:seed -- --admin-only
  fi
)

(
  cd backend
  export PORT=3001 BIND_HOST=127.0.0.1
  export FRONTEND_ORIGIN="${FRONTEND_ORIGIN:-${RENDER_EXTERNAL_URL:-http://localhost:10000}}"
  exec node dist/main.js
) &
backend_pid=$!

(
  cd frontend
  exec node node_modules/next/dist/bin/next start --hostname 0.0.0.0 --port "${PORT:-10000}"
) &
frontend_pid=$!

cleanup() {
  kill "$backend_pid" "$frontend_pid" 2>/dev/null || true
  wait "$backend_pid" "$frontend_pid" 2>/dev/null || true
}

trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
wait -n "$backend_pid" "$frontend_pid"
