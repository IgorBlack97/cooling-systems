import { createAuthService } from "../modules/auth/app/service";
import { getDb } from "../shared/db/instance";
import { AppError } from "../shared/errors";

/** Reads the password from the terminal without echo, or from the first line of piped stdin. */
async function readPassword(prompt: string): Promise<string> {
  if (!process.stdin.isTTY) {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks).toString("utf8").split(/\r?\n/)[0];
  }
  process.stdout.write(prompt);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.setEncoding("utf8");
  return new Promise((resolve, reject) => {
    let value = "";
    const onData = (char: string) => {
      for (const c of char) {
        if (c === "\u0003") {
          process.stdin.setRawMode(false);
          reject(new Error("Cancelled"));
          return;
        }
        if (c === "\r" || c === "\n") {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.off("data", onData);
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        value = c === "\u007f" ? value.slice(0, -1) : value + c;
      }
    };
    process.stdin.on("data", onData);
  });
}

async function main(argv: string[]): Promise<void> {
  const [command, login] = argv;
  if ((command !== "create" && command !== "passwd") || !login) {
    console.error(
      "Usage: accounts create <login>   (at most two accounts exist)\n       accounts passwd <login>   (new password; ends every session of that account)\n" +
        "The password is read from the terminal or stdin.",
    );
    process.exit(2);
  }
  const password = await readPassword(`${command === "create" ? "Password" : "New password"} for ${login}: `);
  const auth = createAuthService({ db: getDb() });
  if (command === "create") {
    await auth.createAccount({ login, password });
    console.log(`Account created: ${login}`);
  } else {
    await auth.setPasswordByLogin(login, password);
    console.log(`Password changed: ${login}`);
  }
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error instanceof AppError ? `${error.code}: ${error.message}` : error);
  process.exit(1);
});
