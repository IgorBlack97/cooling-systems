// Starts everything the Home Assistant app consists of: MySQL, pending migrations, the CRM.
// When one of the processes stops, the rest are stopped too and Home Assistant sees it.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chownSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";

const DATA = "/data/mysql";
const SESSION_KEY_FILE = "/data/session.key";
const MIN_PASSWORD_LENGTH = 12;
const INIT_FILE = "/run/mysqld/init.sql";
const MYSQL = { uid: 999, gid: 999 };
const APP = { uid: 10001, gid: 10001 };

let stopping = false;
const running = [];

// Only what a process needs: the token of the Home Assistant API stays here.
const baseEnv = { PATH: process.env.PATH, TZ: process.env.TZ ?? "UTC" };

function start(command, args, options = {}) {
  const child = spawn(command, args, { stdio: "inherit", env: baseEnv, ...options });
  const exited = new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("exit", (code, signal) => resolve(code ?? signal));
  });
  running.push({ child, exited });
  return exited;
}

async function run(command, args, options) {
  const code = await start(command, args, options);
  running.pop();
  if (code !== 0) throw new Error(`${command} failed: ${code}`);
}

// The last one started stops first, so the CRM finishes its requests before MySQL goes away.
async function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const { child, exited } of running.reverse()) {
    child.kill("SIGTERM");
    await exited.catch(() => {});
  }
  process.exit(code);
}

function readOptions() {
  const options = JSON.parse(readFileSync("/data/options.json", "utf8"));
  const { hostname, users, telegram_bot_token: token, telegram_chat_id: chat } = options;
  if (!hostname || !users?.length || users.some(({ login, password }) => !login?.trim() || !password)) {
    throw new Error("Fill in hostname and users in the app configuration");
  }
  // The login page is open to the whole internet, so a short password would be guessed.
  const weak = users.find(({ password }) => password.length < MIN_PASSWORD_LENGTH);
  if (weak) throw new Error(`The password of ${weak.login} is shorter than ${MIN_PASSWORD_LENGTH} characters`);
  const logins = users.map(({ login }) => login.trim().normalize("NFC").toLowerCase());
  if (new Set(logins).size < logins.length) throw new Error("Two users have the same login");

  // Not checked here: a mistake in the notification settings must not stop the CRM, which reports it itself.
  const telegram = { TELEGRAM_BOT_TOKEN: token ?? "", TELEGRAM_CHAT_ID: chat ?? "" };

  return { PUBLIC_HOST: hostname, SESSION_KEY: readSessionKey(), USERS: JSON.stringify(users), ...telegram };
}

// Signs the sessions. Stored, so an update or a restart does not sign anyone out.
function readSessionKey() {
  const stored = existsSync(SESSION_KEY_FILE) ? readFileSync(SESSION_KEY_FILE, "utf8") : "";
  // An interrupted write leaves a short file, which is replaced.
  if (/^[0-9a-f]{64}$/.test(stored)) return stored;
  const key = randomBytes(32).toString("hex");
  writeFileSync(SESSION_KEY_FILE, key, { mode: 0o600 });
  return key;
}

async function main() {
  const access = readOptions();

  mkdirSync("/run/mysqld", { recursive: true });
  chownSync("/run/mysqld", MYSQL.uid, MYSQL.gid);

  if (!existsSync(DATA)) {
    // Renamed only when complete, so an interrupted first start is simply repeated.
    const fresh = `${DATA}.new`;
    rmSync(fresh, { recursive: true, force: true });
    mkdirSync(fresh);
    chownSync(fresh, MYSQL.uid, MYSQL.gid);
    await run("mysqld", ["--initialize-insecure", `--datadir=${fresh}`]);
    renameSync(fresh, DATA);
  }
  // A restored backup may bring files of another owner.
  await run("chown", ["-R", "mysql:mysql", DATA]);

  // A new password on every start: nothing has to be stored or typed.
  const password = randomBytes(24).toString("hex");
  writeFileSync(
    INIT_FILE,
    [
      "ALTER USER 'root'@'localhost' IDENTIFIED WITH auth_socket;",
      "CREATE DATABASE IF NOT EXISTS cooling_crm;",
      "CREATE USER IF NOT EXISTS 'cooling'@'127.0.0.1';",
      `ALTER USER 'cooling'@'127.0.0.1' IDENTIFIED BY '${password}';`,
      "GRANT ALL PRIVILEGES ON cooling_crm.* TO 'cooling'@'127.0.0.1';",
      "",
    ].join("\n"),
    { mode: 0o600 },
  );
  chownSync(INIT_FILE, MYSQL.uid, MYSQL.gid);

  const mysql = start("mysqld", [`--init-file=${INIT_FILE}`]).then((code) => {
    if (!stopping) throw new Error(`MySQL stopped: ${code}`);
  });
  const env = { ...baseEnv, DATABASE_URL: `mysql://cooling:${password}@127.0.0.1:3306/cooling_crm` };

  await Promise.race([
    mysql,
    run("dbmate", ["--no-dump-schema", "--wait", "--wait-timeout", "120s", "migrate"], { cwd: "/app", env, ...APP }),
  ]);
  rmSync(INIT_FILE);
  if (stopping) return;

  const crm = start(process.execPath, ["server.js"], {
    cwd: "/app",
    // HOSTNAME is the address to listen on; Docker presets it to the container name.
    env: { ...env, ...access, NODE_ENV: "production", HOSTNAME: "0.0.0.0", PORT: "4888" },
    ...APP,
  }).then((code) => {
    if (!stopping) throw new Error(`The CRM stopped: ${code}`);
  });
  await Promise.race([mysql, crm]);
}

process.on("SIGTERM", () => stop(0));
process.on("SIGINT", () => stop(0));

main().catch((error) => {
  if (stopping) return;
  console.error(error.message);
  stop(1);
});
