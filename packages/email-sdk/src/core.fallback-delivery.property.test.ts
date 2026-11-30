import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { createEmailClient } from "./core.js";
import { EmailRouteError } from "./errors.js";
import type { JsonValue } from "./internal/decode.js";
import { lettermint } from "./lettermint.js";
import { mailgun } from "./mailgun.js";
import { postmark } from "./postmark.js";
import { resend } from "./resend.js";
import { sendgrid } from "./sendgrid.js";
import { memoryAdapter } from "./testing.js";
import type { EmailAdapter } from "./types.js";
import { message } from "../test-support/core-fixtures.js";
import { stubFetch } from "../test-support/fetch.js";

// Hand-written adapters plus SendGrid, which builds its HTTP error in the shared jsonProvider.
const PRIMARIES = {
  resend: (fetch) => resend({ apiKey: "re_test", fetch }),
  sendgrid: (fetch) => sendgrid({ apiKey: "SG.test", fetch }),
  postmark: (fetch) => postmark({ serverToken: "pm_test", fetch }),
  mailgun: (fetch) => mailgun({ apiKey: "mg_test", domain: "mg.example.test", fetch }),
  lettermint: (fetch) => lettermint({ apiToken: "lm_test", fetch }),
} satisfies Record<string, (fetch: typeof globalThis.fetch) => EmailAdapter>;

const primary = fc.constantFrom(...Object.entries(PRIMARIES));

const AMBIGUOUS_4XX = [408, 409, 429];

const definiteRejection = fc
  .integer({ min: 400, max: 499 })
  .filter((status) => !AMBIGUOUS_4XX.includes(status));

const ambiguousFailure = fc.oneof(
  fc.constantFrom(...AMBIGUOUS_4XX),
  fc.integer({ min: 500, max: 599 }),
);

const errorBody = fc.oneof(
  fc.record({ message: fc.string({ maxLength: 40 }) }),
  fc.record({ error: fc.record({ code: fc.string({ maxLength: 12 }) }) }),
  fc.constant({}),
);

function respondingWith(status: number, body: JsonValue) {
  const returned: number[] = [];

  const fetch = stubFetch(async () => {
    returned.push(status);

    return new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  });

  return { fetch, returned: () => returned };
}

function clientFor(create: (fetch: typeof globalThis.fetch) => EmailAdapter, fetch: typeof globalThis.fetch) {
  const backup = memoryAdapter("backup");

  const client = createEmailClient({
    adapters: [create(fetch), backup],
    fallback: { adapters: ["backup"] },
  });

  return { client, backup };
}

describe("fix e0ee155 (#322): definite HTTP 4xx rejections fall back to the next adapter", () => {
  test("any 4xx other than 408, 409 and 429 moves to the fallback adapter", async () => {
    await fc.assert(
      fc.asyncProperty(primary, definiteRejection, errorBody, async ([name, create], status, body) => {
        const response = respondingWith(status, body);
        const { client, backup } = clientFor(create, response.fetch);

        let adapter: string | undefined;

        try {
          adapter = (await client.send(message)).adapter;
        } catch (error) {
          // Only the historical outcome, a route that stopped at the primary's own rejection, is
          // the contract failure; anything else is a fixture or harness problem and escapes as is.
          const stoppedAtPrimary =
            error instanceof EmailRouteError &&
            error.failures.length === 1 &&
            error.failures[0]?.adapter === name &&
            error.failures[0]?.status === status;

          if (!stoppedAtPrimary) throw error;
        }

        expect(response.returned()).toEqual([status]);
        expect(backup.raw.sent).toHaveLength(1);
        expect(adapter).toBe("backup");
      }),
      { numRuns: 150 },
    );
  });

  test("408, 409, 429 and 5xx stay unknown and never reach the fallback adapter", async () => {
    await fc.assert(
      fc.asyncProperty(primary, ambiguousFailure, errorBody, async ([name, create], status, body) => {
        const response = respondingWith(status, body);
        const { client, backup } = clientFor(create, response.fetch);

        const sending = client.send(message);

        await expect(sending).rejects.toBeInstanceOf(EmailRouteError);
        await expect(sending).rejects.toMatchObject({
          failures: [{ adapter: name, status, delivery: "unknown" }],
        });
        expect(backup.raw.sent).toHaveLength(0);
      }),
      { numRuns: 100 },
    );
  });
});
