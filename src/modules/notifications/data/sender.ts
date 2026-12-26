import type { RowDataPacket } from "mysql2";
import { getPool } from "@/shared/db";

export type SenderState = "off" | "on" | "bad_settings" | "group_unavailable";

export type Sender = {
  state: SenderState;
  error: string | null;
  quietUpToOrderId: number;
  chatId: string | null;
};

export async function getSender(): Promise<Sender> {
  const [rows] = await getPool().execute<RowDataPacket[]>(
    `SELECT state, error, quiet_up_to_order_id AS quietUpToOrderId, chat_id AS chatId
     FROM notification_sender WHERE id = 1`,
  );
  return rows[0] as Sender;
}

export async function saveSenderState(state: SenderState, error: string | null) {
  await getPool().execute("UPDATE notification_sender SET state = ?, error = ? WHERE id = 1", [state, error]);
}

export async function saveQuietBorder(orderId: number) {
  await getPool().execute("UPDATE notification_sender SET quiet_up_to_order_id = ? WHERE id = 1", [orderId]);
}
