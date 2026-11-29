import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { loops } from "./loops.js";
import { mailtrap } from "./mailtrap.js";
import { plunk } from "./plunk.js";
import { scaleway } from "./scaleway.js";
import type { EmailAddress, EmailAttachment, EmailHeader } from "./types.js";
import { base64, context, jsonCapture } from "../test-support/adapter-fixtures.js";

type Mailbox = { email: string; name: string | undefined; asObject: boolean };

type ProviderAddress = { email: string; name?: string };

type GeneratedAttachment = {
  filename: string;
  content: string;
  contentType: string | undefined;
  contentId: string | undefined;
  disposition: "attachment" | "inline" | undefined;
};

type MetadataValue = string | number | boolean | null;

const emailArbitrary = fc
  .tuple(fc.stringMatching(/^[a-z][a-z0-9]{0,7}$/), fc.constantFrom("example.com", "example.org"))
  .map(([local, domain]) => `${local}@${domain}`);

const mailboxArbitrary: fc.Arbitrary<Mailbox> = fc.record({
  email: emailArbitrary,
  name: fc.option(fc.stringMatching(/^[A-Z][a-z]{0,7}$/), { nil: undefined }),
  asObject: fc.boolean(),
});

const mailboxesArbitrary = fc.array(mailboxArbitrary, { minLength: 1, maxLength: 3 });

const headersArbitrary: fc.Arbitrary<EmailHeader[]> = fc.uniqueArray(
  fc.record({
    name: fc.stringMatching(/^X-[A-Z][a-z]{1,8}$/),
    value: fc.stringMatching(/^[a-z0-9]{1,8}$/),
  }),
  { minLength: 1, maxLength: 3, selector: (header) => header.name.toLowerCase() },
);

const attachmentsArbitrary: fc.Arbitrary<GeneratedAttachment[]> = fc.array(
  fc.record({
    filename: fc.stringMatching(/^[a-z]{1,8}\.txt$/),
    content: fc.string({ minLength: 1, maxLength: 40 }),
    contentType: fc.option(fc.constantFrom("text/plain", "image/png"), { nil: undefined }),
    contentId: fc.option(fc.stringMatching(/^[a-z0-9-]{1,12}$/), { nil: undefined }),
    disposition: fc.option(fc.constantFrom("attachment" as const, "inline" as const), {
      nil: undefined,
    }),
  }),
  { minLength: 1, maxLength: 3 },
);

const metadataArbitrary: fc.Arbitrary<Record<string, MetadataValue>> = fc.dictionary(
  fc.stringMatching(/^[a-z][A-Za-z0-9]{0,8}$/),
  fc.oneof(fc.stringMatching(/^[a-z0-9]{0,8}$/), fc.integer(), fc.boolean(), fc.constant(null)),
  { minKeys: 1, maxKeys: 4 },
);

function addressInput(mailbox: Mailbox): EmailAddress {
  if (mailbox.asObject) {
    return mailbox.name === undefined
      ? { email: mailbox.email }
      : { email: mailbox.email, name: mailbox.name };
  }

  return mailbox.name === undefined ? mailbox.email : `${mailbox.name} <${mailbox.email}>`;
}

function providerAddress(mailbox: Mailbox): ProviderAddress {
  return mailbox.name === undefined
    ? { email: mailbox.email }
    : { email: mailbox.email, name: mailbox.name };
}

