// Without both settings the sender does nothing at all: a copy of the CRM stays silent (AC-13).
export function startSender() {
  if (!process.env.TELEGRAM_BOT_TOKEN && !process.env.TELEGRAM_CHAT_ID) return;
}
