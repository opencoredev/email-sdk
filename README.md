<p align="center">
  <img alt="Email SDK — Send email without provider lock-in" src="./Background-with-text.png" width="820" />
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@opencoredev/email-sdk"><img alt="npm version" src="https://shieldcn.dev/npm/@opencoredev/email-sdk.svg?variant=secondary&mode=dark" /></a>
  <a href="https://github.com/opencoredev/email-sdk/stargazers"><img alt="GitHub stars" src="https://shieldcn.dev/github/opencoredev/email-sdk/stars.svg?variant=branded&mode=dark" /></a>
  <a href="https://x.com/leodev"><img alt="Follow @leodev on X" src="https://shieldcn.dev/x/follow/leodev.svg?variant=branded&mode=dark" /></a>
</p>

Email for TypeScript apps. One client for transactional email with your existing provider account. Pick the providers you actually send through, add retries and fallback routes, catch unsupported fields before they are silently dropped, and keep every send observable.

- Adapters for 27 provider APIs plus SMTP, 28 adapters total, behind one normalized message
- Retries within an adapter, plus fallback routes across adapters
- Fail-fast field-support checks before a provider drops data
- Batch personalization with per-recipient variables, plus provider-side scheduled sends
- Observability hooks for logs, metrics, and traces
- Test adapters that never call real providers
- CLI for adapter discovery, doctor checks, and dry-run sends

## Install

```bash
npm install @opencoredev/email-sdk
```

The SDK is server-side only and needs Node 20+ or Bun. Keep provider API keys out of client code.

## Usage

```ts
import { createEmailClient } from "@opencoredev/email-sdk";
import { resend } from "@opencoredev/email-sdk/resend";

const email = createEmailClient({
  adapters: [resend({ apiKey: process.env.RESEND_API_KEY! })],
});

await email.send({
  from: "Acme <hello@acme.com>",
  to: "user@example.com",
  subject: "Welcome",
  html: "<p>It works.</p>",
});
```

## Adapters

Resend, Postmark, SendGrid, AWS SES, Mailgun, Brevo, MailerSend, SparkPost, Mailchimp, Iterable, Loops, Plunk, Mailtrap, Cloudflare, Unosend, Scaleway, ZeptoMail, MailPace, Sequenzy, JetEmail, Lettermint, Lettr, Primitive, SendHeron, Helo, Nightmail, SMTP, and a testing adapter, each imported from its own entry point. New here? Start with `resend` for the fastest first send.

## CLI

```bash
npx --package @opencoredev/email-sdk email-sdk doctor --adapter resend
```

Discover adapters, validate setup (`doctor --live` authenticates without sending), and run dry-run smoke sends from any environment.

## Documentation

