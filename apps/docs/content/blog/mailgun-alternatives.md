---
title: "Mailgun Alternatives in 2026: 5 APIs and How to Switch"
description: "Mailgun alternatives checked December 2026: Resend, Postmark, SendGrid, Amazon SES and Lettermint by price, log retention and fields, plus a TypeScript cutover."
seo:
  title: "Mailgun Alternatives (2026): 5 Email APIs & Safe Switch"
  description: "Compare 5 Mailgun alternatives (Dec 2026): Resend, Postmark, SendGrid, Amazon SES and Lettermint by pricing, log retention and fields, with tested TypeScript fallback code."
type: blog
date: 2026-10-29
lastModified: 2026-12-11
search:
  tags: ["Mailgun", "Migration", "TypeScript"]
---

Keep Mailgun if you depend on its EU region, inbound routing, native `recipient-variables` batching, and full message-field support on one platform. Switch to **Resend** for a 3,000/month free tier and 30-day retention, **Postmark** for 45-day message history, **SendGrid** for a 1:1 normalized field swap, **Amazon SES** for the lowest cost at volume, or **Lettermint** for EU-only data storage.

- **Free & low volume:** Resend Free gives 3,000 emails/month (100/day cap) with 30-day data retention, compared with Mailgun Free's 1-day log retention.
- **50,000+ emails/month:** Amazon SES starts at $0.10 to $0.16 per 1,000 emails; among managed APIs, Resend Pro ($20/mo for 50K) and SendGrid Essentials ($19.95/mo for 50K) cost less than Mailgun Foundation ($35/mo for 50K).
- **Safe cutover:** Put both providers behind `@opencoredev/email-sdk` 3.1.0 so cutover and rollback are a single environment variable change.

Every price below comes from the provider's own pricing page, checked December 11, 2026. Disclosure: this site publishes Email SDK, and Resend and Lettermint are [Email SDK sponsors](/#landing-sponsors-heading). See the [full Mailgun plan and overage breakdown](/blog/mailgun-pricing), compare [all 26 provider APIs by monthly volume](/docs/adapters/pricing), or read our [side-by-side Resend and Mailgun breakdown](/compare/resend-vs-mailgun).

## Best Mailgun alternatives at a glance

*Top picks by need: Resend for a 3,000/month free tier and native idempotency, Postmark for 45-day message history, SendGrid for matching every Mailgun message field, Amazon SES for lowest cost at scale, and Lettermint for EU-only storage.*

