import { describe, expect, test } from "bun:test";
import { Readable } from "node:stream";
import { cloudflare } from "./cloudflare.js";
import { createEmailClient } from "./core.js";
import { EmailAllRecipientsFailedError, EmailRouteError } from "./errors.js";
import { mailchimp } from "./mailchimp.js";
import { primitive } from "./primitive.js";
import { resend } from "./resend.js";
import { sendgrid } from "./sendgrid.js";
import { memoryAdapter } from "./testing.js";
import type { EmailAdapter } from "./types.js";
import { jsonCapture } from "../test-support/adapter-fixtures.js";
import { message } from "../test-support/core-fixtures.js";
import { rejectionOf } from "../test-support/assertions.js";
import { stubFetch } from "../test-support/fetch.js";

type Outcome = { status: number } | { error: Error };

// Each call to the primary consumes the next scripted outcome; the last one repeats.
function scriptedFetch(outcomes: readonly Outcome[]) {
  let calls = 0;

  const fetch = stubFetch(async () => {
    const outcome = outcomes[Math.min(calls, outcomes.length - 1)];
    calls += 1;

    if (!outcome) throw new Error("No scripted outcome.");

    if ("error" in outcome) throw outcome.error;

    return new Response(JSON.stringify({ message: "provider said no" }), {
      status: outcome.status,
      headers: { "content-type": "application/json" },
    });
  });

  return { fetch, calls: () => calls };
}

// Resend builds its own HTTP error; SendGrid goes through the shared jsonProvider.
const PRIMARIES = {
  resend: (fetch) => resend({ apiKey: "re_test", fetch }),
  sendgrid: (fetch) => sendgrid({ apiKey: "SG.test", fetch }),
} satisfies Record<string, (fetch: typeof fetch) => EmailAdapter>;

function clientFor(primary: EmailAdapter, retry?: { maxAttempts: number }) {
  const backup = memoryAdapter("backup");

  const client = createEmailClient({
    adapters: [primary, backup],
    fallback: { adapters: ["backup"] },
    retry: retry && { ...retry, delay: () => 0, shouldRetry: () => true },
  });

  return { client, backup };
}

describe("Mailchimp fallback after per-recipient rejections", () => {
  const send = (rejected: readonly string[]) => {
    const rows = rejected.map((email) => ({ email, status: "rejected", reject_reason: "hard-bounce" }));
    const { client, backup } = clientFor(mailchimp({ apiKey: "key", fetch: jsonCapture(rows).fetch }));

    const sending = client.send({ ...message, to: "Ada <ada@example.com>", cc: "cc@example.com", bcc: "bcc@example.com" });

    return { sending, backup };
  };

  test("falls back when every recipient was rejected", async () => {
    const { sending, backup } = send(["ADA@example.com", "cc@example.com", "bcc@example.com"]);

    await expect(sending).resolves.toMatchObject({ adapter: "backup" });
    expect(backup.raw.sent).toHaveLength(1);
  });

  test.each([
    ["omits CC and BCC", ["ada@example.com"]],
    ["repeats one recipient", ["ada@example.com", "ada@example.com", "ada@example.com"]],
  ])("stops when the response %s, so nobody is emailed twice", async (_name, rejected) => {
    const { sending, backup } = send(rejected);
    const error = await rejectionOf(sending, EmailRouteError);

    expect(error.failures[0]).toMatchObject({ adapter: "mailchimp", delivery: "unknown", rejectedCount: 1 });
    expect(backup.raw.sent).toHaveLength(0);
  });
});