Full docs live at **[email-sdk.dev/docs](https://email-sdk.dev/docs)**. Good places to start:

- [Production send pipeline](https://email-sdk.dev/docs/guides/production-send-pipeline)
- [Fallbacks and retries](https://email-sdk.dev/docs/concepts/fallbacks-and-retries)
- [Field support](https://email-sdk.dev/docs/adapters/field-support)

## Guides

Longer walkthroughs on the [Email SDK blog](https://email-sdk.dev/blog):

- [How to send email from Node.js and TypeScript](https://email-sdk.dev/blog/send-email-nodejs-typescript)
- [Resend API guide for Node.js and TypeScript](https://email-sdk.dev/blog/resend-api-nodejs-typescript)
- [Resend pricing](https://email-sdk.dev/blog/resend-pricing)
- [Amazon SES pricing](https://email-sdk.dev/blog/amazon-ses-pricing)
- [Mailgun pricing](https://email-sdk.dev/blog/mailgun-pricing)
- [MailerSend pricing](https://email-sdk.dev/blog/mailersend-pricing)
- [Resend SMTP settings for Node.js](https://email-sdk.dev/blog/resend-smtp-nodejs)
- [Mailgun API guide for Node.js and TypeScript](https://email-sdk.dev/blog/mailgun-api-nodejs-typescript)
- [Brevo API guide for Node.js and TypeScript](https://email-sdk.dev/blog/brevo-api-nodejs-typescript)
- [SendGrid API guide for Node.js and TypeScript](https://email-sdk.dev/blog/sendgrid-api-nodejs-typescript)
- [SendGrid alternatives for developers](https://email-sdk.dev/blog/sendgrid-alternatives)
- [SendGrid pricing](https://email-sdk.dev/blog/sendgrid-pricing)
- [Email API pricing compared](https://email-sdk.dev/blog/email-api-pricing)
- [Mailgun alternatives for developers](https://email-sdk.dev/blog/mailgun-alternatives)
- [Resend alternatives for developers](https://email-sdk.dev/blog/resend-alternatives)
- [Postmark alternatives for developers](https://email-sdk.dev/blog/postmark-alternatives)
- [MailHog and Mailpit: test email locally in Node.js](https://email-sdk.dev/blog/mailpit-mailhog-nodejs)
- [Embed images in email from Node.js](https://email-sdk.dev/blog/embed-images-email-nodejs)
- [Send email from a Next.js server action](https://email-sdk.dev/blog/nextjs-server-action-send-email)
- [How to send email from Bun](https://email-sdk.dev/blog/send-email-bun)
- [European SendGrid and Mailgun alternatives](https://email-sdk.dev/blog/european-sendgrid-mailgun-alternatives)
- [Nodemailer alternatives for TypeScript](https://email-sdk.dev/blog/nodemailer-alternatives)

## Telemetry

Email SDK collects anonymous usage analytics so we can see which adapters and CLI commands get used and how often sends succeed. The first run in a terminal prints a notice with opt-out instructions.

What gets collected:

- Built-in adapter names (custom adapters are reported as `custom`) and CLI command names
- Logical send outcomes, adapter attempts, submitted and explicitly accepted message and recipient counts, uncertain outcomes, error codes, and send duration
- Total recipient counts (`to` + `cc` + `bcc`) and whether a message includes attachments (a boolean only, never the files themselves)
- Whether scheduling was requested
- SDK version, OS, Node.js version, whether the run happens in CI (and which CI provider), and whether usage comes from the library or the bundled CLI
- Why a send failed (`auth`, `rate_limited`, `rejected`, `provider_error`, `network`, `caller`, or `unexpected`) and the provider's HTTP status code
- Redacted error reports, only for `unexpected` failures inside the SDK: the error type, the Email SDK error code, and stack traces with file paths reduced to package-relative names. Error messages are scrubbed of email addresses, URLs, hostnames, IP addresses, quoted text, long tokens, and home directories before upload.

Provider acceptance is not proof of delivery, and telemetry is best-effort, so these counts describe observed SDK usage, not every email sent. See [telemetry](https://email-sdk.dev/docs/reference/telemetry) for counting rules.

Everything is tied to a random anonymous ID stored in `~/.config/email-sdk/telemetry.json`. Email content, subjects, addresses, headers, attachments, API keys, and any other message data are never collected.

Opt out at any time with an environment variable:

```bash
export EMAIL_SDK_TELEMETRY=0   # or DO_NOT_TRACK=1
```

or per client in code:

```ts
const client = createEmailClient({ adapters: [resend({ apiKey })], telemetry: false });
```

Telemetry is also disabled automatically when `NODE_ENV=test`.

## Sponsors

Email SDK is supported by companies that help keep provider integrations practical and maintained. Want your logo here? **[Become a sponsor →](https://github.com/sponsors/opencoredev)**

<!-- Pulled automatically from GitHub Sponsors via shieldcn.dev — logos, names, and avatars are fetched live, and new sponsors appear on their own. Tiers follow GitHub Sponsors amounts: `special=` pins the top tier ($100+/mo) into the larger "Special Sponsors" row; everyone else renders in the "Sponsors" row below. -->
<p align="center">
  <a href="https://github.com/sponsors/opencoredev">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/sponsors/opencoredev.svg?special=resend,instatushq,primitivedotdev,lettermint&title=false&mode=dark&preset=surface" />
      <source media="(prefers-color-scheme: light)" srcset="https://shieldcn.dev/sponsors/opencoredev.svg?special=resend,instatushq,primitivedotdev,lettermint&title=false&mode=light&preset=surface" />
      <img alt="Email SDK sponsors" src="https://shieldcn.dev/sponsors/opencoredev.svg?special=resend,instatushq,primitivedotdev,lettermint&title=false&mode=dark&preset=surface" width="820" />
    </picture>
  </a>
</p>

## Star History

<p align="center">
  <a href="https://github.com/opencoredev/email-sdk/stargazers"><img alt="Star history" src="https://shieldcn.dev/chart/github/stars/opencoredev/email-sdk.svg?mode=dark" /></a>
</p>

<p align="center"><sub><a href="./LICENSE">MIT License</a> · Built by <a href="https://x.com/leodev">@leodev</a></sub></p>
