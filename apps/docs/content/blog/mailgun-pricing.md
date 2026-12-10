---
title: "Mailgun Pricing in 2026: Plans, Overage and Real Costs"
description: "Mailgun pricing, checked December 2026: Free, Basic, Foundation and Scale plans, overage per 1,000, the cheapest plan by volume, and Mailgun vs Resend and SES."
seo:
  title: "Mailgun Pricing Plans (2026): Free to Scale & Overage"
  description: "Mailgun pricing plans checked Dec 2026: Free (100/day), Basic ($15/10K), Foundation ($35/50K, $75/100K), Scale ($90/100K), overage per 1,000 and plan math."
type: blog
date: 2026-11-15
lastModified: 2026-12-10
search:
  tags: ["Mailgun", "Pricing", "Transactional email"]
---

Mailgun offers four self-serve plans: Free ($0 for 100 emails a day), Basic ($15 a month for 10,000 emails), Foundation ($35 for 50,000 or $75 for 100,000) and Scale ($90 for 100,000 up to $1,250 for 2.5 million). Extra emails cost $1.80 per 1,000 on Basic, $1.30 on Foundation 50K ($1.10 on Foundation 100K), and $1.10 down to $0.40 on Scale depending on volume tier, billed automatically at the start of the next month.

- **Up to 100 emails/day:** Pick Free if its limits fit.
- **Under 21,100 emails/month:** Basic ($15/mo plus $1.80/1K overage) is cheaper than Foundation, unless you need 5 days of logs or more than 1 sending domain.
- **21,100 to ~227,300 emails/month:** Foundation ($35 for 50K, $75 for 100K plus $1.10/1K overage) beats Basic plus overage and costs less on send price than Scale 100K ($90 plus $1.10/1K); Foundation 100K also includes one dedicated IP.
- **Above ~227,300 emails/month (or for 30-day logs earlier):** Scale ($215/250K, $400/500K, $550/750K, $700/1M, $1,250/2.5M) beats Foundation 100K plus overage and adds 30-day log retention, SAML SSO and phone support.

