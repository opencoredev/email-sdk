import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { createEmailClient } from "./core.js";
import { EmailValidationError } from "./errors.js";
import { memoryAdapter } from "./testing.js";
import type { EmailAttachment, EmailMessage } from "./types.js";
import { message } from "../test-support/core-fixtures.js";
import { rejectionOf } from "../test-support/assertions.js";

const attachment: fc.Arbitrary<EmailAttachment> = fc.record({
  filename: fc.string({ minLength: 1, maxLength: 12 }),
  content: fc.string({ maxLength: 20 }),
});

// What an untyped JavaScript caller can leave in, or pass as, an attachments list.
type LooseEntry = EmailAttachment | null | undefined | string | number | boolean | readonly string[];

type LooseAttachments =
  | readonly LooseEntry[]
  | Exclude<LooseEntry, null | undefined>
  | Readonly<Record<string, string>>;

const emptyEntry: fc.Arbitrary<LooseEntry> = fc.oneof(
  fc.constant(null),
  fc.constant(undefined),
  fc.string({ maxLength: 12 }),
  fc.integer(),
  fc.boolean(),
  fc.array(fc.string({ maxLength: 4 }), { maxLength: 3 }),
);

const listWithEmptyEntry = fc
  .tuple(
    fc.array(attachment, { maxLength: 4 }),
    emptyEntry,
    fc.array(fc.oneof(attachment, emptyEntry), { maxLength: 4 }),
  )
  .map(([valid, entry, rest]) => ({ index: valid.length, attachments: [...valid, entry, ...rest] }));

const notAList = fc.oneof(
  fc.string({ maxLength: 12 }),
  fc.integer(),
  fc.boolean(),
  attachment,
  fc.dictionary(fc.string({ maxLength: 6 }), fc.string({ maxLength: 6 }), { maxKeys: 3 }),
);

function sendWithAttachments(attachments: LooseAttachments) {
  const adapter = memoryAdapter("primary");
  const client = createEmailClient({ adapters: [adapter] });
  // SAFETY: deliberately invalid runtime input, as an untyped JavaScript caller would pass it.
  const sending = client.send({ ...message, attachments } as EmailMessage);

  return { sending, sent: adapter.raw.sent };
}

describe("fix 445d658 (#347): empty attachment entries are rejected with EmailValidationError", () => {
  test("the first non-object entry is named in the validation error and nothing is sent", async () => {
    await fc.assert(
      fc.asyncProperty(listWithEmptyEntry, async ({ index, attachments }) => {
        const { sending, sent } = sendWithAttachments(attachments);

        const error = await rejectionOf(sending, EmailValidationError);

        expect(error.message).toBe(`Email message attachments[${index}] must be an object.`);
        expect(sent).toHaveLength(0);
      }),
      { numRuns: 200 },
    );
  });

  test("attachments that are not a list are rejected and nothing is sent", async () => {
    await fc.assert(
      fc.asyncProperty(notAList, async (attachments) => {
        const { sending, sent } = sendWithAttachments(attachments);

        const error = await rejectionOf(sending, EmailValidationError);

        expect(error.message).toBe("Email message attachments must be an array.");
        expect(sent).toHaveLength(0);
      }),
      { numRuns: 200 },
    );
  });
});
