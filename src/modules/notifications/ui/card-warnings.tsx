import { Alert, AlertDescription } from "@/shared/ui/alert";
import type { Warnings } from "../domain/warnings";
import { DismissWarningButton } from "./dismiss-warning-button";

const SENDER_MESSAGES = {
  bad_settings: "Неправильні налаштування Telegram",
  group_unavailable: "Група Telegram недоступна",
};

// What the owner has to know about cards that lag or are lost. Nothing when all is well.
export function CardWarnings({ warnings: { sender, lagging, lost } }: { warnings: Warnings }) {
  return (
    <>
      {sender && (
        <Alert variant="destructive">
          <AlertDescription>
            {SENDER_MESSAGES[sender.state]}: {sender.error}
          </AlertDescription>
        </Alert>
      )}
      {lagging && (
        <Alert variant="destructive">
          <AlertDescription>
            Відстає карток: {lagging.count}. Причина: {lagging.reason}
          </AlertDescription>
        </Alert>
      )}
      {lost.map((orderId) => (
        <Alert key={orderId} variant="destructive">
          <AlertDescription>
            Картку замовлення №{orderId} втрачено: Telegram не дає її змінити. Нова картка не створюється.
          </AlertDescription>
          <DismissWarningButton orderId={orderId} />
        </Alert>
      ))}
    </>
  );
}
