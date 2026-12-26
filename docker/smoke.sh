#!/usr/bin/env bash
# Starts the image with an empty database, the way Home Assistant does, and checks that
# the migrations pass and that a request without a Cloudflare Access token is refused.
set -euo pipefail

image=${1:?usage: docker/smoke.sh <image>}
name="cooling-crm-smoke-$$"

cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker volume rm "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT

audience=$(printf 'a%.0s' {1..64})
options='{"hostname":"crm.example.com","access_team":"team.cloudflareaccess.com","access_audience":"'$audience'","emails":["owner@example.com"]}'
docker volume create "$name" >/dev/null
docker run --rm -v "$name:/data" "$image" node -e \
  'require("node:fs").writeFileSync("/data/options.json", process.argv[1])' "$options"
docker run -d --init --name "$name" -e TZ=Europe/Kyiv -v "$name:/data" "$image" >/dev/null

request='fetch("http://127.0.0.1:4888/orders").then((r) => console.log(r.status), () => process.exit(1))'
for _ in $(seq 60); do
  if status=$(docker exec "$name" node -e "$request" 2>/dev/null); then
    if [ "$status" = 403 ]; then
      docker stop -t 60 "$name" >/dev/null
      code=$(docker inspect -f '{{.State.ExitCode}}' "$name")
      [ "$code" = 0 ] && echo "The image works" && exit 0
      echo "The app stopped with code $code"
      break
    fi
    echo "Expected 403 without a token, got $status"
    break
  fi
  sleep 1
done
docker logs "$name"
exit 1
