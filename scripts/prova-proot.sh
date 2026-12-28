#!/usr/bin/env bash
# Prova que a imagem do backend migra, sobe e responde dentro do proot (sem Docker dentro).
# Uso: scripts/prova-proot.sh <imagem.tar | referência>
# Postgres e Redis ficam fora do proot: sem DATABASE_URL, sobem em Docker com senha gerada aqui.
# Precisa de proot, proot-distro, curl, jq e openssl.
set -euo pipefail

image=${1:?informe a imagem do backend}
# Sem barra no nome, o proot-distro procura um registro em vez do arquivo.
[ ! -f "$image" ] || image=$(realpath "$image")
name=prova-backend
port=${PORT:-3020}
api=http://127.0.0.1:$port
log=$(mktemp)
containers=()
server=

cleanup() {
  status=$?
  # kill comum não derruba o proot: o servidor ficaria órfão segurando a porta.
  [ -z "$server" ] || { proot-distro kill "$name" >/dev/null 2>&1 || true; wait "$server" 2>/dev/null || true; }
  [ "$status" -eq 0 ] || tail -n 80 "$log"
  # || true: um id vazio (docker run que falhou) faria o rm abortar o trap e vazar o proot e o log.
  [ ${#containers[@]} -eq 0 ] || docker rm -f "${containers[@]}" >/dev/null || true
  proot-distro remove "$name" >/dev/null 2>&1 || true
  rm -f "$log"
}
trap cleanup EXIT

if [ -z "${DATABASE_URL:-}" ]; then
  password=$(openssl rand -hex 16)
  containers+=("$(POSTGRES_PASSWORD=$password docker run -d -e POSTGRES_PASSWORD -e POSTGRES_DB=pricely -p 127.0.0.1:5432:5432 postgres:17)")
  containers+=("$(docker run -d -p 127.0.0.1:6379:6379 redis:7)")
  DATABASE_URL="postgresql://postgres:$password@127.0.0.1:5432/pricely?schema=public"
  # -h 127.0.0.1: durante o initdb o Postgres só ouve no socket.
  timeout 60 sh -c "until docker exec ${containers[0]} pg_isready -q -h 127.0.0.1; do sleep 1; done"
  # O job de otimização falharia por Redis ainda fechado, não por regressão.
  timeout 60 sh -c "until docker exec ${containers[1]} redis-cli ping >/dev/null; do sleep 1; done"
fi

# Sem isto o proot sai 255 sem mensagem em alguns kernels.
export PROOT_NO_SECCOMP=1
proot-distro install "$image" --name "$name"

guest=(proot-distro login "$name" --work-dir /app
  -e NODE_ENV=production -e PORT="$port" -e APP_HOST=127.0.0.1
  -e DATABASE_URL="$DATABASE_URL" -e REDIS_PORT="${REDIS_PORT:-6379}"
  -e JWT_ACCESS_SECRET="$(openssl rand -hex 32)"
  -e PUSH_TOKEN_SECRET="$(openssl rand -hex 32)"
  -e EMAIL_LINK_SECRET="$(openssl rand -hex 32)"
  --)

echo "== migração"
"${guest[@]}" node prisma/migrate-deploy.js
echo "== dados de teste (região para a otimização)"
"${guest[@]}" node prisma/seed.js

echo "== servidor"
"${guest[@]}" node dist/main.js >"$log" 2>&1 &
server=$!
for _ in $(seq 120); do
  curl -fsS "$api/health" >/dev/null 2>&1 && break
  kill -0 "$server" 2>/dev/null || { echo "o servidor morreu"; exit 1; }
  sleep 1
done
curl -fsS "$api/health"; echo

call() { curl -fsS -H 'Content-Type: application/json' ${token:+-H "Authorization: Bearer $token"} "$@"; }

echo "== cadastro, login e leitura"
token=
user="{\"email\":\"prova-$(openssl rand -hex 4)@example.com\",\"password\":\"$(openssl rand -hex 12)\",\"displayName\":\"Prova\"}"
call -d "$user" "$api/auth/register" >/dev/null
token=$(call -d "$(jq -c 'del(.displayName)' <<<"$user")" "$api/auth/login" | jq -er .accessToken)
call "$api/auth/me" >/dev/null

echo "== job BullMQ (otimização)"
list=$(call -d '{"name":"Prova","preferredRegionId":"sao-paulo-sp"}' "$api/shopping-lists" | jq -er .id)
call -d '{"mode":"global_full"}' "$api/shopping-lists/$list/optimization-runs" >/dev/null
for _ in $(seq 60); do
  state=$(call "$api/shopping-lists/$list/optimization-runs/latest" | jq -r .status)
  [ "$state" = completed ] && break
  sleep 1
done
[ "$state" = completed ] || { echo "job ficou em $state"; exit 1; }
echo "prova ok"
