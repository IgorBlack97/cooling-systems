import { createSender } from "./loop";

let started = false;

// Without settings the sender asks Telegram nothing: it records that it is off and stops (AC-13).
export function startSender() {
  if (started) return;
  started = true;

  const tick = createSender(
    process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "",
    process.env.TELEGRAM_CHAT_ID?.trim() ?? "",
  );
  // unref: a pending pause never keeps a stopping server alive.
  const schedule = (pause: number) =>
    setTimeout(async () => {
      const next = await tick();
      if (next !== null) schedule(next);
    }, pause).unref();
  schedule(0);
}
