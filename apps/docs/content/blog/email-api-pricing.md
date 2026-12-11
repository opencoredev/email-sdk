---
title: "Email API Pricing Compared: Cheapest Options in 2026"
description: "Email API pricing compared, checked December 2026: Amazon SES, Resend, SendGrid, Mailgun and Postmark from 3,000 to 1 million emails a month, plus free tiers."
seo:
  title: "Cheapest Transactional Email API Pricing (2026)"
  description: "Cheapest transactional email APIs (Dec 2026): Amazon SES ($0.10-$0.16/1K), Resend, SendGrid, Mailgun and Postmark from 3K to 1M emails/month, plus free tiers."
type: blog
date: 2026-11-17
lastModified: 2026-12-11
search:
  tags: ["Pricing", "Transactional email", "Amazon SES"]
---

Amazon SES is the cheapest transactional email API at every paid volume: $0.10 per 1,000 emails on à la carte pricing, or $0.16 per 1,000 on the Essentials plan that new accounts start on. Under 3,000 emails a month (at most 100 a day), Resend Free and Mailgun Free cost $0 permanently without a trial cutoff.

- **Under 3,000 emails/month (max 100/day):** Resend Free ($0, 30-day retention) or Mailgun Free ($0, 1-day logs) need no AWS setup.
- **10,000 to 100,000 emails/month:** Amazon SES costs $1 to $16 depending on plan and attachment data; among managed APIs, Mailgun Basic and Postmark Basic start at $15 (10K), while SendGrid Essentials ($19.95 / $34.95) and Resend Pro ($20 / $35) cost nearly the same at 50K and 100K.
- **500,000 to 1,000,000 emails/month:** Amazon SES stays lowest ($50 to $164); among managed APIs, Resend Scale ($350 / $650) beats SendGrid ($386.95 / $733) and Mailgun Scale ($400 / $700).