describe("Mailchimp native message recipients", () => {
  const original = { email: "user@example.com" };
  const replacement = { email: "other@example.com" };
  const rejected = { ...original, status: "rejected" };

  function send(to: readonly { email?: string }[], rows: readonly { email: string; status: string }[]) {
    const capture = jsonCapture(rows);
    const backup = memoryAdapter("backup");

    const client = createEmailClient({
      adapters: [mailchimp({ apiKey: "key", fetch: capture.fetch }), backup],
      fallback: { adapters: ["backup"] },
    });

    const sending = client.send(message, {
      native: { mailchimp: { body: { message: { from_email: message.from, text: "Hello", to } } } },
    });

    return { sending, backup, calls: capture.calls };
  }

  test("a complete refusal of replacement recipients falls back to the original address", async () => {
    const { sending, backup, calls } = send([replacement], [{ ...replacement, status: "invalid" }]);

    await expect(sending).resolves.toMatchObject({ adapter: "backup" });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.json.message.to).toEqual([replacement]);
    expect(backup.raw.sent).toHaveLength(1);
    expect(backup.raw.sent[0]?.message.to).toBe(original.email);
  });

  test.each([
    ["an omitted recipient", [original, replacement]],
    ["an unrecognized recipient", [original, {}]],
    ["an empty recipient list", []],
  ] as const)("keeps delivery unknown for %s", async (_label, to) => {
    const { sending, backup, calls } = send(to, [rejected]);
    const error = await rejectionOf(sending, EmailRouteError);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.json.message.to).toEqual(to);
    expect(error.failures[0]).toMatchObject({ adapter: "mailchimp", delivery: "unknown" });
    expect(backup.raw.sent).toHaveLength(0);
  });

  test("an accepted recipient prevents fallback after a mixed response", async () => {
    const { sending, backup } = send([original, replacement], [rejected, { ...replacement, status: "sent" }]);

    await expect(sending).resolves.toMatchObject({ adapter: "mailchimp", accepted: [replacement.email] });
    expect(backup.raw.sent).toHaveLength(0);
  });
});