| Best for | Free tier | Entry paid plan | Retention on entry plan |
| --- | --- | --- | --- |
| [Mailgun](https://www.mailgun.com/pricing/) (baseline) | 100 emails/day forever | Basic $15/mo (10K); Foundation $35/mo (50K) | 1 day logs (Basic), 5 days (Foundation), 30 days (Scale) |
| [Resend](https://resend.com/pricing) for a 3K/mo free tier and native idempotency | 3,000/mo forever (100/day cap) | Pro $20/mo (50K), then $0.90/1K | 30 days data retention |
| [Postmark](https://postmarkapp.com/pricing) for 45-day message history | 100/mo forever (no overage) | Basic $15/mo (10K), then $1.80/1K | 45 days (up to 365 days on Pro) |
| [SendGrid](https://www.twilio.com/en-us/products/email-api/pricing) for matching every Mailgun field | 60-day trial (100/day), no permanent free plan | Essentials $19.95/mo (50K) | 3 days of email activity |
| [Amazon SES](https://aws.amazon.com/ses/pricing/) for lowest cost at volume | None for new accounts (up to $200 AWS credits) | $0.16/1K Essentials or $0.10/1K à la carte* | 30-day VDM events (Essentials); SNS / CloudWatch / Firehose (à la carte) |
| [Lettermint](https://lettermint.co/pricing) for EU-only email storage | 300/mo forever | Starter €10/mo (10K), then €1.50/1K | 28 days (0 to 365 days on Pro) |

*Amazon SES also bills $0.12 per GB for outgoing attachment data on both Essentials and à la carte; messages without attachments pay only the base send rate.

## Where Mailgun is better

Switching away from Mailgun is not always an upgrade. Mailgun remains the stronger choice when you need:

- **Every normalized message field plus native batch personalization.** Mailgun supports CC, BCC, reply-to, repeated headers, attachments, multiple tags (`o:tag`), metadata (`v:`), scheduled delivery (`o:deliverytime`), and native `recipient-variables` personalization in one request.
- **EU regional endpoints with inbound parsing on one account.** Mailgun EU domains (`api.eu.mailgun.net`) pair regional sending with inbound routing and MIME parsing without adding a second vendor.
- **Built-in send-time optimization and email validation on Scale.** Teams already using Mailgun Optimize, email validations, or dedicated IP pools would need extra tooling to replace them on a minimal API.
- **A permanent 100/day free tier without AWS setup.** Unlike SendGrid (60-day trial only) or Amazon SES (no permanent free tier for new accounts), Mailgun Free does not expire.

## What to look for before leaving Mailgun

Start from your current Mailgun requests, not from pricing pages. Mailgun's `h:`, `v:`, and `o:` form fields cover more than most providers do, and each one you use narrows the list.

- **Fields your code sends.** `v:` variables (metadata), `o:deliverytime` (scheduled send), repeated custom headers, and `o:tag` do not all exist elsewhere. The field table below shows which providers accept them.
- **Batch sends.** Mailgun's `recipient-variables` sends one personalized email per address in one HTTP call. Email SDK's `sendPersonalized()` keeps native batching on Mailgun and SendGrid, and expands to one request per recipient on the others.
- **Log retention.** Free and Basic keep 1 day of logs, and Foundation keeps 5 days. Compare against what support needs when a customer asks on Monday about a Friday email.
- **Region and cutover speed.** Mailgun EU domains run on `api.eu.mailgun.net`. If you need EU residency, confirm where the replacement stores message data, and keep a second adapter configured so you can switch primary traffic with an environment variable during a regional outage or delivery issue.
- **Duplicate protection.** Native idempotency keys let a provider deduplicate a retried request that timed out. Mailgun does not support them, while Resend and Lettermint do.
- **Suppressions and templates.** Export your [bounces, unsubscribes, and complaints](https://help.mailgun.com/hc-en-us/articles/360012287493-Suppressions-Bounces-Complaints-Unsubscribes-Allowlists) before cutover and import them into the new provider. Stored Mailgun templates do not transfer, so render HTML in application code.

## The 5 Mailgun alternatives compared

### Resend

- **Best for:** Developer teams wanting a permanent 3,000/month free tier, 30-day data retention, and native `Idempotency-Key` support (Email SDK sponsor).
- **Pricing (checked December 11, 2026):** Free ($0/mo, 3,000 emails/month, 100/day cap); Pro $20/mo for 50,000 emails or $35/mo for 100,000 emails, overage $0.90/1,000; Scale from $90/mo for 100,000 emails ([resend.com/pricing](https://resend.com/pricing)).
- **Log retention:** 30 days of data retention across Free, Pro, and Scale.
- **Field gaps vs Mailgun:** No per-message `metadata` (`v:` variables must move to tags or your own database), no repeated header names, and `sendPersonalized()` expands to one request per recipient. Supports `sendAt` and native idempotency keys.
- **Honest drawback:** Dropping `metadata` requires a small schema change if your webhooks rely on Mailgun `v:` variables, and Free caps sends at 100/day.

### Postmark

- **Best for:** Transactional-only apps that want 45-day message history out of the box and separated transactional vs broadcast streams.
- **Pricing (checked December 11, 2026):** Free Developer plan ($0/mo, 100 emails/month, never expires, no overage); Basic $15/mo for 10,000 emails, overage $1.80/1,000; Pro $16.50/mo for 10,000 emails; Platform $18/mo for 10,000 emails ([postmarkapp.com/pricing](https://postmarkapp.com/pricing)).
- **Log retention:** 45 days on Basic; customizable up to 365 days (45-day default) on Pro and Platform.
- **Field gaps vs Mailgun:** No native scheduled sending (`sendAt`), at most one tag per message (extra tags fail validation in Email SDK), no native idempotency key (`idempotency: "none"`), and `sendPersonalized()` expands per recipient. Supports `metadata` and repeated headers.
- **Honest drawback:** No tier between 100 and 10,000 emails/month, and no scheduled sending.

### SendGrid

- **Best for:** Teams that need a near 1:1 field migration from Mailgun (including `metadata`, `sendAt`, and native batch personalization) inside Twilio.
- **Pricing (checked December 11, 2026):** 60-day trial (100 emails/day; Twilio [retired the permanent free plan in May 2025](https://www.twilio.com/en-us/changelog/sendgrid-free-plan)); Essentials from $19.95/mo (50,000 emails) or $34.95/mo (100,000 emails) ([twilio.com/en-us/products/email-api/pricing](https://www.twilio.com/en-us/products/email-api/pricing)). See our [SendGrid pricing breakdown](/blog/sendgrid-pricing) for Pro and overages.
- **Log retention:** 3 days of email activity on Essentials.
- **Field gaps vs Mailgun:** Supports all 8 normalized fields and native `sendPersonalized()`, but Email SDK rejects repeated header names on SendGrid, SendGrid caps `send_at` at 72 hours (vs Mailgun's 3 days standard or 7 days with extended storage), and `idempotency` is `"none"` (SendGrid does not deduplicate retries via a native `Idempotency-Key` header in 3.1.0).
- **Honest drawback:** No permanent free tier and only 3 days of activity history on Essentials unless you pay for Extended Email Activity History.

### Amazon SES

- **Best for:** High-volume apps optimizing for unit cost that already run on AWS and are willing to manage bounce handling and logging.
- **Pricing (checked December 11, 2026):** No permanent SES free tier for new accounts (AWS [moved new accounts to pricing plans on July 21, 2026](https://aws.amazon.com/blogs/messaging-and-targeting/introducing-amazon-simple-email-service-ses-pricing-plans/); new AWS accounts receive up to $200 in Free Tier credits); Essentials plan $0.16 per 1,000 emails or à la carte $0.10 per 1,000 emails, plus $0.12/GB for outgoing attachment data ([aws.amazon.com/ses/pricing](https://aws.amazon.com/ses/pricing/)). See [Amazon SES pricing tiers and add-ons](/blog/amazon-ses-pricing).
- **Log retention:** 30 days of per-message events in the Virtual Deliverability Manager (VDM) dashboard on Essentials ([VDM dashboard](https://docs.aws.amazon.com/ses/latest/dg/vdm-dashboard.html)); on à la carte, route configuration-set events through SNS, CloudWatch, or Amazon Data Firehose (for S3 storage) ([event destinations](https://docs.aws.amazon.com/ses/latest/dg/event-publishing-add-event-destination.html)).
- **Field gaps vs Mailgun:** No `metadata` (`v:`) and no native scheduled send (`sendAt`), `idempotency` is `"none"`, and `sendPersonalized()` expands per recipient. Supports repeated headers and tags.
- **Honest drawback:** Lowest per-email price comes with the highest operational overhead: production sandbox exit, bounce/complaint pipelines, and custom event storage are your job.

### Lettermint

- **Best for:** Teams that picked Mailgun's EU region for data residency and want EU-only processing with native idempotency keys (Email SDK sponsor).
- **Pricing (checked December 11, 2026):** Free (€0/mo, 300 emails/month, 1 domain); Starter €10/mo for 10,000 emails (extra €1.50/1,000); Growth €13/mo (extra €1.15/1,000); Pro €15/mo (extra €1.10/1,000) ([lettermint.co/pricing](https://lettermint.co/pricing)).
- **Log retention:** 28 days on Free, Starter, and Growth; customizable 0 to 365 days on Pro (including zero-retention mode).
- **Field gaps vs Mailgun:** No `sendAt` scheduled sending, no repeated header names, at most one tag per message, and `sendPersonalized()` expands per recipient. Supports `metadata` (scalar values coerced to strings) and native `Idempotency-Key`.
- **Honest drawback:** Smaller ecosystem than Mailgun or AWS, and billing is in euros. For more European providers, read [European alternatives to SendGrid and Mailgun](/blog/european-sendgrid-mailgun-alternatives).

### Which Mailgun fields survive the move

Mailgun supports all eight message fields that Email SDK models. This table comes from the `@opencoredev/email-sdk` 3.1.0 adapter declarations. A "No" on a message field means the SDK rejects that message before sending instead of silently dropping the field; the final **Native idempotency** row reflects provider deduplication support rather than a pre-send rejection in 3.1.0.

| Field | Mailgun | Resend | Postmark | SendGrid | Amazon SES | Lettermint |
| --- | --- | --- | --- | --- | --- | --- |
| CC, BCC, reply-to | Yes | Yes | Yes | Yes | Yes | Yes |
| Custom headers | Yes | Yes | Yes | Yes | Yes | Yes |
| Attachments | Yes | Yes | Yes | Yes | Yes | Yes |
| Tags | Yes | Yes | 1/msg | Yes | Yes | 1/msg |
| Metadata (`v:`) | Yes | No | Yes | Yes | No | Yes |
| Scheduled (`sendAt`) | Yes | Yes | No | Yes (72h) | No | No |
| Native idempotency | No | Yes | No | No | No | Yes |

Repeated header names are accepted on Mailgun, Postmark, and Amazon SES, and rejected on Resend, SendGrid, and Lettermint. The full breakdown lives on the [adapter field comparison page](/docs/adapters/field-support) and the [interactive provider feature checker](/tools/email-provider-features). Adapter options live on the [Resend](/docs/adapters/resend), [Postmark](/docs/adapters/postmark), [SendGrid](/docs/adapters/sendgrid), [Amazon SES](/docs/adapters/ses), and [Lettermint](/docs/adapters/lettermint) docs. For head-to-head pages, see [comparing Resend with Mailgun](/compare/resend-vs-mailgun), [comparing Postmark with Mailgun](/compare/postmark-vs-mailgun), [comparing SendGrid with Mailgun](/compare/sendgrid-vs-mailgun), or [comparing Mailgun with AWS SES](/compare/mailgun-vs-ses).

## How do I switch from Mailgun without losing email?

Keep Mailgun configured as your fallback adapter in `@opencoredev/email-sdk`, validate every message shape against both providers first, and flip traffic with one environment variable once the new provider is verified.

1. **Prepare DNS and suppressions first.** Verify your sending domain in the new provider and publish its DKIM, SPF, and DMARC records while keeping Mailgun's DNS records active. Export your bounces, unsubscribes, and complaints from Mailgun and load them into the new provider or your own suppression table before sending real mail.
2. **Install Email SDK and register both adapters.** Run `npm install @opencoredev/email-sdk` and configure both adapters in `src/email.ts` (shown below) with `defaultAdapter` read from `EMAIL_PRIMARY` (defaulting to `mailgun`) and `fallback.adapters` listing both while keeping the client default at `onUnknownDelivery: "stop"`. For EU Mailgun domains, set `MAILGUN_BASE_URL=https://api.eu.mailgun.net`.
3. **Run `email.validate()` against your real messages.** Before any request leaves your server, Email SDK checks the message against every adapter in its route, including the fallback. While Resend is in the fallback list, any message with `metadata` throws `EmailValidationError`; move those fields to `tags` or pass `fallback: { adapters: [] }` on that send until cutover completes.
4. **Choose per-message failover policy explicitly.** HTTP `5xx`, `408`, `409`, `429`, timeouts, and network errors are classified as delivery `unknown`, so default `onUnknownDelivery: "stop"` halts fallback rather than risking a duplicate send (only definite 4xx `not_sent` rejections fail over by default). Keep the client at `"stop"`, opt into `onUnknownDelivery: "continue"` only on individual calls like sign-in links where a missing email hurts more than a duplicate, and disable fallback (`fallback: { adapters: [] }`) on receipts or billing notices. See [retries and delivery certainty](/docs/concepts/fallbacks-and-retries).
5. **Cut over, verify webhooks, and retire Mailgun.** Set `EMAIL_PRIMARY=resend` in staging, then production, and roll back instantly by setting `EMAIL_PRIMARY=mailgun` if anything looks off. Email SDK's [webhook verification helpers](/docs/reference/webhooks) verify Mailgun and Resend signatures and normalize Mailgun, Resend, and Postmark events in one handler; once the new provider handles a full week of traffic and any scheduled Mailgun messages have gone out, remove the Mailgun adapter, key, and DNS records.

## Complete TypeScript migration and test code

The three files below move from Mailgun to Resend (swap the import and options for any other adapter). The client keeps `onUnknownDelivery: "stop"` by default, `sendMagicLink()` opts into `"continue"` per send, and the test stubs `fetch` to verify routing, per-send fallback, stopped receipt sends, and pre-send metadata validation without touching a live account.

`src/email.ts`:

```ts
import { createEmailClient } from "@opencoredev/email-sdk";
import { mailgun } from "@opencoredev/email-sdk/mailgun";
import { resend } from "@opencoredev/email-sdk/resend";

export const adapterNames = ["resend", "mailgun"] as const;

type AdapterName = (typeof adapterNames)[number];

function requireEnv(name: string): string {
  const value = process.env[name];

  if (!value) throw new Error(`Missing environment variable ${name}.`);

  return value;
}

function parsePrimary(value = "mailgun"): AdapterName {
  const name = adapterNames.find((candidate) => candidate === value);

  if (!name) throw new Error(`EMAIL_PRIMARY must be one of: ${adapterNames.join(", ")}.`);

  return name;
}

export const email = createEmailClient({
  adapters: [
    resend({ apiKey: requireEnv("RESEND_API_KEY") }),
    mailgun({
      apiKey: requireEnv("MAILGUN_API_KEY"),
      domain: requireEnv("MAILGUN_DOMAIN"),
      baseUrl: process.env.MAILGUN_BASE_URL,
    }),
  ],
  defaultAdapter: parsePrimary(process.env.EMAIL_PRIMARY),
  fallback: {
    adapters: adapterNames,
    onUnknownDelivery: "stop",
  },
  telemetry: process.env.NODE_ENV !== "test",
});
```

`src/send.ts`:

```ts
import { adapterNames, email } from "./email";

export async function sendMagicLink(to: string, loginUrl: string) {
  return await email.send(
    {
      from: "Acme <login@mg.acme.com>",
      to,
      subject: "Your Acme sign-in link",
      text: `Sign in to Acme: ${loginUrl}\nThe link expires in 15 minutes.`,
      tags: [{ name: "type", value: "magic-link" }],
    },
    {
      fallback: {
        adapters: adapterNames,
        onUnknownDelivery: "continue",
      },
    },
  );
}

export async function sendReceipt(to: string, orderId: string) {
  return await email.send(
    {
      from: "Acme <billing@mg.acme.com>",
      to,
      subject: `Your Acme receipt for order ${orderId}`,
      text: `Thanks for your order ${orderId}.`,
      tags: [{ name: "order", value: orderId }],
    },
    { fallback: { adapters: [] } },
  );
}
```

`src/email.test.ts`:

```ts
import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";

import { EmailRouteError, EmailValidationError } from "@opencoredev/email-sdk";

const testEnv = {
  NODE_ENV: "test",
  EMAIL_SDK_TELEMETRY: "0",
  RESEND_API_KEY: "re_test",
  MAILGUN_API_KEY: "test-mailgun-key",
  MAILGUN_DOMAIN: "mg.acme.com",
  MAILGUN_BASE_URL: "https://api.eu.mailgun.net",
  EMAIL_PRIMARY: "resend",
};

const savedEnv = Object.fromEntries(Object.keys(testEnv).map((key) => [key, process.env[key]]));

const realFetch = globalThis.fetch;

const calls: { host: string; body: RequestInit["body"] }[] = [];

let resendStatus = 200;

function fakeProviders(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input);
  calls.push({ host: new URL(url).host, body: init?.body });

  if (url === "https://api.resend.com/emails") {
    return Promise.resolve(
      resendStatus === 200
        ? Response.json({ id: "re_1" })
        : Response.json({ message: "Service unavailable" }, { status: resendStatus }),
    );
  }

  if (url === "https://api.eu.mailgun.net/v3/mg.acme.com/messages") {
    return Promise.resolve(
      Response.json({ id: "<mg_1@mg.acme.com>", message: "Queued. Thank you." }),
    );
  }

  return Promise.reject(new Error(`Unexpected request to ${url}`));
}

let send: typeof import("./send");

let client: typeof import("./email");

beforeAll(async () => {
  Object.assign(process.env, testEnv);
  globalThis.fetch = Object.assign(fakeProviders, { preconnect: realFetch.preconnect });
  client = await import("./email");
  send = await import("./send");
});

afterEach(() => {
  calls.length = 0;
  resendStatus = 200;
});

afterAll(() => {
  globalThis.fetch = realFetch;

  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("Mailgun to Resend migration example", () => {
  test("sends through Resend when it accepts the message", async () => {
    const result = await send.sendMagicLink("ada@example.com", "https://acme.com/login/abc");

    expect(result).toMatchObject({ adapter: "resend", id: "re_1" });
    expect(calls.map((call) => call.host)).toEqual(["api.resend.com"]);
    expect(JSON.parse(String(calls[0].body))).toMatchObject({
      from: "Acme <login@mg.acme.com>",
      to: ["ada@example.com"],
      tags: [{ name: "type", value: "magic-link" }],
    });
  });

  test("falls back to Mailgun's EU endpoint when Resend returns a 503", async () => {
    resendStatus = 503;

    const result = await send.sendMagicLink("ada@example.com", "https://acme.com/login/abc");

    expect(result).toMatchObject({ adapter: "mailgun", id: "<mg_1@mg.acme.com>" });
    expect(calls.map((call) => call.host)).toEqual(["api.resend.com", "api.eu.mailgun.net"]);

    const form = calls[1].body;

    expect(form).toBeInstanceOf(FormData);

    if (!(form instanceof FormData)) return;

    expect(form.getAll("to")).toEqual(["ada@example.com"]);
    expect(form.get("subject")).toBe("Your Acme sign-in link");
    expect(form.getAll("o:tag")).toEqual(["magic-link"]);
  });

  test("a receipt with fallback turned off stops after Resend fails", async () => {
    resendStatus = 503;

    const failure = await send.sendReceipt("ada@example.com", "ord_123").catch((error) => error);

    expect(failure).toBeInstanceOf(EmailRouteError);
    expect(calls.map((call) => call.host)).toEqual(["api.resend.com"]);
    expect(JSON.parse(String(calls[0].body))).toMatchObject({
      tags: [{ name: "order", value: "ord_123" }],
    });
  });

  test("rejects Mailgun-style metadata before any request, because Resend has no metadata field", async () => {
    const failure = await client.email
      .send({
        from: "Acme <hello@mg.acme.com>",
        to: "ada@example.com",
        subject: "Welcome",
        text: "Hi",
        metadata: { userId: "user_123" },
      })
      .catch((error) => error);

    expect(failure).toBeInstanceOf(EmailValidationError);
    expect(String(failure.message)).toContain("resend");
    expect(calls).toEqual([]);
  });
});
```

Run it with `bun test src/email.test.ts`. All four tests pass against `@opencoredev/email-sdk` 3.1.0 with stubbed `fetch`. They prove the routing, validation, and request shape, not live provider delivery.

## Related

- [Mailgun adapter reference](/docs/adapters/mailgun): options, EU region, field mapping, and native batch sends.
- [Mailgun API guide for Node.js and TypeScript](/blog/mailgun-api-nodejs-typescript): raw requests, regions, rate limits, and webhooks.
- [Mailgun pricing guide](/blog/mailgun-pricing): every Mailgun plan and overage rate, and the cheapest plan by volume.
- [SendGrid alternatives guide](/blog/sendgrid-alternatives): the same migration, starting from SendGrid.
- [Resend alternatives guide](/blog/resend-alternatives): the same migration, starting from Resend.
- [Postmark alternatives guide](/blog/postmark-alternatives): the same migration, starting from Postmark.
- [How to send email from Node.js and TypeScript](/blog/send-email-nodejs-typescript): SMTP, a provider's HTTP API, or one client for any provider.

## FAQ

### What is the cheapest Mailgun alternative at high volume?

Amazon SES is the lowest-cost option at volume: $0.10 per 1,000 emails à la carte or $0.16 per 1,000 on Essentials, plus $0.12 per GB for outgoing attachment data (checked December 11, 2026). Among managed APIs with built-in logs, Resend Pro ($35/mo for 100K) and SendGrid Essentials ($34.95/mo for 100K) cost less than Mailgun Foundation at 100,000 emails/month.

### What is the best European Mailgun alternative for GDPR?

Lettermint processes and stores email data exclusively in the EU on every plan, starting at €0/month (300 emails) and €10/month for 10,000 emails with 28-day retention (customizable down to 0 days on Pro). See [European alternatives to SendGrid and Mailgun](/blog/european-sendgrid-mailgun-alternatives) for Brevo, Scaleway, and Lettr side by side.

### Can Email SDK fail over from Mailgun automatically on a 5xx error?

Not by default. HTTP `5xx`, `408`, `409`, `429`, timeouts, and network failures are marked as delivery `unknown` because the provider may have accepted the message, so default `onUnknownDelivery: "stop"` halts fallback to avoid duplicate emails. Set `onUnknownDelivery: "continue"` only on messages where a duplicate is acceptable, such as sign-in links.

### Which Mailgun fields like v: metadata and o:deliverytime work on other providers?

SendGrid accepts both `metadata` and `sendAt` (up to 72 hours), Postmark and Lettermint accept `metadata` but not `sendAt`, Resend accepts `sendAt` but not `metadata`, and Amazon SES accepts neither. Email SDK validates every message against the active and fallback adapters before dispatch so unsupported fields never drop silently.
