---
title: "SendGrid Pricing in 2026: Plans, Overage and Free Trial"
description: "SendGrid pricing, checked December 2026: no free plan (60-day trial at 100/day), Essentials and Pro plans, overage per 1,000, cheapest plan by volume, and SES."
seo:
  title: "SendGrid Pricing (2026): No Free Plan, Trial & Tiers"
  description: "SendGrid retired its free tier in May 2025. Checked Dec 2026: 60-day trial (100/day), Essentials ($19.95/50K, $34.95/100K), Pro ($89.95+), overages & SES math."
type: blog
date: 2026-11-16
lastModified: 2026-12-11
search:
  tags: ["SendGrid", "Pricing", "Transactional email"]
---

SendGrid no longer has a permanent free plan. New accounts get a 60-day free trial at 100 emails a day with no credit card; after that, Email API paid plans start at $19.95 a month for Essentials 50K and $34.95 for Essentials 100K, while Pro runs from $89.95 (100K) to $1,099 (2.5M) and Premier is custom.

- **Under 3,000 emails/month after the 60-day trial:** SendGrid has no free tier, so either pay $19.95/month on Essentials 50K or use a provider with a permanent free tier such as Resend (3,000/month, max 100/day) or Mailgun (100/day).
- **Up to ~61,300 emails/month:** Essentials 50K ($19.95 plus $1.33 per extra 1,000) beats Essentials 100K ($34.95).
- **~61,300 to ~627,300 emails/month:** Essentials 100K ($34.95 plus $0.88 per extra 1,000) costs less on send price than every Pro tier, unless you need a dedicated IP, 7 days of activity history, subusers or email validations earlier.
- **Above ~627,300 emails/month:** Pro 700K ($499 plus $0.78 per extra 1,000) takes over, then Pro 1.5M ($799) above ~1,084,600 and Pro 2.5M ($1,099) above ~2,008,500.

