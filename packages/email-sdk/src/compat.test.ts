import { describe, expect, test } from "bun:test";

import { createEmailClient, type EmailPlugin } from "./compat.js";
import { toLegacyProvider } from "./compat/adapters.js";
import { EmailAdapterError } from "./errors.js";

const message = {
  from: "hello@example.com",
  to: "user@example.com",
  subject: "Hello",
  text: "Hello",
};

describe("compat client", () => {
  test("translates provider vocabulary and exposes non-enumerable result aliases", async () => {
    const client = createEmailClient({
      providers: [
        {
          name: "legacy",
          send() {
            return { provider: "legacy", messageId: "legacy_1" };
          },
        },
      ],
      defaultProvider: "legacy",
      telemetry: false,
    });

    const result = await client.send(message, { provider: "legacy" });
    expect(result.adapter).toBe("legacy");
    expect(result.id).toBe("legacy_1");
    expect(result.provider).toBe("legacy");
    expect(result.messageId).toBe("legacy_1");
    expect(Object.keys(result)).toEqual(["adapter", "id", "accepted", "rejected", "raw"]);
    expect(client.defaultProvider).toBe("legacy");
    expect(client.provider("legacy").name).toBe("legacy");
  });

  test("translates retries into total maxAttempts", async () => {
    let calls = 0;

    const client = createEmailClient({
      providers: [
        {
          name: "legacy",
          capabilities: {
            repeatedHeaders: false,
            idempotency: "none",
            scheduling: false,
            personalized: "expanded",
          },
          send() {
            calls += 1;
            throw new EmailAdapterError("retry", {
              adapter: "legacy",
              retryable: true,
              delivery: "not_sent",
            });
          },
        },
      ],
      retry: { retries: 2, delay: () => 0 },
      telemetry: false,
    });

    await expect(client.send(message)).rejects.toThrow("All configured email adapters failed");
    expect(calls).toBe(3);
  });

  test("translates sendBatch and message-level idempotency", async () => {
    const keys: Array<string | undefined> = [];

    const client = createEmailClient({
      providers: [
        {
          name: "legacy",
          capabilities: {
            repeatedHeaders: true,
            idempotency: "native",
            scheduling: true,
            personalized: "expanded",
          },
          send(_message, context: { idempotencyKey?: string }) {
            keys.push(context.idempotencyKey);

            return { adapter: "legacy", id: "ok" };
          },
        },
      ],
      telemetry: false,
    });

    const results = await client.sendBatch([{ ...message, idempotencyKey: "legacy-key" }]);
    expect(results[0]).toMatchObject({ ok: true, index: 0 });
    expect(keys).toEqual(["legacy-key"]);
  });

  test("translates legacy hook event fields", async () => {
    const events: string[] = [];

    const client = createEmailClient({
      providers: [
        {
          name: "legacy",
          send() {
            return { provider: "legacy", messageId: "legacy_1" };
          },
        },
      ],
      hooks: {
        beforeSend(event) {
          events.push(`before:${event.provider}`);
        },
        afterSend(event) {
          events.push(`after:${event.response.provider}`);
        },
      },
      telemetry: false,
    });

    await client.send(message);
    expect(events).toEqual(["before:legacy", "after:legacy"]);
  });

  test("adapts legacy plugin adapters and client extensions", async () => {
    const plugin = {
      id: "legacy-plugin",
      adapters: [
        {
          name: "plugin-adapter",
          send() {
            return { provider: "plugin-adapter", messageId: "plugin_1" };
          },
        },
      ],
      extendClient() {
        return { pluginValue: "legacy" as const };
      },
    } satisfies EmailPlugin<{ pluginValue: "legacy" }>;

    const client = createEmailClient({ plugins: [plugin], telemetry: false });

    await expect(client.send(message)).resolves.toMatchObject({ provider: "plugin-adapter" });
    expect(client.pluginValue).toBe("legacy");
  });

  test("omitted bulk acceptances exclude rejected recipients", async () => {
    const first = "ada@example.com";
    const second = "linus@example.com";

    const client = createEmailClient({
      providers: [
        {
          name: "legacy",
          send() {
            throw new Error("expected sendBulk");
          },
          sendBulk() {
            return { provider: "legacy", rejected: [first] };
          },
        },
      ],
      telemetry: false,
    });

    const recipientVariables = { [first]: { name: "Ada" }, [second]: { name: "Linus" } };

    const results = await client.sendBatch([
      { ...message, to: [first, second], recipientVariables },
      { ...message, to: first, recipientVariables: { [first]: { name: "Ada" } } },
    ]);

    expect(results[0]).toMatchObject({
      ok: true,
      response: { accepted: [second], rejected: [first] },
    });
    expect(results[1]).toMatchObject({ ok: false, error: { code: "all_recipients_failed" } });
  });

  test("named bulk rejections with no acceptances try the backup", async () => {
    const client = createEmailClient({
      providers: [
        {
          name: "legacy",
          send() {
            throw new Error("expected sendBulk");
          },
          sendBulk() {
            return { provider: "legacy", rejected: ["Ada <ADA@example.com>"] };
          },
        },
        { name: "backup", send: () => ({ provider: "backup" }) },
      ],
      fallback: ["backup"],
      telemetry: false,
    });

    const recipientVariables = { "ada@example.com": { name: "Ada" } };

    await expect(client.send({ ...message, to: "ada@example.com", recipientVariables }))
      .resolves.toMatchObject({ provider: "backup", accepted: ["ada@example.com"] });
  });

  test.each(['"Ada <team>" <ada@example.com>', "Lovelace, Ada <ada@example.com>"])(
    "keeps bulk variables keyed by mailbox for %s",
    async (to) => {
      const batches: unknown[] = [];

      const client = createEmailClient({
        providers: [
          {
            name: "legacy",
            send() {
              throw new Error("expected sendBulk");
            },
            sendBulk(batch) {
              batches.push(batch.recipientVariables);

              return { provider: "legacy" };
            },
          },
        ],
        telemetry: false,
      });

      const recipientVariables = { "ada@example.com": { name: "Ada" } };

      const result = await client.send({
        ...message,
        to,
        recipientVariables,
      });

      expect(batches).toEqual([recipientVariables]);
      expect(result.accepted).toEqual(["ada@example.com"]);
    },
  );

  test("preserves recipientVariables in sendBatch", async () => {
    const batches: unknown[] = [];

    const client = createEmailClient({
      providers: [
        {
          name: "legacy",
          send() {
            throw new Error("send should not run for recipientVariables");
          },
          sendBulk(batch) {
            batches.push(batch.recipientVariables);

            return { provider: "legacy", messageId: "bulk_1" };
          },
        },
      ],
      telemetry: false,
    });

    const results = await client.sendBatch([
      {
        ...message,
        recipientVariables: { "user@example.com": { name: "Ada" } },
      },
    ]);

    expect(results[0]).toMatchObject({ ok: true, response: { provider: "legacy" } });
    expect(batches).toEqual([{ "user@example.com": { name: "Ada" } }]);
  });

  test("legacy sendBulk calls a native sendPersonalized with the adapter as receiver", async () => {
    const adapter = {
      name: "stateful",
      capabilities: {
        repeatedHeaders: true,
        idempotency: "none" as const,
        scheduling: false,
        personalized: "native" as const,
      },
      bulkId: "bulk_stateful",
      send() {
        return { adapter: "stateful" };
      },
      sendPersonalized() {
        return { adapter: "stateful", id: this.bulkId, accepted: [], rejected: [] };
      },
    };

    const result = await toLegacyProvider(adapter).sendBulk?.(
      { ...message, recipientVariables: { "user@example.com": { name: "Ada" } } },
      { adapter: "stateful", operation: "personalized", attempt: 1 },
    );

    expect(result).toMatchObject({ provider: "stateful", messageId: "bulk_stateful" });
  });
});