function formattedAddress(mailbox: Mailbox) {
  return mailbox.name === undefined ? mailbox.email : `${mailbox.name} <${mailbox.email}>`;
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

function metadataStrings(metadata: Record<string, MetadataValue>) {
  return Object.fromEntries(
    Object.entries(metadata).map(([key, value]) => [key, value === null ? "" : String(value)]),
  );
}

describe("fix 76fc0ef (#37): Scaleway gets address objects, a header list, Reply-To and attachments", () => {
  test("the request body follows Scaleway's CreateEmail fields", async () => {
    await fc.assert(
      fc.asyncProperty(
        mailboxArbitrary,
        mailboxesArbitrary,
        fc.array(mailboxArbitrary, { maxLength: 2 }),
        headersArbitrary,
        fc.option(mailboxArbitrary, { nil: undefined }),
        attachmentsArbitrary,
        async (from, to, cc, headers, replyTo, attachments) => {
          const capture = jsonCapture({ emails: [{ id: "scw_1" }] });

          await scaleway({ secretKey: "key", projectId: "project", fetch: capture.fetch }).send(
            {
              from: addressInput(from),
              to: to.map(addressInput),
              cc: cc.length > 0 ? cc.map(addressInput) : undefined,
              replyTo: replyTo ? addressInput(replyTo) : undefined,
              subject: "Hello",
              text: "Hello",
              headers,
              attachments: attachments.map(attachmentInput),
            },
            context,
          );

          const replyHeader = replyTo ? [{ key: "Reply-To", value: formattedAddress(replyTo) }] : [];

          expect(capture.calls[0]?.json).toMatchObject({
            from: providerAddress(from),
            to: to.map(providerAddress),
            additional_headers: [
              ...headers.map((header) => ({ key: header.name, value: header.value })),
              ...replyHeader,
            ],
            attachments: attachments.map((attachment) => ({
              name: attachment.filename,
              type: attachment.contentType ?? "application/octet-stream",
              content: base64(attachment.content),
            })),
          });
          expect(capture.calls[0]?.json.cc).toEqual(
            cc.length > 0 ? cc.map(providerAddress) : undefined,
          );
        },
      ),
    );
  });
});

describe("fix 76fc0ef (#37): Plunk gets address objects, headers, reply and attachments", () => {
  test("the request body follows Plunk's send fields", async () => {
    await fc.assert(
      fc.asyncProperty(
        mailboxArbitrary,
        mailboxesArbitrary,
        headersArbitrary,
        mailboxArbitrary,
        attachmentsArbitrary,
        async (from, to, headers, replyTo, attachments) => {
          const capture = jsonCapture({ success: true, data: { emails: [{ email: "plunk_1" }] } });

          await plunk({ apiKey: "key", fetch: capture.fetch }).send(
            {
              from: addressInput(from),
              to: to.map(addressInput),
              replyTo: addressInput(replyTo),
              subject: "Hello",
              text: "Hello",
              headers,
              attachments: attachments.map(attachmentInput),
            },
            context,
          );

          expect(capture.calls[0]?.json).toEqual({
            to: to.map(providerAddress),
            from: providerAddress(from),
            subject: "Hello",
            body: "Hello",
            headers: Object.fromEntries(headers.map((header) => [header.name, header.value])),
            reply: replyTo.email,
            attachments: attachments.map((attachment) => ({
              filename: attachment.filename,
              content: base64(attachment.content),
              contentType: attachment.contentType ?? "application/octet-stream",
              contentId: attachment.contentId,
              disposition: attachment.disposition,
            })),
          });
        },
      ),
    );
  });
});

describe("fix 76fc0ef (#37): Mailtrap carries reply_to and metadata as string custom_variables", () => {
  test("replyTo and metadata reach the request body", async () => {
    await fc.assert(
      fc.asyncProperty(
        mailboxArbitrary,
        mailboxArbitrary,
        metadataArbitrary,
        async (from, replyTo, metadata) => {
          const capture = jsonCapture({ success: true, message_ids: ["mt_1"] });

          await mailtrap({ apiKey: "key", fetch: capture.fetch }).send(
            {
              from: addressInput(from),
              to: "ada@example.com",
              replyTo: addressInput(replyTo),
              subject: "Hello",
              text: "Hello",
              metadata,
            },
            context,
          );

          expect(capture.calls[0]?.json.reply_to).toEqual(providerAddress(replyTo));
          expect(capture.calls[0]?.json.custom_variables).toEqual(metadataStrings(metadata));
        },
      ),
    );
  });
});

describe("fix 76fc0ef (#37): Loops sends attachments in its transactional body", () => {
  test("every attachment is sent as { filename, contentType, data }", async () => {
    await fc.assert(
      fc.asyncProperty(attachmentsArbitrary, async (attachments) => {
        const capture = jsonCapture({ success: true });

        await loops({ apiKey: "key", transactionalId: "tx_1", fetch: capture.fetch }).send(
          {
            from: "hello@example.com",
            to: "ada@example.com",
            subject: "Hello",
            text: "Hello",
            attachments: attachments.map(attachmentInput),
          },
          context,
        );

        expect(capture.calls[0]?.json.attachments).toEqual(
          attachments.map((attachment) => ({
            filename: attachment.filename,
            contentType: attachment.contentType ?? "application/octet-stream",
            data: base64(attachment.content),
          })),
        );
      }),
    );
  });
});
