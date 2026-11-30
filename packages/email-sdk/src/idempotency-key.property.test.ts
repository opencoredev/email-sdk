import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { jetemail } from "./jetemail.js";
import { resend } from "./resend.js";
import type { EmailAdapter, EmailMessage } from "./types.js";
import {
  context,
  jsonCapture,
  messageWithoutMetadata,
  messageWithoutTagsOrMetadata,
} from "../test-support/adapter-fixtures.js";

type StaticHeader = { name: string; value: string };

type AdapterCase = {
  adapter(fetcher: typeof fetch, headers: Record<string, string>): EmailAdapter;
  message: EmailMessage;
};

const adapterCases: Record<"resend" | "jetemail", AdapterCase> = {
  resend: {
    adapter: (fetcher, headers) => resend({ apiKey: "key", headers, fetch: fetcher }),
    message: messageWithoutMetadata,
  },
  jetemail: {
    adapter: (fetcher, headers) => jetemail({ apiKey: "key", headers, fetch: fetcher }),
    message: messageWithoutTagsOrMetadata,
  },
};

const headerValueArbitrary = fc.stringMatching(/^[A-Za-z0-9_-]{1,24}$/);

const staticIdempotencyHeaderArbitrary: fc.Arbitrary<StaticHeader> = fc.record({
  name: fc.mixedCase(fc.constant("idempotency-key")),
  value: headerValueArbitrary,
});

const otherStaticHeadersArbitrary = fc.uniqueArray(
  fc.record({ name: fc.stringMatching(/^X-[A-Za-z]{1,10}$/), value: headerValueArbitrary }),
  { maxLength: 3, selector: (header) => header.name.toLowerCase() },
);

describe("fix 97ab553 (#187): a per-send idempotency key wins over static adapter headers", () => {
  test("Resend and JetEmail send exactly the per-send key, whatever the static header's casing", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom("resend" as const, "jetemail" as const),
        otherStaticHeadersArbitrary,
        fc.option(staticIdempotencyHeaderArbitrary, { nil: undefined, freq: 4 }),
        fc.option(headerValueArbitrary, { nil: undefined, freq: 4 }),
        async (adapterName, otherHeaders, staticKey, sendKey) => {
          const adapterCase = adapterCases[adapterName];
          const staticHeaders = staticKey ? [...otherHeaders, staticKey] : otherHeaders;
          const capture = jsonCapture({ id: "msg_123" });

          await adapterCase
            .adapter(
              capture.fetch,
              Object.fromEntries(staticHeaders.map((header) => [header.name, header.value])),
            )
            .send(adapterCase.message, { ...context, idempotencyKey: sendKey });

          const sent = capture.calls[0]?.headers;

          expect(sent?.get("idempotency-key") ?? undefined).toBe(sendKey ?? staticKey?.value);

          for (const header of otherHeaders) {
            expect(sent?.get(header.name)).toBe(header.value);
          }
        },
      ),
    );
  });
});
