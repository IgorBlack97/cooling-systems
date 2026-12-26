import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export type FakeRequest = { method: string; body: Record<string, unknown> };
type FakeReply = { error_code: number; description: string; parameters?: object };

// A local stand-in for the Bot API. It accepts everything unless `refuse` says otherwise.
export async function fakeTelegram() {
  let nextMessageId = 1;
  const requests: FakeRequest[] = [];
  const fake = {
    url: "",
    requests,
    refuse: (() => undefined) as (request: FakeRequest) => FakeReply | undefined,
    close: () => new Promise((resolve) => server.close(resolve)),
  };

  const server = createServer(async (request, response) => {
    let raw = "";
    for await (const chunk of request) raw += chunk;
    const received = { method: request.url!.split("/").pop()!, body: JSON.parse(raw) };
    requests.push(received);

    const refusal = fake.refuse(received);
    const messageId = received.method === "sendMessage" && !refusal ? nextMessageId++ : received.body.message_id;
    response.writeHead(refusal?.error_code ?? 200, { "content-type": "application/json" });
    response.end(JSON.stringify(refusal ? { ok: false, ...refusal } : { ok: true, result: { message_id: messageId } }));
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  fake.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return fake;
}
