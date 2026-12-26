#!/usr/bin/env bash
# Starts the image with an empty database, the way Home Assistant does, and checks that
# the migrations pass, that nothing opens without signing in, and that signing in works.
set -euo pipefail

image=${1:?usage: docker/smoke.sh <image>}
name="cooling-crm-smoke-$$"

cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker volume rm "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT

# A throwaway account that lives only in this container.
options='{"hostname":"crm.example.com","users":[{"login":"owner","password":"smoke-test-only"}]}'
docker volume create "$name" >/dev/null
docker run --rm -v "$name:/data" "$image" node -e \
  'require("node:fs").writeFileSync("/data/options.json", process.argv[1])' "$options"
docker run -d --init --name "$name" -e TZ=Europe/Kyiv -v "$name:/data" "$image" >/dev/null

# Exits with 1 while the CRM does not answer yet; otherwise prints what is wrong, or "ok".
check='
const { request } = require("node:http");
const send = (method, path, headers = {}, body = "") => new Promise((resolve, reject) => {
  const options = { host: "127.0.0.1", port: 4888, method, path, headers: { host: "crm.example.com", ...headers } };
  request(options, (response) => { response.resume(); resolve(response); }).on("error", reject).end(body);
});
(async () => {
  const stranger = await send("GET", "/orders");
  if (stranger.statusCode !== 307 || stranger.headers.location !== "/login")
    return `/orders without a session: ${stranger.statusCode} ${stranger.headers.location}`;
  const page = await send("GET", "/login");
  if (page.statusCode !== 200) return `/login: ${page.statusCode}`;
  const form = { "content-type": "application/x-www-form-urlencoded" };
  const login = await send("POST", "/api/login", form, "login=owner&password=smoke-test-only");
  const cookie = login.headers["set-cookie"]?.[0].split(";")[0];
  if (!cookie) return `/api/login: ${login.statusCode} ${login.headers.location}`;
  const orders = await send("GET", "/orders", { cookie });
  return orders.statusCode === 200 ? "ok" : `/orders with a session: ${orders.statusCode}`;
})().then(console.log, () => process.exit(1));'
for _ in $(seq 60); do
  if result=$(docker exec "$name" node -e "$check" 2>/dev/null); then
    if [ "$result" = ok ]; then
      docker stop -t 60 "$name" >/dev/null
      code=$(docker inspect -f '{{.State.ExitCode}}' "$name")
      [ "$code" = 0 ] && echo "The image works" && exit 0
      echo "The app stopped with code $code"
      break
    fi
    echo "$result"
    break
  fi
  sleep 1
done
docker logs "$name"
exit 1
