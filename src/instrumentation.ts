// Runs once when the server starts. The card sender lives inside the CRM process (feature ADR-0001).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startSender } = await import("@/modules/notifications");
    startSender();
  }
}