Every SendGrid price and limit below comes from [Twilio's SendGrid pricing page](https://www.twilio.com/en-us/products/email-api/pricing) and its [pricing PDF](https://www.twilio.com/content/dam/twilio-com/global/en/pricing/all-pricing/twi121--sendgrid-pricing-pdf-st1.pdf), checked December 11, 2026. Prices change, so confirm them there before committing. Disclosure: this site publishes Email SDK, and Resend (compared below) is one of [Email SDK's sponsors](/#landing-sponsors-heading). Marketing Campaigns plans are priced separately and are not covered here. To compare 26 provider APIs at your monthly volume, see the [interactive 26-provider pricing table](/docs/adapters/pricing).

## SendGrid Email API plans

| Plan | Per month | Extra per 1,000 | Activity history |
| --- | --- | --- | --- |
| Free trial | $0 for 60 days, 100 a day | None | 3 days |
| Essentials 50K | $19.95 | $1.33 | 3 days |
| Essentials 100K | $34.95 | $0.88 | 3 days |
| Pro 100K | $89.95 | $1.10 | 7 days |
| Pro 300K | $249 | $0.91 | 7 days |
| Pro 700K | $499 | $0.78 | 7 days |
| Pro 1.5M | $799 | $0.59 | 7 days |
| Pro 2.5M | $1,099 | $0.47 | 7 days |
| Premier | Custom | Custom | 7 days (under 100M) |

The number after each plan name is the monthly included email volume. Twilio's pricing PDF lists overage per extra email ($0.00133 on Essentials 50K, for example), shown here per 1,000.

## Is SendGrid still free in 2026?

No. Twilio [retired the free Email API plan on May 27, 2025](https://www.twilio.com/en-us/changelog/sendgrid-free-plan), so there is no permanent 100-emails-per-day free tier in 2026.

Existing free accounts received a 60-day transition window before needing a paid plan to keep sending. New accounts start on the 60-day free trial (100 emails a day, no credit card). Move to a paid plan or another provider before day 60, because a password reset that stops sending is a production outage.

If your app only sends a few thousand emails a month, other providers still publish permanent free tiers: [Resend Free](https://resend.com/pricing) includes 3,000 emails a month (at most 100 a day) and [Mailgun Free](https://www.mailgun.com/pricing/) includes 100 a day, both checked December 2026. Our guide to [alternatives to SendGrid](/blog/sendgrid-alternatives) compares seven providers on price and fields, with a migration that keeps SendGrid as the fallback.

## Which plan is cheapest at your volume

This table applies SendGrid's published plan prices and overage rates with no add-ons:

| Emails/mo | Cheapest plan | Monthly cost |
| --- | --- | --- |
| 50,000 | Essentials 50K | $19.95 |
| 75,000 | Essentials 100K | $34.95 |
| 100,000 | Essentials 100K | $34.95 |
| 250,000 | Essentials 100K + extra | $166.95 |
| 500,000 | Essentials 100K + extra | $386.95 |
| 700,000 | Pro 700K | $499 |
| 1,000,000 | Pro 700K + extra | $733 |
| 1,500,000 | Pro 1.5M | $799 |
| 2,500,000 | Pro 2.5M | $1,099 |

Five break-even points decide most choices:

- **Essentials 50K vs 100K.** At $1.33 per extra 1,000 on Essentials 50K, Essentials 100K ($34.95) is cheaper above about 61,300 emails a month.
- **Essentials 100K vs Pro.** Essentials 100K ($34.95 plus $0.88 per extra 1,000) stays cheaper on send price than every Pro tier up to about 627,300 emails a month, where Pro 700K ($499) takes over. Twilio lists Essentials for 50,000 to 100,000 emails a month, so only upgrade to Pro earlier if you need what Pro adds.
- **Pro 100K vs 300K (if you need Pro features).** At $1.10 per extra 1,000 on Pro 100K ($89.95), Pro 300K ($249) becomes cheaper above about 244,600 emails a month, and Pro 700K ($499) beats Pro 300K plus $0.91 overage above about 574,700.
- **Pro 700K vs 1.5M.** At $0.78 per extra 1,000 on Pro 700K, Pro 1.5M ($799) is cheaper above about 1,084,600 emails a month.
- **Pro 1.5M vs 2.5M.** At $0.59 per extra 1,000 on Pro 1.5M, Pro 2.5M ($1,099) is cheaper above about 2,008,500 emails a month.

SendGrid counts every recipient as one email, so a message to three addresses uses three. Taxes are extra.

## What Pro adds besides volume

At 100,000 emails a month, Pro costs $55 more than Essentials. From Twilio's pricing page and PDF (checked December 11, 2026), that buys:

- **Dedicated IP.** Pro and Premier include one dedicated IP with automated warm-up, plus the option to buy more. Essentials sends from shared IP pools.
- **Email activity history.** The trial and Essentials keep 3 days of searchable email activity. Pro and Premier plans under 100 million emails a month keep 7 days. Longer history is a paid add-on on Essentials, Pro and Premier under 100 million emails a month; Twilio excludes Premier 100M+ plans from both included and add-on activity history, and the trial has no add-on.
- **Event Webhooks.** The trial includes 1, Essentials 2, Pro and Premier 5.
- **Teammates and subusers.** The trial and Essentials include 1 teammate. Pro and Premier include 1,000 teammates, subuser management and single sign-on.
- **Email validation.** Pro includes 2,500 address validations and Premier 5,000. Essentials includes none.
- **Support.** Essentials gets ticket and chat support, Pro adds phone support, and Premier gets prioritized support.

Three days of activity is the limit most teams hit first. If a user reports on Monday that a Friday email never arrived, Essentials no longer shows the record. Store SendGrid's Event Webhook payloads in your own database to stay on Essentials longer.

## SendGrid vs Amazon SES, Resend and Postmark on price

Every figure below comes from the provider's own pricing page, checked December 11, 2026: [SendGrid](https://www.twilio.com/en-us/products/email-api/pricing), [Resend](https://resend.com/pricing) ([markdown pricing](https://resend.com/pricing.md)), [Postmark](https://postmarkapp.com/pricing) and [Amazon SES](https://aws.amazon.com/ses/pricing/) (assumes each email carries 32 KB of attachment data, billed at $0.12/GB; emails without attachments cost the base rate only; new SES accounts since July 21, 2026 start on Essentials at $0.16/1K and can switch to à la carte at $0.10/1K):

| Emails/mo | SendGrid | Resend | Postmark | Amazon SES (à la carte / Essentials) |
| --- | --- | --- | --- | --- |
| 3,000 (max 100/day) | $0 (60-day trial only) | $0 (Free) | $15 (Basic; Free is 100/mo) | $0.31 / $0.49 |
| 50,000 | $19.95 (Essentials) | $20 (Pro) | Check slider | $5.19 / $8.19 |
| 100,000 | $34.95 (Essentials) | $35 (Pro) | Check slider | $10.38 / $16.38 |
| 1,000,000 | $733 (Pro 700K + extra) | $650 (Scale) | Check slider | $103.84 / $163.84 |

Postmark prices volumes above 10,000 on its pricing page slider, so check it for 50,000 and above.

At 50,000 and 100,000 emails a month, SendGrid Essentials and Resend Pro cost nearly the same ($19.95 vs $20 and $34.95 vs $35), while Resend includes 30 days of data retention against SendGrid Essentials' 3 days and keeps a permanent 3,000/month free tier. Amazon SES costs a fraction of both at every paid volume, and SES Essentials includes [Virtual Deliverability Manager (VDM)](https://docs.aws.amazon.com/ses/latest/dg/vdm-dashboard.html) (checked December 2026) with delivery and bounce metrics plus 30 days of searchable message history in the AWS console. On à la carte, VDM is an extra per-1,000-email charge, and routing bounce events into your own app uses SNS notifications or configuration-set event destinations; new SES accounts also start in the sandbox. Read our [Amazon SES Essentials and à la carte rates](/blog/amazon-ses-pricing), our [Resend and SendGrid side-by-side comparison](/compare/resend-vs-sendgrid), and our [SendGrid and Amazon SES comparison](/compare/sendgrid-vs-ses) for field support and migration trade-offs.

## How do I test SendGrid sends without using the trial quota?

Swap the SendGrid adapter for Email SDK's `memoryAdapter()` in tests and set `telemetry: false`, so test runs stay offline and never count against SendGrid's 100-emails-per-day trial cap or paid monthly volume.

1. Install `@opencoredev/email-sdk` in your Node.js 20+ or Bun 1.1+ project (`npm install @opencoredev/email-sdk`).
2. Create one client module (`email.ts`) that selects `memoryAdapter()` in test mode and `sendgrid()` everywhere else:

```ts
import { createEmailClient } from "@opencoredev/email-sdk";
import { sendgrid } from "@opencoredev/email-sdk/sendgrid";
import { memoryAdapter } from "@opencoredev/email-sdk/testing";

const isTest = process.env.NODE_ENV === "test";

export const memory = memoryAdapter();

export const email = createEmailClient({
  adapters: [isTest ? memory : sendgrid({ apiKey: process.env.SENDGRID_API_KEY! })],
  telemetry: !isTest,
});
```

3. Assert on `memory.raw?.sent` in your test file (`welcome.test.ts`), then run `NODE_ENV=test bun test` (or your Node test runner with `NODE_ENV=test`):

```ts
import { expect, test } from "bun:test";

import { email, memory } from "./email";

test("signup sends one welcome email", async () => {
  await email.send({
    from: "Acme <hello@mail.acme.com>",
    to: "ada@example.com",
    subject: "Welcome to Acme",
    text: "Thanks for signing up.",
  });

  expect(memory.raw?.sent).toHaveLength(1);
  expect(memory.raw?.sent[0]?.message.subject).toBe("Welcome to Acme");
});
```

No HTTP request leaves your machine, so CI runs cost nothing and do not burn SendGrid trial sends. SendGrid's own sandbox mode also validates a payload without delivering it, though it still sends an HTTP request to Twilio's API with a SendGrid key; the [Node.js SendGrid Mail Send guide](/blog/sendgrid-api-nodejs-typescript) shows the raw `mail_settings.sandbox_mode` payload.

## Amazon SES as the fallback

SES is the cheapest backup for a SendGrid account: at $0.10 per 1,000 on à la carte ($0.16 on Essentials), it costs almost nothing while it waits. When SendGrid answers `429`, a 5xx or a network error, the adapter reports delivery `"unknown"`, because SendGrid may already have accepted the message. Definite rejections such as `401` or `422` are `"not_sent"` and fall back by default (provided no earlier attempt on that send already returned `"unknown"`). The default `onUnknownDelivery: "stop"` throws on an unknown failure instead of trying the fallback. To let a throttled password reset go out through SES, opt in and accept that an uncertain failure could send it twice:

`email-with-fallback.ts`:

```ts
import { createEmailClient } from "@opencoredev/email-sdk";
import { sendgrid } from "@opencoredev/email-sdk/sendgrid";
import { ses } from "@opencoredev/email-sdk/ses";

export const email = createEmailClient({
  adapters: [
    sendgrid({ apiKey: process.env.SENDGRID_API_KEY! }),
    ses({
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
      region: process.env.AWS_REGION!,
    }),
  ],
  defaultAdapter: "sendgrid",
  fallback: { adapters: ["ses"], onUnknownDelivery: "continue" },
});
```

SES takes neither `metadata` (SendGrid's `custom_args`) nor `sendAt`, both of which SendGrid accepts. The client checks every adapter on the route before sending, so a message that uses either fails validation before SendGrid is called. Verify the `from` domain in SES before you rely on the fallback, and move the account out of the SES sandbox: sandbox sending is limited to verified addresses and domains, plus the SES mailbox simulator ([SES sandbox](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html), checked December 2026). [Retries and fallback](/docs/concepts/fallbacks-and-retries) explains the trade-off, and the [SendGrid adapter reference](/docs/adapters/sendgrid) and [Amazon SES adapter documentation](/docs/adapters/ses) list every adapter option.

The code on this page was typechecked with strict TypeScript and tested against `@opencoredev/email-sdk` 3.1.0 with `bun test` and `telemetry: false`. No real email was sent.

## FAQ

**Is SendGrid still free in 2026?** No. Twilio retired the permanent free Email API plan on May 27, 2025. New accounts get a 60-day free trial at 100 emails a day with no credit card, then must upgrade to a paid plan starting at $19.95 a month.

**What happened to SendGrid's 100 emails per day free tier?** Twilio replaced the forever-free 100/day Email API plan with a 60-day trial at the same 100/day cap. Once the 60 days end, sending stops until you pick Essentials ($19.95/month) or higher, or move to a provider that still offers a permanent free plan.

**How much does SendGrid cost per 1,000 emails?** Essentials 50K works out to $0.40 per 1,000 if you send all 50,000, and Essentials 100K to $0.35. Overage past a plan's included volume costs $1.33 per 1,000 on Essentials 50K, $0.88 on Essentials 100K, and $1.10 down to $0.47 on Pro tiers.

**What is the difference between SendGrid Essentials and Pro?** Pro includes a dedicated IP, 7 days of email activity instead of 3, 5 Event Webhooks instead of 2, 1,000 teammates instead of 1, subusers, single sign-on, 2,500 email validations and phone support. On send cost alone, Essentials 100K plus overage stays cheaper up to about 627,300 emails a month.

**Is SendGrid cheaper than Amazon SES?** No. For 100,000 emails carrying 32 KB attachments, Amazon SES costs $10.38 on à la carte or $16.38 on Essentials against $34.95 on SendGrid Essentials. SES Essentials includes AWS's Virtual Deliverability Manager dashboard (30 days of searchable message history), while à la carte charges extra for VDM and routing bounce events into your own app uses SNS or event destinations.

## Related

- [Transactional email API pricing breakdown](/blog/email-api-pricing): SES, Resend, SendGrid, Mailgun and Postmark at the same monthly volumes, and their free tiers.
- [Node.js SendGrid Mail Send guide](/blog/sendgrid-api-nodejs-typescript): API keys, Mail Send with `fetch`, scheduling, sandbox mode and signed webhooks.
- [Alternatives to SendGrid](/blog/sendgrid-alternatives): prices and fields elsewhere, and a switch with SendGrid kept as the fallback.
- [Amazon SES Essentials and à la carte rates](/blog/amazon-ses-pricing), [Resend Free, Pro and Scale tiers](/blog/resend-pricing) and [Mailgun Free, Basic, Foundation and Scale rates](/blog/mailgun-pricing): the same breakdown for those providers.
- [SendGrid and Amazon SES comparison](/compare/sendgrid-vs-ses), [Resend and SendGrid side-by-side comparison](/compare/resend-vs-sendgrid) and [SendGrid and Mailgun field comparison](/compare/sendgrid-vs-mailgun): field support next to other providers.
- [SendGrid adapter reference](/docs/adapters/sendgrid) and [Amazon SES adapter documentation](/docs/adapters/ses): adapter options and field mapping.