describe("default fallback policy with real HTTP adapters", () => {
  for (const [name, create] of Object.entries(PRIMARIES)) {
    test(`${name} discards a Node response stream and falls back on 401`, async () => {
      const body = Readable.from(["declined"]);
      const response = new Response(null, { status: 401 });

      // Custom fetch implementations such as node-fetch 2 expose a Node Readable.
      Object.defineProperty(response, "body", { value: body });
      const { client, backup } = clientFor(create(stubFetch(async () => response)));

      await expect(client.send(message)).resolves.toMatchObject({ adapter: "backup" });
      expect(backup.raw.sent).toHaveLength(1);
      expect(body.destroyed).toBe(true);
    });

    test(`${name} preserves a retryable 503 when cleanup throws synchronously`, async () => {
      const response = new Response("unavailable", { status: 503 });

      Object.defineProperty(response.body, "cancel", {
        value() {
          throw new Error("cleanup failed");
        },
      });

      const { client, backup } = clientFor(create(stubFetch(async () => response)));
      const error = await rejectionOf(client.send(message), EmailRouteError);

      expect(error.failures[0]).toMatchObject({ status: 503, delivery: "unknown", retryable: true });
      expect(backup.raw.sent).toHaveLength(0);
    });

    for (const status of [401, 422]) {
      test(`${name} ${status} falls back to the next adapter`, async () => {
        const primary = scriptedFetch([{ status }]);
        const { client, backup } = clientFor(create(primary.fetch));

        await expect(client.send(message)).resolves.toMatchObject({ adapter: "backup" });
        expect(primary.calls()).toBe(1);
        expect(backup.raw.sent).toHaveLength(1);
      });
    }

    for (const status of [408, 429, 500, 503]) {
      test(`${name} ${status} stops without trying the next adapter`, async () => {
        const primary = scriptedFetch([{ status }]);
        const { client, backup } = clientFor(create(primary.fetch));

        const error = await rejectionOf(client.send(message), EmailRouteError);
        expect(error.failures).toHaveLength(1);
        expect(error.failures[0]).toMatchObject({ adapter: name, status, delivery: "unknown" });
        expect(backup.raw.sent).toHaveLength(0);
      });
    }

    const transportFailures = {
      timeout: new DOMException("The operation timed out.", "TimeoutError"),
      "network error": new TypeError("fetch failed"),
    } satisfies Record<string, Error>;

    for (const [kind, failure] of Object.entries(transportFailures)) {
      test(`${name} ${kind} stops without trying the next adapter`, async () => {
        const primary = scriptedFetch([{ error: failure }]);
        const { client, backup } = clientFor(create(primary.fetch));

        const error = await rejectionOf(client.send(message), EmailRouteError);
        expect(error.failures[0]).toMatchObject({ adapter: name, delivery: "unknown" });
        expect(backup.raw.sent).toHaveLength(0);
      });
    }

    test(`${name} retry ending in 422 after an ambiguous 503 still stops`, async () => {
      const primary = scriptedFetch([{ status: 503 }, { status: 422 }]);
      const { client, backup } = clientFor(create(primary.fetch), { maxAttempts: 2 });

      const error = await rejectionOf(client.send(message), EmailRouteError);
      expect(primary.calls()).toBe(2);
      expect(error.failures[0]).toMatchObject({ adapter: name, status: 422, delivery: "unknown" });
      expect(backup.raw.sent).toHaveLength(0);
    });

    test(`${name} retry ending in 422 after a definite 401 falls back`, async () => {
      const primary = scriptedFetch([{ status: 401 }, { status: 422 }]);
      const { client, backup } = clientFor(create(primary.fetch), { maxAttempts: 2 });

      await expect(client.send(message)).resolves.toMatchObject({ adapter: "backup" });
      expect(primary.calls()).toBe(2);
      expect(backup.raw.sent).toHaveLength(1);
    });
  }

  const personalizedInput = {
    message: { from: "hello@example.com", subject: "Hi %recipient.name%", text: "Hello" },
    recipients: [
      { to: "a@example.com", variables: { name: "A" } },
      { to: "b@example.com", variables: { name: "B" } },
    ],
  };

  test.each(["cloudflare", "primitive"])(
    "%s falls back after an explicit rejection in a successful HTTP response",
    async (provider) => {
      const rejected = ["a@example.com"];

      const capture = jsonCapture(
        provider === "cloudflare"
          ? { success: true, result: { delivered: [], queued: [], permanent_bounces: rejected } }
          : { data: { accepted: [], rejected } },
      );

      const primary =
        provider === "cloudflare"
          ? cloudflare({ accountId: "account", apiToken: "key", fetch: capture.fetch })
          : primitive({ apiKey: "key", fetch: capture.fetch });

      const { client, backup } = clientFor(primary);

      const result = await client.sendPersonalized({
        message: personalizedInput.message,
        recipients: [{ to: "a@example.com", variables: { name: "A" } }],
      });

      expect(result.adapter).toBe("backup");
      expect(capture.calls).toHaveLength(1);
      expect(backup.raw?.sent).toHaveLength(1);
    },
  );

  test("native personalized 422 falls back to the next adapter", async () => {
    const primary = scriptedFetch([{ status: 422 }]);
    const { client, backup } = clientFor(PRIMARIES.sendgrid(primary.fetch));

    await expect(client.sendPersonalized(personalizedInput)).resolves.toMatchObject({
      adapter: "backup",
    });
    expect(backup.raw.sent).toHaveLength(2);
  });

  test("native personalized retry ending in 422 after an ambiguous 503 still stops", async () => {
    const primary = scriptedFetch([{ status: 503 }, { status: 422 }]);
    const { client, backup } = clientFor(PRIMARIES.sendgrid(primary.fetch), { maxAttempts: 2 });

    const error = await rejectionOf(
      client.sendPersonalized(personalizedInput),
      EmailAllRecipientsFailedError,
    );

    expect(primary.calls()).toBe(2);
    expect(error.failures[0]).toMatchObject({ status: 422, delivery: "unknown" });
    expect(backup.raw.sent).toHaveLength(0);
  });
});
