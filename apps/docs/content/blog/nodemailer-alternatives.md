---
title: "Nodemailer Alternatives for TypeScript in 2026"
description: "Nodemailer alternatives compared: emailjs, provider SDKs, unemail, Upyo, @visulima/email and Email SDK by SMTP, provider APIs, fallback, testing and runtime."
seo:
  title: "Nodemailer Alternatives for TypeScript and Node.js (2026)"
type: blog
date: 2026-12-08
lastModified: 2026-12-08
search:
  tags: ["Nodemailer", "TypeScript", "Node.js"]
---

Keep Nodemailer if you only send over SMTP: it has no runtime dependencies, ships its own types since v10 and works with any compatible SMTP server. Pick an alternative when you need something Nodemailer leaves to you, such as provider HTTP APIs, fallback between providers, edge runtimes or a built-in test adapter.

- **Smaller SMTP client:** emailjs.
- **One provider's HTTP API:** that provider's own SDK, such as `resend` or `postmark`.
- **Many providers behind one API, with fallback:** unemail, Upyo, @visulima/email or Email SDK.

Every version, license and feature below comes from the package's npm entry, README or docs site, checked December 8, 2026. Disclosure: this site publishes Email SDK. Resend and Lettermint, which appear below, are among [Email SDK's sponsors](/#landing-sponsors-heading).

## Nodemailer alternatives compared

Best picks: emailjs for a small SMTP client, unemail for edge runtimes, Email SDK for fallback with typed field checks, and Nodemailer itself for plain SMTP.

| Best for                                              | Version      | SMTP                    | Provider HTTP APIs                     | Fallback between providers   | Test without sending     | Runs on                                      |
| ----------------------------------------------------- | ------------ | ----------------------- | -------------------------------------- | ---------------------------- | ------------------------ | -------------------------------------------- |
| Nodemailer for plain SMTP and sendmail                | 10.6.4       | Yes                     | Amazon SES transport                   | Write it yourself            | Stream and JSON transports | Node.js 20+ or Deno 2                        |
| emailjs for a small typed SMTP client                 | 6.0.0        | Yes                     | No                                     | No                           | No built-in transport    | Node.js 18+ (its `engines` field)            |
| A provider SDK for one provider's own API             | varies       | No                      | One provider                           | No                           | Mock it yourself         | Node.js (see each SDK)                       |
| unemail for edge runtimes and zero dependencies       | 0.7.0        | Node.js and Bun only    | Resend, SES, Mailjet and others, plus Cloudflare Email | Yes, `fallback` driver | Mock driver | Node.js 20.11.1+, Bun, Deno, Workers, browser |
| Upyo for Deno, edge functions and OpenTelemetry       | 0.6.1 (core) | Node.js, Bun and Deno   | 8, plus JMAP                           | Yes, pool transport          | Mock transport           | Node.js, Bun, Deno; edge functions with HTTP transports |
| @visulima/email for templates and many providers      | 4.2.1        | Node.js only            | Resend, SendGrid, SparkPost and others, plus generic HTTP | Yes, failover provider | Mock provider | Node.js `^22.14.0 \|\| >=24.10.0` (its `engines` field); most providers also on Deno, Bun and Workers |
| Email SDK for fallback with typed field checks        | 3.1.0        | Yes, through Nodemailer | 26                                     | Yes, opt-in                  | `memoryAdapter()`        | Node.js 20+ and Bun 1.1+; Workers with Node.js compatibility through the Cloudflare adapter |

Every package here is MIT-licensed except Nodemailer, which is MIT-0, and AWS's `@aws-sdk/client-sesv2`, which is Apache-2.0. If you'll send through a provider's API, the [provider feature checker](/tools/email-provider-features) shows which message fields each one accepts.

## The alternatives

Each block has the same fields, so you can compare them line by line.

### Nodemailer

- **What it is:** the long-standing Node.js email library. [Its site](https://nodemailer.com/) says it has zero runtime dependencies and is MIT-0 licensed. Version 10 requires Node.js 20, also [runs on Deno 2](https://nodemailer.com/guides/using-deno), and ships type definitions, so remove `@types/nodemailer` when you upgrade.
- **Pick it when:** you send through an SMTP server, sendmail or Amazon SES and don't need a second provider.
- **Drawback:** most providers' HTTP APIs need a third-party transport or your own `fetch` code, and fallback to a second provider is yours to write.
- **Install:** `npm install nodemailer`

### emailjs

- **What it is:** an SMTP client ([eleith/emailjs](https://github.com/eleith/emailjs)) that sends text and HTML email with attachments to any SMTP server. It has built-in TypeScript declarations, a promise-based `sendAsync()`, SSL and STARTTLS, and `XOAUTH2` among its auth methods. Version 6.0.0 (November 30, 2026) lists no runtime dependencies.
- **Pick it when:** you want SMTP with a smaller API surface than Nodemailer.
- **Drawback:** SMTP only. It has no provider HTTP APIs and no fallback.
- **Install:** `npm install emailjs`

### A provider's own SDK

- **What it is:** the client a provider publishes for its HTTP API, covering the endpoints that package exposes: [`resend`](https://github.com/resend/resend-node) 6.42.0, [`postmark`](https://github.com/ActiveCampaign/postmark.js) 5.1.1, [`@sendgrid/mail`](https://github.com/sendgrid/sendgrid-nodejs) 8.1.6, [`mailgun.js`](https://github.com/mailgun/mailgun.js) 14.1.1 or AWS's [`@aws-sdk/client-sesv2`](https://github.com/aws/aws-sdk-js-v3/tree/main/clients/client-sesv2).
- **Pick it when:** you've committed to one provider and want the provider's own client for the endpoints it exposes. Some, such as `@sendgrid/mail`, cover only [the mail send endpoint](https://github.com/sendgrid/sendgrid-nodejs/tree/main/packages/mail).
- **Drawback:** the send code is that provider's shape. Switching providers, or adding a backup, means changing the integration code and its tests.
- **Install:** `npm install resend` (or the provider's package)

### unemail

- **What it is:** a driver-based TypeScript email library ([productdevbook/unemail](https://github.com/productdevbook/unemail)) with zero runtime dependencies. Its 0.7.0 package ships drivers for Resend, Postmark, Amazon SES, SendGrid, Mailgun, Brevo, MailerSend, Mailjet, Mailtrap, ZeptoMail, MailChannels, Loops, AhaSend, SMTP2GO, Scaleway, Mailbreeze, Azure Communication Services, Cloudflare Email, SMTP and any HTTP endpoint. A `fallback` driver tries providers in turn, `withRetry` honors `Retry-After`, and a mock driver records messages instead of sending.
- **Pick it when:** you need one email API that also runs on Deno, Cloudflare Workers or in the browser.
- **Drawback:** ESM-only with no CommonJS build, and SMTP works only on Node.js and Bun. Version 0.7.0 is from September 2, 2026.
- **Install:** `npm install unemail`

### Upyo

- **What it is:** an email library for Node.js, Deno, Bun and edge functions ([upyo.org](https://upyo.org/)). It has transports for SMTP ([Node.js, Bun and Deno](https://upyo.org/transports/smtp)), JMAP, Lettermint, Maileroo, Mailtrap, Mailgun, Plunk, Resend, SendGrid and Amazon SES, plus a pool transport that load-balances and fails over, a retry transport, a mock transport for tests, and OpenTelemetry and LogTape integrations.
- **Pick it when:** you run on Deno, or on edge functions with an HTTP transport, or want tracing built in.
- **Drawback:** fewer provider transports than unemail or Email SDK, and `@upyo/core` is still 0.x (0.6.1, November 16, 2026).
- **Install:** `npm install @upyo/core` plus a transport package, such as `@upyo/smtp`

### @visulima/email

- **What it is:** a multi-provider email library from the Visulima project ([docs](https://visulima.com/docs/packages/email/providers/introduction)). Version 4.2.1 ships providers for Resend, Brevo, Mailgun, Mailjet, MailerSend, Mandrill, MailPace, Postmark, SendGrid, SparkPost, Netcore, ZeptoMail, Azure, Scaleway and more, with Amazon SES, SMTP and a Nodemailer provider on Node.js only. It adds failover and round-robin providers, retry middleware, a mock provider, and templates with Handlebars, MJML, React Email and Vue Email.
- **Pick it when:** you want templates and many providers in one package.
- **Drawback:** its npm package's `engines` field is `^22.14.0 || >=24.10.0`, a newer Node.js than the others here need.
- **Install:** `npm install @visulima/email`

### Email SDK

- **What it is:** a server-side TypeScript library ([`@opencoredev/email-sdk`](/docs)) with 26 provider API adapters plus SMTP in 3.1.0. The SMTP adapter runs on Nodemailer, its only runtime dependency. Every adapter checks the message against what the provider accepts before sending, and a field it can't carry fails with an `EmailValidationError`. Fallback is opt-in, and by default it won't send through the backup when the first provider might already have accepted the message.
- **Pick it when:** you're moving off Nodemailer, want to keep SMTP, and want provider HTTP APIs and fallback behind one `send()`.
- **Drawback:** it runs on servers (Node.js 20+ and Bun 1.1+), plus Cloudflare Workers with [Node.js compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/) through its Cloudflare adapter, not in the browser. It has no template engine, and the SMTP adapter has no tags, metadata or scheduled sends.
- **Install:** `npm install @opencoredev/email-sdk`

## Where Nodemailer is better

- **No dependencies, no attribution.** Nodemailer has zero runtime dependencies and an MIT-0 license. Email SDK depends on Nodemailer for SMTP, so it can't be lighter than Nodemailer there.
- **SMTP depth.** [DKIM signing](https://nodemailer.com/dkim), [pooled connections](https://nodemailer.com/smtp/pooled), [OAuth2](https://nodemailer.com/smtp/oauth2) and a [sendmail transport](https://nodemailer.com/transports/sendmail) are all built in.
- **Any SMTP server.** Your company relay, Google Workspace and a local Mailpit inbox all speak SMTP. Nodemailer works with any compatible server, using whatever credentials that server requires.

## How do I replace Nodemailer without rewriting every send?

Keep Nodemailer under a provider-neutral client, then add a provider API as the fallback.

1. Install Email SDK: `npm install @opencoredev/email-sdk`. Nodemailer comes with it.
2. Copy the SMTP settings the `smtp()` adapter supports: host, port, `secure` or `tls` where needed, and user and password auth. It doesn't take Nodemailer's OAuth2 configuration.
3. Add a provider adapter, such as `resend()`, list it under `fallback.adapters`, and check that both providers authorize the exact `From` address you send from.
4. Replace each `transporter.sendMail()` call with `email.send()`. The message keeps `from`, `to`, `subject`, `text` and `html`.
5. Run your tests against `memoryAdapter()` so no email goes out.

`email.ts`:

```ts
import { createEmailClient } from "@opencoredev/email-sdk";
import { resend } from "@opencoredev/email-sdk/resend";
import { smtp } from "@opencoredev/email-sdk/smtp";

export const email = createEmailClient({
  adapters: [
    smtp({
      host: process.env.SMTP_HOST!,
      port: Number(process.env.SMTP_PORT ?? 587),
      auth: { user: process.env.SMTP_USER!, pass: process.env.SMTP_PASS! },
    }),
    resend({ apiKey: process.env.RESEND_API_KEY! }),
  ],
  defaultAdapter: "smtp",
  fallback: { adapters: ["resend"] },
});
```

What the fallback does depends on how SMTP failed. When the whole SMTP attempt fails as not sent, such as a `550` reply to `MAIL FROM` or a failed login, Resend takes over. When the server accepts some recipients and rejects others, the result lists the accepted and rejected addresses and Resend isn't called. When the connection drops or times out, the server may already have accepted the message, so delivery is unknown and the default `onUnknownDelivery: "stop"` throws instead of risking a second copy. The guide to [when Email SDK falls back](/docs/concepts/fallbacks-and-retries) covers that choice.

We ran this setup on December 8, 2026 against `@opencoredev/email-sdk` 3.1.0 with `bun test`: a local fake SMTP server that rejects every sender with `550`, and a stubbed `fetch` for Resend. The rejected send came back from Resend. A second test pointed SMTP at a closed port: the send threw an `EmailRouteError` and Resend was never called. `email.ts` also passes `tsc --strict`. No real email was sent.

The [Nodemailer migration guide](/docs/guides/migrate/nodemailer) maps the rest of `sendMail`, including headers and idempotency keys.

## FAQ

### Is there a Nodemailer alternative with TypeScript types and provider APIs?

Yes. unemail, Upyo, @visulima/email and Email SDK are all written in TypeScript and send through providers' HTTP APIs as well as SMTP. Email SDK keeps Nodemailer for SMTP and adds 26 provider API adapters, so host, port, TLS and password settings carry over.

### Does Nodemailer support TypeScript?

Yes. Nodemailer 10 ships its own type definitions. `@types/nodemailer` is only for version 9 and earlier and conflicts with version 10, so remove it when you upgrade.

### Is Nodemailer still maintained?

Yes. Version 10.6.4 was published to npm on December 6, 2026, and Nodemailer 10 requires Node.js 20 or later.

### What's the difference between Nodemailer and Resend?

Nodemailer is a library that sends email through a server you point it at. Resend is an email provider with an HTTP API and an SMTP server, so you can [point Nodemailer at Resend's SMTP server](/blog/resend-smtp-nodejs) with its host, ports and an API key as the password.

### Which Nodemailer alternative runs on Cloudflare Workers?

unemail, Upyo and most of @visulima/email's providers list Workers or edge support over providers' HTTP APIs; for SMTP, unemail needs Node.js or Bun, Upyo needs Node.js, Bun or Deno, and @visulima/email needs Node.js. Email SDK runs in a Worker with Node.js compatibility, using its [Cloudflare adapter](/docs/adapters/cloudflare) and a `send_email` binding; its other adapters are documented for Node.js and Bun.

## Related

- [Three ways to send email from Node.js](/blog/send-email-nodejs-typescript): SMTP with Nodemailer, a provider's HTTP API, or one client for any provider.
- [Migrate from Nodemailer](/docs/guides/migrate/nodemailer): move existing Nodemailer code to Email SDK and keep SMTP.
- [Test SMTP locally with Mailpit](/blog/mailpit-mailhog-nodejs): a local inbox for integration tests.
- [Providers to use instead of Resend](/blog/resend-alternatives): choosing the provider behind the library.
