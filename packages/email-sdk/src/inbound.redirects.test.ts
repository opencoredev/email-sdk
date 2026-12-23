import { describe, expect, test } from "bun:test";
import { Readable } from "node:stream";
import { rejectionOf } from "../test-support/assertions.js";
import { stubFetch } from "../test-support/fetch.js";
import { redirectingFetch } from "../test-support/redirect.js";
import {
  type InboundEmail,
  InboundError,
  fetchGraphInboundEmail,
  fetchMailgunStoredEmail,
  fetchMailtrapInboundEmail,
  fetchPostmarkInboundEmail,
  fetchResendInboundEmail,
  fetchSesInboundFromS3,
  parseBrevoInbound,
} from "./inbound.js";

type AuthenticatedRead = (fetch: typeof globalThis.fetch) => Promise<InboundEmail | Uint8Array>;

const AUTHENTICATED_READS = {
  "Brevo attachment": (fetch) => parseBrevoInbound(
    { body: JSON.stringify({ items: [{ Attachments: [{ Name: "a.pdf", DownloadToken: "tok" }] }] }) },
    { apiKey: "key", fetch },
  )[0]!.attachments[0]!.read(),
  "Graph message": (fetch) => fetchGraphInboundEmail("users/u1/messages/m1", { getAccessToken: () => "token", fetch }),
  "Mailgun stored message": (fetch) => fetchMailgunStoredEmail("https://storage-us-east4.api.mailgun.net/v3/domains/acme.test/messages/k1", { apiKey: "key", fetch }),
  "Mailtrap details": (fetch) => fetchMailtrapInboundEmail(1, "m1", { apiToken: "token", fetch }),
  "Postmark details": (fetch) => fetchPostmarkInboundEmail("m1", { serverToken: "token", fetch }),
  "Resend email": (fetch) => fetchResendInboundEmail("e1", { apiKey: "key", fetch }),
  "SES S3 object": (fetch) => fetchSesInboundFromS3({ bucket: "inbound-mail", key: "mail/m1" }, { accessKeyId: "AKID", secretAccessKey: "secret", region: "us-east-1", fetch }),
} satisfies Record<string, AuthenticatedRead>;

describe("inbound redirects", () => {
  for (const [name, read] of Object.entries<AuthenticatedRead>(AUTHENTICATED_READS)) {
    test(`${name} request is not redirected to another origin`, async () => {
      const redirect = redirectingFetch(307);

      try {
        const error = await rejectionOf(read(redirect.fetch), InboundError);

        expect(redirect.received).toEqual([]);
        expect(error).toMatchObject({ reason: "fetch_failed", status: 307 });
      } finally {
        redirect.stop();
      }
    });
  }

  test("a signed download URL without credentials still follows redirects", async () => {
    const redirect = redirectingFetch(302);
    const details = { id: "m1", attachments: [{ filename: "a.pdf", download_url: "https://files.mailtrap.test/a" }] };

    const fetch = stubFetch(async (input, init) =>
      String(input).startsWith("https://files.") ? redirect.fetch(input, init) : Response.json(details),
    );

    try {
      const email = await fetchMailtrapInboundEmail(1, "m1", { apiToken: "token", fetch });

      expect(new TextDecoder().decode(await email.attachments[0]!.read())).toBe('{"id":"redirected"}');
      expect(redirect.received).toEqual(["GET"]);
    } finally {
      redirect.stop();
    }
  });
});

describe("Mailtrap authenticated details", () => {
  const read = (response: Response) =>
    fetchMailtrapInboundEmail(1, "m1", { apiToken: "fixture", fetch: stubFetch(async () => response) });

  test("rejects a redirect without reading the body or waiting for cancellation", async () => {
    let pulls = 0;
    let cancels = 0;

    const body = new ReadableStream({
      pull() {
        pulls += 1;
      },
      cancel() {
        cancels += 1;

        return new Promise<void>(() => {});
      },
    }, { highWaterMark: 0 });

    const error = await rejectionOf(read(new Response(body, {
      status: 307,
      headers: { Location: "https://mailbox.example.test/moved" },
    })), InboundError);

    expect(error).toMatchObject({ provider: "mailtrap", reason: "fetch_failed", status: 307 });
    expect(pulls).toBe(0);
    expect(cancels).toBe(1);
  }, 1000);

  test("discards a Node stream on redirect", async () => {
    const body = Readable.from(["redirect"]);
    const response = new Response(null, { status: 302 });
    Object.defineProperty(response, "body", { value: body });

    const error = await rejectionOf(read(response), InboundError);

    expect(error).toMatchObject({ provider: "mailtrap", reason: "fetch_failed", status: 302 });
    expect(body.destroyed).toBe(true);
  });

  test("keeps the redirect status if cleanup fails", async () => {
    const response = new Response("redirect", { status: 301 });

    Object.defineProperty(response.body, "cancel", {
      value() {
        throw new Error("cleanup failed");
      },
    });

    const error = await rejectionOf(read(response), InboundError);

    expect(error.message).toBe("mailtrap inbound fetch failed with HTTP 301.");
  });

  test("still parses successful details and reports ordinary error details", async () => {
    await expect(read(Response.json({ id: "m1", subject: "Hello" }))).resolves.toMatchObject({
      id: "m1", subject: "Hello",
    });

    const error = await rejectionOf(read(new Response("Inbox unavailable", { status: 403 })), InboundError);

    expect(error.message).toBe("mailtrap inbound fetch failed with HTTP 403: Inbox unavailable");
  });
});
