---
title: "How to Send Email from Node.js and TypeScript"
description: "Send email from Node.js and TypeScript with SMTP and Nodemailer, a provider's HTTP API and fetch, or one client for any provider, and test it without sending."
type: blog
date: 2026-10-30
lastModified: 2026-11-30
search:
  tags: ["Node.js", "TypeScript", "Nodemailer"]
---

There are three ways to send email from Node.js: over SMTP with [Nodemailer](https://nodemailer.com), with an email provider's HTTP API through `fetch` or the provider's SDK, or through a provider-neutral library that wraps both. SMTP works with any mail server. An HTTP API usually authenticates with an API key (Amazon SES signs requests with AWS credentials instead) and gives you provider features such as idempotency keys and webhooks. A provider-neutral library keeps your send code the same when you switch providers or add a fallback.

This guide shows working TypeScript for each, then how to test email code without sending real messages. Every sample was typechecked against `@opencoredev/email-sdk` 3.1.0 and Nodemailer 10.6 on November 30, 2026, and the HTTP and Email SDK samples ran with `bun test` against a stubbed network. No real email was sent.

## How do I send email from Node.js?

Verify your domain, keep the credentials on the server, and send through one client you create once.

1. Verify your sending domain with your email provider and publish the DNS records it asks for, usually SPF and DKIM, then set a DMARC policy for the domain.
2. Put the API key or SMTP password in an environment variable that only server code reads.
3. Install a client: `npm install nodemailer` (Nodemailer 10 needs Node.js 20+) for SMTP, nothing for a provider's HTTP API (Node.js 18+ ships `fetch`), or `npm install @opencoredev/email-sdk` (Node.js 20+ or Bun 1.1+) for one client across providers.
4. Create the transport or client once and reuse it for every send.
5. Send a message with `from`, `to`, `subject`, a plain text part and optional HTML, plus an idempotency key where the provider supports one.
6. Run the send code in tests against a transport or adapter that records messages instead of sending them.

## Which approach to pick

|                       | SMTP with Nodemailer           | Provider HTTP API     | Email SDK                                |
| --------------------- | ------------------------------ | --------------------- | ---------------------------------------- |
| Works with            | Any SMTP server                | One provider          | 26 provider APIs plus SMTP (3.1.0)       |
| Setup                 | Host, port, username, password | API key or provider credentials | API key or SMTP settings                 |
| Idempotent retries    | No standard key; some providers accept one | Depends on provider   | Uses the provider's key where it has one |
| Switching providers   | Change SMTP settings           | Rewrite the send code | Change the adapter                       |
| Fallback provider     | Write it yourself              | Write it yourself     | Built in, opt-in                         |
| Tests without sending | Nodemailer's test transports   | Mock `fetch`          | `memoryAdapter`                          |

Whichever you pick, send from the server. An API key or SMTP password in a browser bundle lets anyone send mail as your domain. Before the first send, verify your sending domain with the provider and check that SPF, DKIM and DMARC resolve. The [email DNS checker](/tools/email-dns-checker) does that for any domain.

## Option 1: SMTP with Nodemailer

Nodemailer is the standard SMTP client for Node.js. Version 10 ships its own TypeScript types, so don't add `@types/nodemailer`:

```bash
npm install nodemailer
```

Create one transport and reuse it. Port 587 with `secure: false` connects in plain text and upgrades with STARTTLS. Use port 465 with `secure: true` for TLS from the first byte.

`send-smtp.ts`:

```ts
import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const info = await transporter.sendMail({
  from: '"Acme" <hello@acme.com>',
  to: "ada@example.com",
  subject: "Welcome to Acme",
  text: "Thanks for signing up.",
  html: "<p>Thanks for signing up.</p>",
});

console.log("Sent", info.messageId);
```

SMTP is the right choice for a self-hosted mail server, a mailbox provider, or a provider whose SMTP relay you already use. The trade-offs: each send holds a connection open for several round trips, a timeout leaves you unsure whether the server accepted the message, and SMTP has no standard idempotency key to make a retry safe (a few providers accept one as a header, such as [Resend](https://resend.com/docs/dashboard/emails/idempotency-keys)). [Nodemailer's SMTP docs](https://nodemailer.com/smtp) cover pooling, OAuth2 and DKIM signing.

## Option 2: a provider's HTTP API

Transactional email providers such as Resend, Postmark, SendGrid, Mailgun and Amazon SES accept a JSON or form request over HTTPS. Node.js 18 and later ship `fetch`, so you don't need a dependency. This example sends through Resend:

`send-http.ts`:

```ts
const apiKey = process.env.RESEND_API_KEY;

if (!apiKey) throw new Error("Set RESEND_API_KEY.");

const response = await fetch("https://api.resend.com/emails", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "Idempotency-Key": "welcome-email/user_123",
  },
  body: JSON.stringify({
    from: "Acme <hello@acme.com>",
    to: ["ada@example.com"],
    subject: "Welcome to Acme",
    text: "Thanks for signing up.",
    html: "<p>Thanks for signing up.</p>",
  }),
});

if (!response.ok) {
  throw new Error(`Resend returned ${response.status}: ${await response.text()}`);
}

const { id } = (await response.json()) as { id: string };

console.log("Sent", id);
```

The `Idempotency-Key` header means a retry with the same key within 24 hours can't send the email twice ([Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys)). Each provider names its fields differently, though: [Postmark](https://postmarkapp.com/developer/api/email-api) wants `From`, `To` and `HtmlBody`, [Mailgun](https://documentation.mailgun.com/docs/mailgun/api-reference/send/mailgun/messages) takes multipart form fields, and [SES](https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_SendEmail.html) signs requests with [AWS Signature Version 4](https://docs.aws.amazon.com/ses/latest/APIReference-V2/CommonParameters.html). Code written against one API is a rewrite for the next. The provider guides walk through each API in full: [Resend](/blog/resend-api-nodejs-typescript) and [Mailgun](/blog/mailgun-api-nodejs-typescript).

## Option 3: one client for any provider

[Email SDK](/docs) is an open-source TypeScript library with one message shape and an adapter per provider. Its SMTP adapter runs on Nodemailer, so you keep Nodemailer for SMTP and get the same API for providers' HTTP APIs. It runs on Node.js 20+ and Bun 1.1+, server-side only.

```bash
npm install @opencoredev/email-sdk
```

Create the client once. This one picks Resend in production and SMTP everywhere else, and the code that sends doesn't care which:

`email.ts`:

```ts
import { createEmailClient } from "@opencoredev/email-sdk";
import { resend } from "@opencoredev/email-sdk/resend";
import { smtp } from "@opencoredev/email-sdk/smtp";

const provider =
  process.env.NODE_ENV === "production"
    ? resend({ apiKey: process.env.RESEND_API_KEY! })
    : smtp({
        host: process.env.SMTP_HOST!,
        port: 587,
        auth: { user: process.env.SMTP_USER!, pass: process.env.SMTP_PASS! },
      });

export const email = createEmailClient({ adapters: [provider] });
```

`send-welcome.ts`:

```ts
import { email } from "./email";

export async function sendWelcomeEmail(userId: string, to: string) {
  const result = await email.send(
    {
      from: "Acme <hello@acme.com>",
      to,
      subject: "Welcome to Acme",
      text: "Thanks for signing up.",
      html: "<p>Thanks for signing up.</p>",
    },
    { idempotencyKey: `welcome-email/${userId}` },
  );

  return { provider: result.adapter, id: result.id };
}
```

Moving from Resend to Postmark, SES or any other supported provider means changing the adapter in `email.ts`. Every adapter checks the message before it sends, so a field the new provider can't carry fails with an `EmailValidationError` instead of disappearing. The [field support table](/docs/adapters/field-support) lists what each provider accepts.

### Add a fallback provider

List a second adapter and name it as the fallback:

`email-fallback.ts`:

```ts
import { createEmailClient } from "@opencoredev/email-sdk";
import { postmark } from "@opencoredev/email-sdk/postmark";
import { resend } from "@opencoredev/email-sdk/resend";

export const email = createEmailClient({
  adapters: [
    resend({ apiKey: process.env.RESEND_API_KEY! }),
    postmark({ serverToken: process.env.POSTMARK_SERVER_TOKEN! }),
  ],
  defaultAdapter: "resend",
  retry: { maxAttempts: 3 },
  fallback: { adapters: ["postmark"], onUnknownDelivery: "continue" },
});
```

How it behaves: the client tries Resend up to three times. Pass an `idempotencyKey` to `email.send`, as `send-welcome.ts` does, so every attempt carries the same key and a retry can't send twice. Without one, a request Resend accepted but answered with an error can be sent again. If Resend still fails, the fallback depends on whether Resend might have accepted the message. A definite rejection, such as a 401 for a bad key or a 422 for an invalid request, is delivery `"not_sent"`, so Postmark takes over even with the default policy. A timeout, a network error, a 408, 409 or 429, or a 5xx is delivery `"unknown"`, because Resend may already have accepted the message. For those, the default, `onUnknownDelivery: "stop"`, throws an `EmailRouteError` and never calls Postmark. Setting it to `"continue"`, as above, sends through Postmark anyway and accepts that the recipient might get two copies. [Retries and fallback](/docs/concepts/fallbacks-and-retries) explains the choice.

## Test without sending real email

Tests that send real email are slow, flaky, and spend provider quota. Email SDK's `memoryAdapter` records messages instead:

`welcome.test.ts`:

```ts
import { expect, test } from "bun:test";

import { createEmailClient } from "@opencoredev/email-sdk";
import { memoryAdapter } from "@opencoredev/email-sdk/testing";

test("records a welcome email without sending it", async () => {
  const memory = memoryAdapter();
  const email = createEmailClient({ adapters: [memory] });

  await email.send({
    from: "Acme <hello@acme.com>",
    to: "ada@example.com",
    subject: "Welcome to Acme",
    text: "Thanks for signing up.",
  });

  expect(memory.raw?.sent).toHaveLength(1);
  expect(memory.raw?.sent[0]?.message.to).toBe("ada@example.com");
});
```

In an app, build the client from `memoryAdapter()` when `NODE_ENV` is `test`, the same way `email.ts` picks Resend or SMTP, so tests run your real send functions against it.

With plain Nodemailer, `nodemailer.createTransport({ jsonTransport: true })` returns the message as JSON without connecting anywhere, and [Ethereal](https://ethereal.email) gives you a throwaway SMTP inbox to look at the rendered email. [Test email behavior](/docs/guides/test-email-behavior) covers failure cases with Email SDK, and the [Mailpit and MailHog guide](/blog/mailpit-mailhog-nodejs) runs a local SMTP inbox for integration tests.

## Checklist before production

- Verify the sending domain with your provider, and publish SPF, DKIM and DMARC records.
- Keep keys in environment variables or a secret manager, on the server only.
- Send an idempotency key with every send that might be retried, such as from a queue or a webhook handler.
- Store the provider's message ID with the record that triggered the email, so you can match bounce and delivery webhooks to it.
- Handle bounces and complaints: stop sending to addresses that hard-bounce.
- Send a plain text part alongside HTML.

## Related

- [How to send email from Bun](/blog/send-email-bun): the same three approaches on Bun, with a `bun test` example.
- [Quickstart](/docs/getting-started/quickstart): install Email SDK and send a first email.
- [Send email from a Next.js server action](/blog/nextjs-server-action-send-email): a validated contact form with retries, a fallback and tests.
- [Migrate from Nodemailer](/docs/guides/migrate/nodemailer): move existing Nodemailer code to Email SDK and keep SMTP.
- [Nodemailer alternatives](/blog/nodemailer-alternatives): emailjs, provider SDKs, unemail, Upyo, @visulima/email and Email SDK compared.
- [SMTP adapter reference](/docs/adapters/smtp): host, port, TLS and authentication options.
- [MailHog and Mailpit](/blog/mailpit-mailhog-nodejs): a local SMTP inbox and REST API checks for email tests.
- [Embed images in email](/blog/embed-images-email-nodejs): CID inline attachments with Nodemailer and provider APIs.
- [Resend SMTP settings](/blog/resend-smtp-nodejs): Nodemailer pointed at Resend's SMTP server.
- [Resend API guide](/blog/resend-api-nodejs-typescript) and [Mailgun API guide](/blog/mailgun-api-nodejs-typescript): raw HTTP API walkthroughs.
- [Compare email providers](/compare): field support and code for each provider pair.
