import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import fc from "fast-check";
import { cloudflare } from "./cloudflare.js";
import type {
  CloudflareSendEmailAddress,
  CloudflareSendEmailAttachment,
  CloudflareSendEmailMessage,
  CloudflareSendEmailResult,
} from "./cloudflare.js";
import { EmailAdapterError } from "./errors.js";
import type { EmailAddress, EmailAttachment, EmailHeader, EmailMessage } from "./types.js";
import { cloudflareMessage, context } from "../test-support/adapter-fixtures.js";
import { defined, rejectionOf } from "../test-support/assertions.js";
import { stubFetch } from "../test-support/fetch.js";

type Sender = { email: string; name: string | undefined; asObject: boolean };

type GeneratedAttachment = {
  filename: string;
  content: string;
  contentType: string | undefined;
  contentId: string | undefined;
  disposition: "attachment" | "inline" | undefined;
};

type GeneratedMessage = {
  from: Sender;
  replyTo: Sender | undefined;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  text: string;
  html: string | undefined;
  headers: EmailHeader[];
  attachments: GeneratedAttachment[];
};

const emailArbitrary = fc
  .tuple(fc.stringMatching(/^[a-z][a-z0-9]{0,7}$/), fc.constantFrom("example.com", "example.org"))
  .map(([local, domain]) => `${local}@${domain}`);

const senderArbitrary: fc.Arbitrary<Sender> = fc.record({
  email: emailArbitrary,
  name: fc.option(fc.stringMatching(/^[A-Z][a-z]{0,7}$/), { nil: undefined }),
  asObject: fc.boolean(),
});

const attachmentArbitrary: fc.Arbitrary<GeneratedAttachment> = fc.record({
  filename: fc.stringMatching(/^[a-z]{1,8}\.txt$/),
  content: fc.string({ minLength: 1, maxLength: 40 }),
  contentType: fc.option(fc.constantFrom("text/plain", "image/png"), { nil: undefined }),
  contentId: fc.option(fc.stringMatching(/^[a-z0-9-]{1,12}$/), { nil: undefined }),
  disposition: fc.option(fc.constantFrom("attachment" as const, "inline" as const), {
    nil: undefined,
  }),
});

const messageArbitrary: fc.Arbitrary<GeneratedMessage> = fc.record({
  from: senderArbitrary,
  replyTo: fc.option(senderArbitrary, { nil: undefined }),
  to: fc.array(emailArbitrary, { minLength: 1, maxLength: 3 }),
  cc: fc.array(emailArbitrary, { maxLength: 2 }),
  bcc: fc.array(emailArbitrary, { maxLength: 2 }),
  subject: fc.stringMatching(/^[A-Za-z0-9 ]{1,20}$/),
  text: fc.stringMatching(/^[A-Za-z0-9 ]{1,20}$/),
  html: fc.option(fc.stringMatching(/^<p>[a-z]{1,10}<\/p>$/), { nil: undefined }),
  headers: fc.uniqueArray(
    fc.record({
      name: fc.stringMatching(/^X-[A-Z][a-z]{1,8}$/),
      value: fc.stringMatching(/^[a-z0-9]{1,8}$/),
    }),
    { maxLength: 3, selector: (header) => header.name.toLowerCase() },
  ),
  attachments: fc.array(attachmentArbitrary, { maxLength: 3 }),
});

const retryableCodes: ReadonlySet<string> = new Set([
  "E_RATE_LIMIT_EXCEEDED",
  "E_INTERNAL_SERVER_ERROR",
]);

const bindingErrorCodeArbitrary = fc.option(
  fc.oneof(
    fc.constantFrom(...retryableCodes),
    fc.constantFrom("E_VALIDATION_ERROR", "E_SENDER_NOT_VERIFIED", "E_RECIPIENT_SUPPRESSED"),
    fc.stringMatching(/^E_[A-Z_]{1,16}$/),
  ),
  { nil: undefined },
);

// Every request the REST transport makes lands here instead of the network.
const httpRequests: string[] = [];

const realFetch = globalThis.fetch;

beforeAll(() => {
  globalThis.fetch = stubFetch(async (input) => {
    httpRequests.push(String(input));

    return Response.json({ success: true, result: { delivered: [], queued: [] } });
  });
});

afterAll(() => {
  globalThis.fetch = realFetch;
});

function senderInput(sender: Sender): EmailAddress {
  if (sender.asObject) {
    return sender.name === undefined
      ? { email: sender.email }
      : { email: sender.email, name: sender.name };
  }

  return sender.name === undefined ? sender.email : `${sender.name} <${sender.email}>`;
}

function wireAddress(sender: Sender): CloudflareSendEmailAddress {
  return sender.name === undefined ? sender.email : { email: sender.email, name: sender.name };
}

function attachmentInput(attachment: GeneratedAttachment): EmailAttachment {
  return {
    filename: attachment.filename,
    content: attachment.content,
    contentType: attachment.contentType,
    contentId: attachment.contentId,
    disposition: attachment.disposition,
  };
}

function messageInput(generated: GeneratedMessage): EmailMessage {
  return {
    from: senderInput(generated.from),
    to: generated.to,
    cc: generated.cc.length > 0 ? generated.cc : undefined,
    bcc: generated.bcc.length > 0 ? generated.bcc : undefined,
    replyTo: generated.replyTo ? senderInput(generated.replyTo) : undefined,
    subject: generated.subject,
    text: generated.text,
    html: generated.html,
    headers: generated.headers.length > 0 ? generated.headers : undefined,
    attachments:
      generated.attachments.length > 0 ? generated.attachments.map(attachmentInput) : undefined,
  };
}

