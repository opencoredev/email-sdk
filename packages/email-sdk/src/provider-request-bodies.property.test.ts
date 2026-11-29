import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { plunk } from "./plunk.js";
import { scaleway } from "./scaleway.js";
import type { EmailAddress } from "./types.js";
import { context, jsonCapture } from "../test-support/adapter-fixtures.js";

type Mailbox = { email: string; name: string | undefined; asObject: boolean };

const emailArbitrary = fc
  .tuple(fc.stringMatching(/^[a-z][a-z0-9]{0,7}$/), fc.constantFrom("example.com", "example.org"))
  .map(([local, domain]) => `${local}@${domain}`);

const mailboxArbitrary: fc.Arbitrary<Mailbox> = fc.record({
  email: emailArbitrary,
  name: fc.option(fc.stringMatching(/^[A-Z][a-z]{0,7}$/), { nil: undefined }),
  asObject: fc.boolean(),
});

function addressInput(mailbox: Mailbox): EmailAddress {
  if (mailbox.asObject) {
    return mailbox.name === undefined
      ? { email: mailbox.email }
      : { email: mailbox.email, name: mailbox.name };
  }

  return mailbox.name === undefined ? mailbox.email : `${mailbox.name} <${mailbox.email}>`;
}

type AdapterName = "scaleway" | "plunk";

type WireAddress = string | { email: string; name?: string };

function wireAddress(mailbox: Mailbox) {
  return mailbox.name === undefined
    ? { email: mailbox.email }
    : { email: mailbox.email, name: mailbox.name };
}

// Scaleway documents object addresses only; Plunk also takes a bare email, but never "Name <email>".
function acceptedWireAddresses(adapterName: AdapterName, mailbox: Mailbox): WireAddress[] {
  return adapterName === "plunk" && mailbox.name === undefined
    ? [mailbox.email, wireAddress(mailbox)]
    : [wireAddress(mailbox)];
}

function expectWireAddresses(adapterName: AdapterName, sent: WireAddress[], mailboxes: Mailbox[]) {
  expect(sent).toHaveLength(mailboxes.length);

  for (const [index, mailbox] of mailboxes.entries()) {
    expect(acceptedWireAddresses(adapterName, mailbox)).toContainEqual(sent[index]);
  }
}

describe("fix 76fc0ef (#37): Scaleway and Plunk send addresses in their documented object form", () => {
  test("Scaleway and Plunk send addresses as { email, name } objects, never as Name <email> strings", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom("scaleway" as const, "plunk" as const),
        mailboxArbitrary,
        fc.array(mailboxArbitrary, { minLength: 1, maxLength: 3 }),
        fc.array(mailboxArbitrary, { maxLength: 2 }),
        async (adapterName, from, to, cc) => {
          const capture = jsonCapture({ emails: [{ id: "msg_1" }] });

          const message = {
            from: addressInput(from),
            to: to.map(addressInput),
            subject: "Hello",
            text: "Hello",
          };

          if (adapterName === "scaleway") {
            await scaleway({ secretKey: "key", projectId: "project", fetch: capture.fetch }).send(
              { ...message, cc: cc.length > 0 ? cc.map(addressInput) : undefined },
              context,
            );
          } else {
            await plunk({ apiKey: "key", fetch: capture.fetch }).send(message, context);
          }

          const body = capture.calls[0]?.json;

          expectWireAddresses(adapterName, [body.from], [from]);
          expectWireAddresses(adapterName, body.to, to);

          if (adapterName === "scaleway") expectWireAddresses(adapterName, body.cc ?? [], cc);
        },
      ),
    );
  });
});