Every Mailgun price and limit below comes from [mailgun.com/pricing](https://www.mailgun.com/pricing/), checked December 9, 2026. Prices change, so confirm them there before committing. Disclosure: this site publishes Email SDK, and Resend (compared below) is one of [Email SDK's sponsors](/#landing-sponsors-heading). To compare 26 provider APIs at your monthly volume, see the [adapter pricing table](/docs/adapters/pricing).

## Mailgun plans and overage rates

| Plan | Monthly price | Included volume | Extra per 1,000 | Log retention |
| --- | --- | --- | --- | --- |
| Free | $0 | 100 a day | None | 1 day |
| Basic | $15 | 10,000 | $1.80 | 1 day |
| Foundation | $35 / $75 | 50,000 / 100,000 | $1.30 (50K) / $1.10 (100K) | 5 days |
| Scale | $90 to $1,250 | 100,000 to 2.5M | $1.10 (100K) down to $0.40 (2.5M) | 30 days |

Prices and overage rates are Mailgun's published USD figures from the volume selector. Enterprise is quote-only. Foundation and Scale include a one-month free trial on the pricing page. After a prorated first month, Mailgun bills your monthly plan and any prior-month overage at the start of each month.

Scale tiers and overage rates on Mailgun's volume selector step through:

- **100,000 emails/month:** $90 ($1.10 per extra 1,000)
- **250,000 emails/month:** $215 ($0.90 per extra 1,000)
- **500,000 emails/month:** $400 ($0.75 per extra 1,000)
- **750,000 emails/month:** $550 ($0.60 per extra 1,000)
- **1,000,000 emails/month:** $700 ($0.50 per extra 1,000)
- **2,500,000 emails/month:** $1,250 ($0.40 per extra 1,000)

What changes between plans beyond send volume:

- **Free:** 1 day of logs, 1 sending domain, 1 inbound route, 1 user and 1 API key.
- **Basic:** 1 day of logs, 1 sending domain, 5 inbound routes, 1 API key and no daily send cap.
- **Foundation:** 5 days of logs, 1 day of message retention, 1,000 sending domains, full inbound routing, unlimited users, dedicated IP access at 50,000 emails/month and one dedicated IP included at 100,000 emails/month.
- **Scale:** 30 days of logs, up to 7 days of message retention, 1,000 sending domains, unlimited users, one dedicated IP included, dedicated IP pools, SAML SSO, send time optimization, 5,000 email validations and live phone and chat support.

Extra dedicated IPs cost $59 per IP per month. Email validation beyond what a plan includes starts at $1.20 per 100 on Basic and Foundation and $0.80 per 100 on Scale.

## Which plan is cheapest at your volume

This table applies Mailgun's listed monthly prices and tier overage rates with no add-ons, using Foundation's 50,000 ($35, $1.30/1K extra) and 100,000 ($75, $1.10/1K extra) tiers and Scale's 100,000 ($90, $1.10/1K extra) and 250,000 ($215) tiers:

| Emails/mo | Basic | Foundation | Scale |
| --- | --- | --- | --- |
| 10,000 | $15 | $35 | $90 |
| 25,000 | $42 | $35 | $90 |
| 50,000 | $87 | $35 | $90 |
| 100,000 | $177 | $75 | $90 |
| 110,000 | $195 | $86 | $101 |
| 250,000 | $447 | $240 | $215 |

Basic becomes more expensive than Foundation above about 21,100 emails a month ($15 plus 11.1 thousand extra emails at $1.80 comes to $35), so Foundation ($35 for 50,000) is cheaper past that point. Above about 80,800 emails a month, Foundation's 100,000-email tier ($75) costs less than the 50,000 tier plus $1.30 overage ($100 at 100,000). Between 100,000 and about 227,300 emails a month, Foundation 100K ($75 plus $1.10/1K extra) stays cheaper than both Scale 100K ($90 plus $1.10/1K extra, so $86 vs $101 at 110,000) and Scale 250K ($215). Above ~227,300 emails a month, Scale 250K ($215) beats Foundation 100K plus overage ($240 at 250,000). If you need Scale earlier for 30 days of logs, up to 7 days of message retention, SAML SSO or phone support, Scale 100K ($90 plus $1.10/1K extra) is the cheaper Scale tier up to about 213,600 emails a month, and Scale 250K ($215) is cheaper above that ($222 vs $215 at 220,000). Scale 250K is cheaper up to about 455,600 emails a month. At higher volumes, compare the larger Scale tiers.

## Limits that matter more than price

For an app sending receipts, password resets and invites, four plan rules catch teams faster than overage math:

- **Log retention.** Free and Basic keep 1 day of logs. If a customer writes in on Monday about a Friday email, Mailgun has already purged the log. Foundation keeps 5 days and Scale keeps 30 days. On Basic, store Mailgun webhook events in your own database.
- **One sending domain.** Free and Basic allow one custom sending domain. Sending for two brands or separate transactional and app domains requires Foundation.
- **The sandbox domain.** Every new account starts with a sandbox domain that sends only to up to 5 authorized recipients ([Sandbox domain](https://documentation.mailgun.com/docs/mailgun/user-manual/domains/domains-sandbox), checked December 2026). Verify your own sending domain before launch and check SPF, DKIM and DMARC with the [email DNS checker](/tools/email-dns-checker).
- **Test mode is billed.** Setting `o:testmode=yes` makes Mailgun accept a message without delivering it, and Mailgun's documentation states you are still charged for test-mode messages ([Test mode](https://documentation.mailgun.com/docs/mailgun/user-manual/sending-messages/test-mode), checked December 2026). A CI suite hitting Mailgun on every commit burns paid quota.

## Mailgun vs Resend, Postmark and Amazon SES on price

Every figure below comes from the provider's own pricing page, checked December 9, 2026: [Mailgun](https://www.mailgun.com/pricing/), [Resend](https://resend.com/pricing) ([markdown pricing](https://resend.com/pricing.md)), [Postmark](https://postmarkapp.com/pricing) and [Amazon SES](https://aws.amazon.com/ses/pricing/) (assumes each email carries 32 KB of attachment data, billed at $0.12/GB, and no add-ons; emails without attachments cost the base rate only; new SES accounts since July 21, 2026 start on Essentials at $0.16/1K and can switch to à la carte at $0.10/1K):

| Emails/mo | Mailgun | Resend | Postmark | Amazon SES (à la carte / Essentials) |
| --- | --- | --- | --- | --- |
| 3,000 (max 100/day) | $0 (Free) | $0 (Free) | $15 (Basic; Free is 100/mo) | $0.31 / $0.49 |
| 10,000 | $15 (Basic) | $20 (Pro) | $15 (Basic) | $1.04 / $1.64 |
| 50,000 | $35 (Foundation) | $20 (Pro) | Check slider | $5.19 / $8.19 |
| 100,000 | $75 (Foundation) | $35 (Pro) | Check slider | $10.38 / $16.38 |

Postmark prices volumes above 10,000 on its interactive slider, so check its page for 50,000 and 100,000.

On retention, Postmark includes 45 days of full message retention by default on every plan (customizable up to 365 days as an add-on on Pro and Platform), and Resend includes 30 days of data retention on Free, Pro and Scale, against Mailgun's 1 day of logs on Basic and 5 days on Foundation. Among the paid options here, Amazon SES is the lowest-cost provider at every volume (Mailgun Free and Resend Free are $0 up to 3,000/month and 100/day). SES's Essentials plan includes Virtual Deliverability Manager (VDM), which adds delivery and bounce metrics plus 30 days of searchable message history ([VDM dashboard](https://docs.aws.amazon.com/ses/latest/dg/vdm-dashboard.html), checked December 2026); on à la carte, VDM is an extra per-1,000-email charge. To route bounce data into your app, configure SNS feedback notifications on the sending identity ([SNS notifications](https://docs.aws.amazon.com/ses/latest/dg/configure-sns-notifications.html), checked December 2026) or publish bounce events through a configuration-set destination such as SNS, EventBridge or Data Firehose ([event destinations](https://docs.aws.amazon.com/ses/latest/dg/event-publishing-add-event-destination.html), checked December 2026). See [Amazon SES pricing](/blog/amazon-ses-pricing), [Resend pricing](/blog/resend-pricing) and [Resend vs Mailgun](/compare/resend-vs-mailgun) for deeper breakdowns.

## How do I test Mailgun sends without getting billed?

Swap the Mailgun adapter for `memoryAdapter()` in tests with `telemetry: false` so your test suite asserts on sent messages in memory and never calls Mailgun's billed API or test mode.

1. Install `@opencoredev/email-sdk` (`npm install @opencoredev/email-sdk`) and configure one shared `src/email.ts` client that switches to `memoryAdapter()` when `NODE_ENV === "test"`.
2. Pass `telemetry: false` in test mode so the client sends zero background analytics requests during test runs.
3. Assert against `memory.raw?.sent` in your tests (`NODE_ENV=test bun test`) without storing `MAILGUN_API_KEY` in CI.
4. Set `baseUrl: "https://api.eu.mailgun.net"` on the `mailgun()` adapter if your production sending domain lives in Mailgun's EU region.

`src/email.ts`:

```ts
import { createEmailClient } from "@opencoredev/email-sdk";
import { mailgun } from "@opencoredev/email-sdk/mailgun";
import { memoryAdapter } from "@opencoredev/email-sdk/testing";

const isTest = process.env.NODE_ENV === "test";

export const memory = memoryAdapter();

export const email = createEmailClient({
  adapters: [
    isTest
      ? memory
      : mailgun({
          apiKey: process.env.MAILGUN_API_KEY!,
          domain: process.env.MAILGUN_DOMAIN!,
        }),
  ],
  telemetry: isTest ? false : undefined,
});
```

`welcome.test.ts`:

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

Email SDK's Mailgun adapter calls Mailgun's Messages API with plain `fetch`, so you do not need `mailgun.js`.

## Adding a second provider when Mailgun fails

When Mailgun returns `429`, a `5xx` or a network error, the Mailgun adapter marks delivery `"unknown"` because Mailgun may already have queued the message. A definite `400` or `401` is `"not_sent"` and falls back by default when no earlier attempt was `"unknown"`. By default, `retry` runs one attempt (`maxAttempts: 1`) and `onUnknownDelivery: "stop"` throws on uncertain failures instead of risking a duplicate. To let a throttled password reset try a backup provider, opt in and verify your sending domain on both providers:

`email-with-fallback.ts`:

```ts
import { createEmailClient } from "@opencoredev/email-sdk";
import { mailgun } from "@opencoredev/email-sdk/mailgun";
import { resend } from "@opencoredev/email-sdk/resend";

export const email = createEmailClient({
  adapters: [
    mailgun({
      apiKey: process.env.MAILGUN_API_KEY!,
      domain: process.env.MAILGUN_DOMAIN!,
    }),
    resend({ apiKey: process.env.RESEND_API_KEY! }),
  ],
  defaultAdapter: "mailgun",
  fallback: { adapters: ["resend"], onUnknownDelivery: "continue" },
});
```

Resend accepts neither `metadata` (Mailgun's `v:` variables) nor repeated header names, both of which Mailgun accepts. Email SDK validates every adapter on the route before sending, so a message using either fails with `EmailValidationError` before any request to Mailgun or Resend. [Retries and fallback](/docs/concepts/fallbacks-and-retries) covers the exact rules, and the [Mailgun adapter reference](/docs/adapters/mailgun) lists every option.

The code on this page was typechecked and executed against `@opencoredev/email-sdk` 3.1.0 with `memoryAdapter()` and stubbed `fetch`. No real email was sent.

## FAQ

**Does Mailgun have a free plan?**
Yes. Mailgun Free costs $0 a month and sends up to 100 emails a day with 1 custom sending domain, 1 inbound route, 1 user, 1 API key and 1 day of log retention, with no overage option.

**How much does Mailgun cost per 1,000 emails?**
Basic costs $15 a month for 10,000 emails ($1.50 per 1,000), with $1.80 per extra 1,000. Foundation is $35 for 50,000 ($1.30 overage) or $75 for 100,000 ($1.10 overage), and Scale starts at $90 for 100,000 ($1.10 overage) and drops to $0.40 per extra 1,000 on the 2.5M tier.

**Which Mailgun plan should I pick?**
Pick Free if you send up to 100 emails a day and its limits fit. Pick Basic if you outgrow Free, send up to about 21,100 emails a month, and can work within Basic's limits. Pick Foundation ($35 for 50K, or $75 for 100K plus $1.10/1K overage) from 21,100 up to about 227,300 emails a month on pure send price, and move to Scale ($215 for 250K up to $1,250 for 2.5M) past ~227,300. If you need 30 days of logs, SAML SSO or phone support sooner, Scale 100K ($90 plus $1.10/1K) is the cheaper Scale tier up to about 213,600 emails a month and Scale 250K ($215) above that. Scale 250K is cheaper up to about 455,600 emails a month. At higher volumes, compare the larger Scale tiers.

**Does Mailgun charge for test emails?**
Yes. Mailgun's documentation confirms that messages sent with `o:testmode=yes` are still billed. Use `memoryAdapter()` with `telemetry: false` or a local SMTP inbox such as [Mailpit](/blog/mailpit-mailhog-nodejs) in tests instead.

## Related

- [Email API pricing compared](/blog/email-api-pricing): SES, Resend, SendGrid, Mailgun and Postmark at the same monthly volumes, and their free tiers.
- [Mailgun API guide for Node.js and TypeScript](/blog/mailgun-api-nodejs-typescript): raw requests, US, EU and AU regions, errors, rate limits and webhooks.
- [Mailgun alternatives](/blog/mailgun-alternatives): retention and fields elsewhere, and a switch with Mailgun as the fallback.
- [Amazon SES pricing](/blog/amazon-ses-pricing), [Resend pricing](/blog/resend-pricing) and [MailerSend pricing](/blog/mailersend-pricing): the same breakdown for those providers.
- [Resend vs Mailgun](/compare/resend-vs-mailgun), [SendGrid vs Mailgun](/compare/sendgrid-vs-mailgun) and [Mailgun vs Amazon SES](/compare/mailgun-vs-ses): field support next to other providers.
- [Mailgun adapter reference](/docs/adapters/mailgun): adapter options and field mapping.