function definedKeys(record: CloudflareSendEmailMessage | CloudflareSendEmailAttachment) {
  return Object.entries(record).flatMap(([key, value]) => (value === undefined ? [] : [key]));
}

function recordingBinding(result: CloudflareSendEmailResult | undefined) {
  const payloads: CloudflareSendEmailMessage[] = [];

  return {
    payloads,
    binding: {
      async send(payload: CloudflareSendEmailMessage) {
        payloads.push(payload);

        return result;
      },
    },
  };
}

function recipientsOf(generated: GeneratedMessage) {
  return [...generated.to, ...generated.cc, ...generated.bcc];
}

describe("fix fd13171 (#195): cloudflare({ binding }) sends through the Worker binding", () => {
  test("a binding adapter sends through the binding and never over HTTP", async () => {
    await fc.assert(
      fc.asyncProperty(messageArbitrary, async (generated) => {
        httpRequests.length = 0;
        const { binding, payloads } = recordingBinding({ messageId: "msg_1" });

        const response = await cloudflare({ binding }).send(messageInput(generated), context);

        expect({ binding: payloads.length, http: httpRequests }).toEqual({ binding: 1, http: [] });
        expect(response.accepted).toEqual(recipientsOf(generated));
      }),
    );
  });
});

describe("fix 20d4db4: the Worker binding payload uses Cloudflare's binding field names", () => {
  test("named from and replyTo reach the binding as { email, name } with no snake_case fields", async () => {
    await fc.assert(
      fc.asyncProperty(messageArbitrary, async (generated) => {
        const { binding, payloads } = recordingBinding({ messageId: "msg_1" });

        await cloudflare({ binding }).send(messageInput(generated), context);

        const payload = defined(payloads[0]);

        expect(payload.from).toEqual(wireAddress(generated.from));
        expect(payload.replyTo).toEqual(
          generated.replyTo ? wireAddress(generated.replyTo) : undefined,
        );
        expect(definedKeys(payload)).not.toContain("reply_to");

        for (const attachment of payload.attachments ?? []) {
          expect(definedKeys(attachment)).not.toContain("content_id");
        }
      }),
    );
  });
});

describe("fix a7044db: a binding send that resolves without a result still succeeds", () => {
  test("the response id is the result's messageId, or undefined when the binding returns nothing", async () => {
    const resultArbitrary = fc.option(
      fc.record({ messageId: fc.stringMatching(/^[a-z0-9]{1,12}$/) }, { requiredKeys: [] }),
      { nil: undefined, freq: 2 },
    );

    await fc.assert(
      fc.asyncProperty(messageArbitrary, resultArbitrary, async (generated, result) => {
        const { binding, payloads } = recordingBinding(result);

        // Only the historical failure becomes the compared value: the binding took the message and
        // resolved, then the adapter rejected while reading its empty result. Any other error escapes.
        const outcome = await cloudflare({ binding })
          .send(messageInput(generated), context)
          .then(
            (response) => response,
            (failure: Error) => {
              if (payloads.length !== 1 || !(failure instanceof EmailAdapterError)) throw failure;

              if (!(failure.cause instanceof TypeError)) throw failure;

              return failure;
            },
          );

        expect(payloads.map((payload) => payload.subject)).toEqual([generated.subject]);
        expect(outcome).toEqual({
          adapter: "cloudflare",
          id: result?.messageId,
          accepted: recipientsOf(generated),
          raw: result,
        });
      }),
    );
  });
});

describe("fix f69e20d: the Worker binding gets Cloudflare's attachment and error contract", () => {
  test("an attachment is inline with its contentId exactly when it has a contentId", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(attachmentArbitrary, { minLength: 1, maxLength: 4 }),
        async (attachments) => {
          const { binding, payloads } = recordingBinding({ messageId: "msg_1" });

          await cloudflare({ binding }).send(
            { ...cloudflareMessage, attachments: attachments.map(attachmentInput) },
            context,
          );

          const sent = defined(payloads[0]?.attachments);

          expect(sent).toHaveLength(attachments.length);

          for (const [index, attachment] of attachments.entries()) {
            const wire = defined(sent[index]);

            expect({ disposition: wire.disposition, contentId: wire.contentId }).toEqual(
              attachment.contentId
                ? { disposition: "inline", contentId: attachment.contentId }
                : { disposition: "attachment", contentId: undefined },
            );
          }
        },
      ),
    );
  });

  test("a binding failure is retryable exactly for Cloudflare's transient error codes", async () => {
    await fc.assert(
      fc.asyncProperty(
        bindingErrorCodeArbitrary,
        fc.stringMatching(/^[A-Za-z ]{1,20}$/),
        async (code, reason) => {
          const binding = {
            async send(): Promise<CloudflareSendEmailResult> {
              throw Object.assign(new Error(reason), { code });
            },
          };

          const error = await rejectionOf(
            cloudflare({ binding }).send(cloudflareMessage, context),
            EmailAdapterError,
          );

          expect(error.retryable).toBe(code !== undefined && retryableCodes.has(code));
        },
      ),
    );
  });
});