Every figure below comes from the provider's own pricing page, checked December 11, 2026: [Amazon SES](https://aws.amazon.com/ses/pricing/), [Resend](https://resend.com/pricing) ([markdown pricing](https://resend.com/pricing.md)), [SendGrid](https://www.twilio.com/en-us/products/email-api/pricing), [Mailgun](https://www.mailgun.com/pricing/) and [Postmark](https://postmarkapp.com/pricing). Prices change, so confirm them there before committing. Disclosure: this site publishes Email SDK, and Resend is one of [Email SDK's sponsors](/#landing-sponsors-heading). To compare all 26 provider APIs at your volume, use the [interactive 26-provider pricing table](/docs/adapters/pricing) or read our [Resend and Amazon SES field comparison](/compare/resend-vs-ses).

## Best cheap transactional email APIs at a glance

*Top picks by need: Amazon SES for lowest cost at volume, Resend for a permanent 3K/month free tier and 30-day retention, Mailgun for a permanent 100/day free tier and EU routing, SendGrid for subusers on Twilio, and Postmark for 45-day message history.*

| Best for | Provider | Free tier | Entry paid plan | 100,000 emails/mo |
| --- | --- | --- | --- | --- |
| Amazon SES for lowest cost at volume | [Amazon SES](https://aws.amazon.com/ses/pricing/) | None (up to $200 AWS Free Tier credits for new AWS accounts) | $0.10/1K à la carte; $0.16/1K Essentials | $10.38 à la carte / $16.38 Essentials* |
| Resend for free tier up to 3K/mo and 30-day retention | [Resend](https://resend.com/pricing) | 3,000/mo forever (max 100/day) | Pro $20/mo (50K) | $35 (Pro 100K) |
| Mailgun for permanent 100/day free sends and EU routing | [Mailgun](https://www.mailgun.com/pricing/) | 100/day forever | Basic $15/mo (10K) | $75 (Foundation 100K) |
| SendGrid for subusers and Twilio ecosystem | [SendGrid](https://www.twilio.com/en-us/products/email-api/pricing) | 60-day trial (100/day), no permanent free plan | Essentials $19.95/mo (50K) | $34.95 (Essentials 100K) |
| Postmark for 45-day retention and isolated streams | [Postmark](https://postmarkapp.com/pricing) | 100/mo forever (no overage) | Basic $15/mo (10K) | Check slider on pricing page |

*SES totals at 100,000 emails assume 32 KB of billable outgoing attachment data per email at $0.12/GB; messages without attachments pay only the base rate ($10.00 à la carte or $16.00 Essentials).

## Monthly cost at each volume

Each cell is the cheapest published option for that provider at that volume, with no add-ons, taxes or credits (checked December 11, 2026).

Amazon SES, assuming 32 KB of billable outgoing attachment data per email (billed at $0.12 per GB; emails without attachments pay the base rate only):

| Emails per month | À la carte ($0.10/1K) | Essentials ($0.16/1K) |
| --- | --- | --- |
| 3,000 | $0.31 | $0.49 |
| 10,000 | $1.04 | $1.64 |
| 50,000 | $5.19 | $8.19 |
| 100,000 | $10.38 | $16.38 |
| 500,000 | $51.92 | $81.92 |
| 1,000,000 | $103.84 | $163.84 |

Managed email APIs from 3,000 to 1,000,000 emails a month:

| Emails per month | Resend | SendGrid | Mailgun | Postmark |
| --- | --- | --- | --- | --- |
| 3,000 (max 100/day) | $0 (Free) | $19.95 (after 60-day trial) | $0 (Free) | $15 (Basic) |
| 10,000 | $20 (Pro) | $19.95 (Essentials) | $15 (Basic) | $15 (Basic) |
| 50,000 | $20 (Pro) | $19.95 (Essentials) | $35 (Foundation) | Check slider |
| 100,000 | $35 (Pro) | $34.95 (Essentials) | $75 (Foundation) | Check slider |
| 500,000 | $350 (Scale) | $386.95 (Essentials 100K + extra) | $400 (Scale) | Check slider |
| 1,000,000 | $650 (Scale) | $733 (Pro 700K + extra) | $700 (Scale) | Check slider |

The 3,000 row assumes at most 100 emails a day, the daily cap on Resend Free and Mailgun Free. SendGrid's 60-day trial also sends 100 a day for $0, then requires a paid plan.

Where the cheapest option is not a single base plan:

- **SendGrid** at 500,000 is Essentials 100K ($34.95) plus 400,000 extra emails at $0.88 per 1,000. At 1 million it is Pro 700K ($499) plus 300,000 extra at $0.78 per 1,000.
- **Mailgun** at 100,000 is the 100,000-email Foundation plan ($75). At 500,000 ($400) and 1 million ($700) it is Scale, which beats Foundation 100K plus $1.10/1K overage above about 227,300 emails a month.
- **Postmark** publishes its Free plan (100 emails/month) and Basic entry tier ($15/month for 10,000 emails, $1.80 per extra 1,000; Pro starts at $16.50 and Platform at $18.00) on its page and prices higher volumes via its interactive slider.
- **Resend** at 500,000 ($350) and 1 million ($650) uses its Scale plan. Pro 100K ($35) plus $0.90 per extra 1,000 stays cheaper than Scale 500K up to 450,000 emails a month.

Every provider here counts each recipient as one email, so a message to three addresses costs three.

## Free tiers compared

| Provider | Free allowance | Limits |
| --- | --- | --- |
| Resend | 3,000 a month, forever | 100 a day (resets at 00:00 UTC), no overage, 3 domains, 30-day retention |
| Mailgun | 100 a day, forever | 1 sending domain, 1 day of logs, 1 inbound route |
| Postmark | 100 a month, forever | No overage, test and low-volume use |
| SendGrid | 100 a day for 60 days | Trial only, then a paid plan starting at $19.95/month |
| Amazon SES | None | New AWS customers get up to $200 in AWS Free Tier credits |

SendGrid [retired its free plan on May 27, 2025](https://www.twilio.com/en-us/changelog/sendgrid-free-plan). SES no longer lists a standalone free tier: AWS moved new accounts to pricing plans on July 21, 2026, and the old 3,000-message allowance and 62,000 free emails from EC2 are gone from its pricing page.

For a side project sending under 100 emails a day, Resend Free or Mailgun Free is the cheapest option that needs no AWS account. A launch day can pass 100 quickly, though: welcome emails, confirmations and password resets add up, and on Resend Free email 101 of the day fails until midnight UTC.

## Why the cheapest API is not always the cheapest choice

SES costs a fraction of managed APIs at volume because it sells raw sending infrastructure and leaves much of the workflow to you. Before choosing on unit price alone, count what you will build or pay for elsewhere:

- **Logs and event history.** Resend keeps 30 days of data retention across Free, Pro and Scale (Enterprise by contract), and Postmark keeps 45 days by default on every plan (extendable up to 365 days as a paid add-on on Pro and Platform). SendGrid Essentials keeps 3 days of searchable activity and Pro 7 days. Mailgun keeps 1 day of logs on Free and Basic, 5 days on Foundation and 30 days on Scale. On SES, Essentials includes [Virtual Deliverability Manager (VDM)](https://docs.aws.amazon.com/ses/latest/dg/vdm-dashboard.html) (30 days of searchable message history); on à la carte, VDM costs $0.07 per 1,000 extra. Routing bounce events into your own app uses [SNS identity notifications](https://docs.aws.amazon.com/ses/latest/dg/configure-sns-notifications.html) or [configuration-set event destinations](https://docs.aws.amazon.com/ses/latest/dg/event-publishing-add-event-destination.html), and those AWS services bill separately.
- **Sandbox and setup.** A new SES account starts in the sandbox (verified addresses/domains or the SES mailbox simulator only, max 200 messages per 24 hours) until AWS approves [production access](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html). A new Mailgun account starts on a sandbox domain limited to 5 authorized recipients.
- **Plan defaults.** A new SES account starts on Essentials at $0.16 per 1,000 (which includes VDM). À la carte is $0.10 per 1,000, and AWS lets you switch at any time.
- **Test sends.** SES bills mailbox simulator sends like real email, and Mailgun bills messages sent with test mode. A CI suite that calls either API on every run costs money.
- **Inbound mail.** Resend counts received inbox messages against the same transactional quota as sent email. SES charges $0.10 per 1,000 received emails plus $0.09 per 1,000 incoming 256 KB chunks.
- **Dedicated IPs.** A standard dedicated IP costs $24.95/month on SES, $30/month on Resend Scale (above 3,000 emails/day), $59/month for an extra one on Mailgun (one is included on Foundation 100K and Scale), and starts at $50/month on Postmark Pro/Platform (for senders above 300,000 emails/month). Most transactional senders do fine on shared IPs.

At 100,000 emails a month, SES à la carte is roughly $25 to $65 a month cheaper than SendGrid, Resend or Mailgun, which can be less than the engineering time to wire bounce storage and dashboards yourself. At 1 million emails a month, the gap widens to roughly $545 to $630 a month.

## How do I send through SES with a free Resend fallback in Node.js?

Configure one Email SDK client with `ses()` as the default adapter, a free `resend()` account as the fallback, and `memoryAdapter()` with `telemetry: false` in tests so CI runs stay free and offline.

1. Install `@opencoredev/email-sdk` in your Node.js 20+ or Bun 1.1+ project (`npm install @opencoredev/email-sdk`). The SES adapter signs requests with AWS Signature V4 over plain `fetch`, so you do not need the AWS SDK.
2. Create `email.ts` to route production mail through SES with Resend as backup, and swap to `memoryAdapter()` when `NODE_ENV === "test"`:

```ts
import { createEmailClient } from "@opencoredev/email-sdk";
import { resend } from "@opencoredev/email-sdk/resend";
import { ses } from "@opencoredev/email-sdk/ses";
import { memoryAdapter } from "@opencoredev/email-sdk/testing";

const isTest = process.env.NODE_ENV === "test";

export const memory = memoryAdapter();

export const email = isTest
  ? createEmailClient({ adapters: [memory], telemetry: false })
  : createEmailClient({
      adapters: [
        ses({
          accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
          region: process.env.AWS_REGION!,
        }),
        resend({ apiKey: process.env.RESEND_API_KEY! }),
      ],
      defaultAdapter: "ses",
      fallback: { adapters: ["resend"] },
    });
```

3. Assert on `memory.raw?.sent` in `welcome.test.ts` and run `NODE_ENV=test bun test` so tests never touch paid APIs:

```ts
import { expect, test } from "bun:test";

import { email, memory } from "./email";

test("signup sends one welcome email", async () => {
  await email.send({
    from: "Acme <hello@acme.com>",
    to: "ada@example.com",
    subject: "Welcome to Acme",
    text: "Thanks for signing up.",
  });

  expect(memory.raw?.sent).toHaveLength(1);
  expect(memory.raw?.sent[0]?.message.subject).toBe("Welcome to Acme");
});
```

By default, fallback runs only when SES definitely did not send, such as a `400` or `403` rejection (and no earlier attempt on that send returned `"unknown"`). A `429`, a 5xx or a network error marks delivery `"unknown"`, because SES may already have accepted the message, and the default `onUnknownDelivery: "stop"` throws instead of calling Resend. Set `fallback: { adapters: ["resend"], onUnknownDelivery: "continue" }` to fall back on uncertain errors too, accepting the risk of sending a duplicate. [Retries and fallback](/docs/concepts/fallbacks-and-retries) covers the trade-off.

Three limits apply to a free Resend backup: Resend Free stops at 100 emails a day (so a long SES outage on a busy app will hit that cap), the `from` domain must be verified in both SES and Resend, and the client validates every adapter on the route before sending (so a message with repeated header names fails validation because Resend rejects them). See the [Amazon SES adapter documentation](/docs/adapters/ses) and [Resend adapter reference](/docs/adapters/resend) for every option.

The code on this page was typechecked with strict TypeScript and tested against `@opencoredev/email-sdk` 3.1.0 with `bun test` and `telemetry: false`. No real email was sent.

## FAQ

**What is the cheapest transactional email API?** Amazon SES, at $0.10 per 1,000 emails on à la carte pricing plus $0.12 per GB of outgoing attachment data. New accounts start on the Essentials plan at $0.16 per 1,000 (which includes Virtual Deliverability Manager) and can switch to à la carte at any time.

**What is the cheapest way to send transactional email from Node.js?** Under 100 emails a day, Resend Free (3,000/month) or Mailgun Free (100/day) cost $0. Above that, Amazon SES is cheapest: $1.00 to $1.04 for 10,000 emails and $10.00 to $10.38 for 100,000 on à la carte pricing depending on attachments, using any Node.js SES client including Email SDK's SES adapter.

**Is there a free transactional email API without a trial limit?** Yes. Resend Free (3,000/month, max 100/day), Mailgun Free (100/day) and Postmark Free (100/month) do not expire. SendGrid replaced its permanent free tier with a 60-day trial in May 2025, and SES has no standalone free tier for new accounts.

**Which email API is cheapest at 100,000 emails a month?** Amazon SES, at $10.00 to $10.38 on à la carte or $16.00 to $16.38 on Essentials (with 0 to 32 KB of attachment data per email). Among managed APIs, SendGrid Essentials ($34.95) and Resend Pro ($35) are within a nickel of each other, followed by Mailgun Foundation ($75).

**Does Amazon SES still have a free tier in 2026?** No standalone SES free tier is listed for new accounts. AWS moved new SES accounts to pricing plans on July 21, 2026; new AWS customers instead receive up to $200 in general AWS Free Tier credits.

## Related

- [MailerSend plans and volume tiers](/blog/mailersend-pricing): Free, Hobby, Starter and Professional plans, and the cheapest MailerSend plan at each volume.
- [Amazon SES Essentials and à la carte rates](/blog/amazon-ses-pricing): Essentials, Pro and à la carte pricing, plus what adds to an SES bill.
- [Resend Free, Pro and Scale tiers](/blog/resend-pricing): every Resend tier, the daily cap on Free and overage math.
- [SendGrid plan and overage breakdown](/blog/sendgrid-pricing): the 60-day trial, Essentials and Pro tiers, and volume break-even points.
- [Mailgun Free, Basic, Foundation and Scale rates](/blog/mailgun-pricing): Mailgun plans, overage rates and log retention.
- [Alternatives to Resend](/blog/resend-alternatives), [alternatives to SendGrid](/blog/sendgrid-alternatives) and [alternatives to Mailgun](/blog/mailgun-alternatives): switching providers while keeping the old one as a fallback.
- [Side-by-side email provider comparisons](/compare): message field support, pair by pair.
