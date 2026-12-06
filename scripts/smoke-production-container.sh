#!/usr/bin/env bash
set -euo pipefail

# Solo se ejecuta contra MongoDB efímero de CI, nunca contra una URI externa.
if [[ "${CI:-}" != "true" ]]; then
  echo "Esta prueba requiere el entorno efímero de CI."
  exit 1
fi

image=appcenar-production-smoke
name=appcenar-production-smoke
port=3199
origin="http://127.0.0.1:$port"
tmp=$(mktemp -d)
cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT

docker build --tag "$image" .
docker run --detach --name "$name" --network host --read-only \
  --tmpfs /tmp:rw,noexec,nosuid,size=64m \
  -e PORT="$port" \
  -e MONGODB_URI='mongodb://127.0.0.1:27017/?replicaSet=rs0&directConnection=true' \
  -e SESSION_SECRET='ci-only-production-container-session-secret' \
  -e APP_BASE_URL='https://appcenar.example.test' \
  -e TRUST_PROXY=true \
  -e SMTP_HOST=127.0.0.1 -e SMTP_PORT=1025 \
  -e SMTP_USER=ci-only -e SMTP_PASSWORD=ci-only \
  -e MAIL_FROM=appcenar@example.test \
  "$image"

ready() {
  for _ in $(seq 1 40); do
    if curl --fail --silent --max-time 2 "$origin/health/ready" >/dev/null; then
      return 0
    fi
    sleep 1
  done
  docker logs "$name"
  return 1
}

ready
test "$(docker exec "$name" id -u)" != "0"
curl --fail --silent "$origin/health/live" >/dev/null
curl --fail --silent "$origin/assets/bootstrap/css/bootstrap.min.css" >/dev/null
curl --fail --silent -H 'X-Forwarded-Proto: https' -D "$tmp/headers" \
  -c "$tmp/cookies" "$origin/" > "$tmp/login"
grep -qi '^set-cookie:.*Secure' "$tmp/headers"
grep -qi '^set-cookie:.*HttpOnly' "$tmp/headers"
grep -qi '^set-cookie:.*SameSite=Lax' "$tmp/headers"
grep -q 'name="_csrf"' "$tmp/login"
token=$(sed -n 's/.*name="_csrf" value="\([^"]*\)".*/\1/p' "$tmp/login" | head -n 1)
test -n "$token"
test "$(curl --silent --output /dev/null --write-out '%{http_code}' "$origin/ui/client")" = 404

# La cookie y el CSRF deben sobrevivir a un reinicio del proceso.
docker restart --time 15 "$name" >/dev/null
ready
curl --fail --silent -H 'X-Forwarded-Proto: https' -b "$tmp/cookies" \
  "$origin/" > "$tmp/restarted"
grep -Fq "name=\"_csrf\" value=\"$token\"" "$tmp/restarted"
echo "Imagen de producción: healthchecks, recursos, usuario no root y sesión persistente aprobados."
