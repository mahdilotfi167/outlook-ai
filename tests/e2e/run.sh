#!/usr/bin/env bash
set -euo pipefail
name="outlook-e2e-$$"
image="${OUTLOOK_IMAGE:-outlook-ai:local}"
cleanup() {
  if [[ ${1:-0} != 0 ]]; then
    docker logs --tail 40 "$name-app" >&2 || true
    docker logs --tail 20 "$name-stub" >&2 || true
  fi
  docker rm -f "$name-app" "$name-stub" >/dev/null 2>&1 || true
  docker volume rm "$name-data" >/dev/null 2>&1 || true
  docker network rm "$name" >/dev/null 2>&1 || true
}
trap 'cleanup $?' EXIT
docker network create "$name" >/dev/null
docker volume create "$name-data" >/dev/null
docker run -d -i --name "$name-stub" --network "$name" --network-alias stub \
  "$image" python -c "$(cat tests/e2e/stub_llm.py)" >/dev/null
docker run -d --name "$name-app" --network "$name" -p 127.0.0.1::8000 \
  -e OUTLOOK_TOOLS_BACKEND=fake -e MCP_BEARER_TOKEN=synthetic-mcp \
  -v "$name-data:/data" "$image" >/dev/null
export E2E_URL="http://$(docker port "$name-app" 8000/tcp)" E2E_CONTAINER="$name-app"
export E2E_NETWORK="$name" E2E_IMAGE="$image"
for _ in {1..60}; do
  if curl -fsS "$E2E_URL/api/health" > /dev/null 2>&1; then break; fi
  sleep 1
done
curl -fsS "$E2E_URL/api/health"
docker exec "$name-app" sh -ec 'test "$(id -u)" != 0; test ! -e /app/.env; test ! -e /app/dump; test ! -e /app/scripts'
pnpm --dir web exec playwright test --config ../tests/e2e/playwright.config.cjs --output "test-results/$name"
