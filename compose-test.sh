#!/bin/sh
# Run only in a disposable checkout with an isolated Compose project.
set -eu
cd "$(dirname "$0")"
export COMPOSE_PROJECT_NAME="deskci$$"
node start.mjs --setup desk.localhost
trap 'docker compose down -v; rm -f .env' EXIT
docker compose up -d --build --wait
docker compose exec -T caddy sh -c 'for i in 1 2 3 4 5 6 7 8 9 10; do test -s /data/caddy/pki/authorities/local/root.crt && exit 0; sleep 1; done; exit 1'
# Caddy uses its own local CA for the test domain.
docker compose exec -T caddy cat /data/caddy/pki/authorities/local/root.crt > /tmp/"$COMPOSE_PROJECT_NAME".crt
cert=/tmp/"$COMPOSE_PROJECT_NAME".crt
node start.mjs --link | grep -q '^https://desk.localhost/#'
key=$(sed -n 's/^DESK_KEY=//p' .env)
request(){
  curl --silent --show-error --fail --retry 6 --retry-connrefused --cacert "$cert" \
    --resolve desk.localhost:443:127.0.0.1 -H "Origin: https://desk.localhost" \
    -H "X-Desk-Key: $key" -H 'Content-Type: application/json' \
    --cookie-jar /tmp/"$COMPOSE_PROJECT_NAME".cookies --cookie /tmp/"$COMPOSE_PROJECT_NAME".cookies \
    -d "$1" https://desk.localhost/api
}
request '{"action":"register","name":"ci","password":"local-test-123"}' | grep -q '"user":"ci"'
request '{"action":"create","name":"Persistence"}' | grep -q '"cid"'
docker compose restart desk
request '{"action":"login","name":"ci","password":"local-test-123"}' | grep -q '"user":"ci"'
request '{"action":"state"}' | grep -q Persistence
rm -f "$cert" /tmp/"$COMPOSE_PROJECT_NAME".cookies
