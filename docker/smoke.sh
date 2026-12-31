#!/usr/bin/env bash
# Starts the image with an empty database, the way Home Assistant does, and checks that
# the migrations pass, that nothing opens without signing in, and that signing in works.
# A second start on the same data, as after an update, checks that the data and the sessions stay.
# The last one checks that the notification settings reach the CRM.
set -euo pipefail

image=${1:?usage: docker/smoke.sh <image>}
base="cooling-crm-smoke-$$"

cleanup() {
  for name in "$base" "$base-telegram"; do
    docker rm -f "$name" >/dev/null 2>&1 || true
    docker volume rm "$name" >/dev/null 2>&1 || true
  done
}
trap cleanup EXIT

# A throwaway account that lives only in this container.
options='{"hostname":"crm.example.com","users":[{"login":"owner","password":"smoke-test-only","name":"Smoke"}]}'
# Half of the Telegram settings: the CRM reports it in the order list and asks Telegram nothing.
half="${options%\}},\"telegram_chat_id\":\"-100000\"}"
report="Неправильні налаштування Telegram"

# Exits with 1 while the CRM does not answer yet; otherwise prints what is wrong, or "ok".
check='
const { request } = require("node:http");
const send = (method, path, headers = {}, body = "") => new Promise((resolve, reject) => {
  const options = { host: "127.0.0.1", port: 4888, method, path, headers: { host: "crm.example.com", ...headers } };
  request(options, (response) => {
    let text = "";
    response.setEncoding("utf8").on("data", (chunk) => (text += chunk));
    response.on("end", () => resolve(Object.assign(response, { body: text })));
  }).on("error", reject).end(body);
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
  const { existsSync, readFileSync, writeFileSync } = require("node:fs");
  const file = "/data/smoke-cookie";
  if (existsSync(file)) {
    const kept = await send("GET", "/orders", { cookie: readFileSync(file, "utf8") });
    if (kept.statusCode !== 200) return `a session from before the restart: ${kept.statusCode}`;
  }
  writeFileSync(file, cookie);
  const orders = await send("GET", "/orders", { cookie });
  if (orders.statusCode !== 200) return `/orders with a session: ${orders.statusCode}`;
  const [report, expected] = process.argv.slice(1);
  if (orders.body.includes(report) === (expected === "yes")) return "ok";
  // The sender records its state shortly after the start, so a missing report is asked again.
  if (expected === "yes") process.exit(1);
  return "a Telegram warning without Telegram settings";
})().then(console.log, () => process.exit(1));'
# Runs one statement in the database of the app. The price of a gram is the mark left for the next start.
query() {
  docker exec "$1" mysql -uroot -N cooling_crm -e "$2"
}

# Starts the image with these options and runs the check until it has an answer.
start_and_check() {
  local name=$1 options=$2 expected=$3 before=$4 result code
  docker volume create "$name" >/dev/null
  docker run --rm -v "$name:/data" "$image" node -e \
    'require("node:fs").writeFileSync("/data/options.json", process.argv[1])' "$options"
  docker run -d --init --name "$name" -e TZ=Europe/Kyiv -v "$name:/data" "$image" >/dev/null
  for _ in $(seq 60); do
    if result=$(docker exec "$name" node -e "$check" "$report" "$expected" 2>/dev/null); then
      if [ "$result" = ok ]; then
        result=$(query "$name" "SELECT gram_price FROM settings")
        if [ "$result" != "$before" ]; then
          echo "The price of a gram is $result instead of $before"
          break
        fi
        query "$name" "UPDATE settings SET gram_price = 0.75"
        docker stop -t 60 "$name" >/dev/null
        code=$(docker inspect -f '{{.State.ExitCode}}' "$name")
        [ "$code" = 0 ] && return 0
        echo "The app stopped with code $code"
        break
      fi
      echo "$result"
      break
    fi
    sleep 1
  done
  docker logs "$name"
  return 1
}

start_and_check "$base" "$options" no 0.6000
docker rm "$base" >/dev/null
start_and_check "$base" "$options" no 0.7500
start_and_check "$base-telegram" "$half" yes 0.6000
echo "The image works"
