import { type Warnings, warnings } from "../domain/warnings";
import { listCards } from "./cards";
import { getSender } from "./sender";

export async function getCardWarnings(): Promise<Warnings> {
  const [sender, cards] = await Promise.all([getSender(), listCards()]);
  return warnings(sender, cards, new Date());
}
