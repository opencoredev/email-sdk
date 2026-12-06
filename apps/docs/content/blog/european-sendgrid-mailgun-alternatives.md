---
title: "European Alternatives to SendGrid and Mailgun for Developers"
description: "European alternatives to SendGrid and Mailgun: Lettermint, Brevo, Scaleway and Lettr, plus Mailgun's EU region and SendGrid EU data residency, and how to switch."
seo:
  title: "European SendGrid and Mailgun Alternatives (EU Email APIs)"
type: blog
date: 2026-12-06
search:
  tags: ["SendGrid", "Mailgun", "EU", "Migration"]
---

Yes. Lettermint (Netherlands), Brevo (France), Scaleway Transactional Email (France) and Lettr are European email services with a sending API, and Email SDK has an adapter for each of them. Lettermint says it processes and stores email data only in the EU and has no US parent company. If you only need your message data kept in the EU, you may not have to leave at all: Mailgun's EU region and SendGrid's EU data residency both keep message data in Europe, with conditions covered below.

Start by deciding which of two requirements you have, because they lead to different answers. The comparison and the migration code come after that. The code keeps your old provider as a fallback during the switch, and it runs with the [Email SDK quickstart](/docs/getting-started/quickstart) install.

## Data in the EU, or a European company?

- **Data residency** is about where messages, logs and suppression lists are stored and processed. Mailgun's EU region and SendGrid's EU subusers are built for this, with limits: Twilio's FAQ says SendGrid stores EU data in the EU, but [some processing, such as retrieval, support requests and engineering troubleshooting, can happen outside it](https://www.twilio.com/docs/sendgrid/data-residency/faq). If you need EU-only processing, check each provider's terms and subprocessor list.
- **A European provider** is about which company holds your data and which country's law it answers to. Moving your data to an EU region doesn't change the company you signed with. Lettermint's own page argues that ["a provider owned or controlled from the US falls under the CLOUD Act, wherever its servers stand"](https://lettermint.co/european-email).

Which one you need is a question for your privacy policy, your customers' contracts or your DPO, not for a pricing page.

## European email APIs compared

Each "Data location" cell quotes or paraphrases the provider's own page, checked December 6, 2026. Free plans link to each provider's pricing page, checked December 4 to 6, 2026.

| Provider                                                         | Data location                                                     | Free plan                        |
| ---------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------- |
| [Lettermint](https://lettermint.co/european-email)               | Email data processed and stored only in the EU                    | [300 emails/month](https://lettermint.co/pricing) |
| [Brevo](https://www.brevo.com/)                                  | "Hosted in the EU"                                                | [300 emails/day after approval](https://www.brevo.com/pricing/) |
| [Scaleway](https://www.scaleway.com/en/transactional-email-tem/) | Regional API; Email SDK defaults to `fr-par` (Paris)              | [See Scaleway pricing](https://www.scaleway.com/en/pricing/managed-services/) |
| [Lettr](https://lettr.com/)                                      | "Account data stored in the EU"                                   | [3,000 emails/month](https://lettr.com/pricing/) |
| [Mailgun EU region](https://www.mailgun.com/about/regions/)      | Message data, events and backups stored in the EU; account global | [100 emails/day](https://www.mailgun.com/pricing/) |
| [SendGrid EU](https://www.twilio.com/docs/sendgrid/data-residency/faq) | EU subuser on a dedicated EU IP                              | [None](https://www.twilio.com/en-us/products/email-api/pricing); EU needs a dedicated IP (Pro or Premier) |

Disclosure: Lettermint and Lettr sponsor Email SDK.

**Lettermint** is [Lettermint B.V., based in the Netherlands](https://lettermint.co/european-email). It says it processes and stores email data only in the EU, keeps backups with a separate provider in Germany, and uses no Amazon, Google or Microsoft infrastructure. Paid plans start at [€10 a month for 10,000 emails](https://lettermint.co/pricing). Through Email SDK it takes CC, BCC, reply-to, headers, attachments, one tag and metadata, and it supports idempotency keys. Lettermint [schedules sends on its Growth and Pro plans](https://lettermint.co/docs/platform/emails/scheduling), but Email SDK's Lettermint adapter doesn't take `sendAt` yet.

**Brevo** is a Paris company ([Brevo SAS, Paris trade register](https://www.brevo.com/legal/termsofuse/)) whose site describes its platform as hosted in the EU. It has the largest free plan in this list (see [Brevo pricing](https://www.brevo.com/pricing/)), and it accepts every top-level message field Email SDK models, including scheduled sends. Three differences from SendGrid can break a migration: one reply-to address per message, the SDK sends `metadata` to Brevo as template `params`, which don't behave like SendGrid `custom_args`, and the Brevo adapter sends attachments as plain files, so inline images that rely on a content ID lose it.

**Scaleway Transactional Email** comes from a French cloud provider. Its API is region-scoped, and the [Scaleway adapter](/docs/adapters/scaleway) sends to `fr-par` unless you set `region`. It takes CC, BCC, reply-to, headers and attachments, but not tags, metadata or scheduled sends, so check your messages before you switch.

**Lettr** is built by [the team behind Topol and Ecomail](https://lettr.com/). It says account data is stored in the EU and processes personal data under GDPR with a data processing agreement. Through Email SDK it accepts every top-level message field the SDK models, including scheduled sends, with limits that can break a migration: one reply-to address, one tag, at most 10 custom headers, at most 50 recipients across to, CC and BCC, no recipient display names, and no inline attachments.

**Mailgun's EU region** keeps you on Mailgun. Per [Mailgun's regions page](https://www.mailgun.com/about/regions/), sending domains, messages, event logs, suppression lists, tags, statistics and IP addresses are hosted in the region you pick, while account data stays global. The region is set per domain, and EU domains answer only on `https://api.eu.mailgun.net`.

**SendGrid's EU data residency** needs three things, [per Twilio's FAQ](https://www.twilio.com/docs/sendgrid/data-residency/faq): a subuser designated for the EU, a dedicated EU IP, and the EU API endpoint `https://api.eu.sendgrid.com`. Shared-IP customers have to upgrade to a Pro or Premier package to use it.

For every field on every adapter, see [Email SDK field support](/docs/adapters/field-support). For prices at your volume, compare [Email API pricing](/blog/email-api-pricing), and see [SendGrid alternatives](/blog/sendgrid-alternatives) and [Mailgun alternatives](/blog/mailgun-alternatives) for providers outside Europe.

## How do I switch from SendGrid or Mailgun to a European provider?

The example moves from Mailgun's EU region to Lettermint. From SendGrid the steps are the same, but change the code in every place that names Mailgun: register `sendgrid({ apiKey, baseUrl: "https://api.eu.sendgrid.com" })` instead of `mailgun(...)` (keep the default `baseUrl` if you don't use an EU subuser), and replace `"mailgun"` with `"sendgrid"` in `adapterNames`, the `EMAIL_PRIMARY` default and the fallback list. The client throws at startup if a default or fallback names an adapter that isn't registered.

1. **Verify your domain at the new provider.** Publish the DNS records Lettermint gives you, and leave the old provider's records in place while it can still send.
2. **Move your suppressions.** Export bounces and complaints from the old provider and import them, so your first sends skip addresses it already knew were bad.
3. **Keep the fallback in Europe.** If EU residency is the reason for the move, a US fallback would undo it. Here the fallback is Mailgun's EU endpoint.
4. **Deploy with the old provider still primary.** `EMAIL_PRIMARY` defaults to `mailgun`. Set it to `lettermint` in one environment, watch the logs for a few days, then roll it out. To roll back, set it to `mailgun` again.
5. **Remove the old adapter** once the new provider has handled a full week of real traffic: drop it from `adapters`, set `defaultAdapter: "lettermint"`, and remove the `fallback` option, or point it at another EU provider you register.

Before any request leaves your server, the client checks the message against every adapter in its route, including the fallback. A message with `sendAt` fails with `EmailValidationError` here, because the SDK's Lettermint adapter doesn't take `sendAt`. Run your real messages through `email.validate()` in a test before you deploy.

A fallback isn't free of risk. If a provider returns a 5xx or times out, it may already have accepted the message, so the SDK marks the delivery as unknown and doesn't try the fallback by default. A definite rejection, such as a 401 for a bad token, does fall back. The [fallback guide](/docs/concepts/fallbacks-and-retries) explains when to turn on `onUnknownDelivery: "continue"`.

Install the SDK:

```bash
npm install @opencoredev/email-sdk
```

`src/email.ts`:

```ts
import { createEmailClient } from "@opencoredev/email-sdk";
import { lettermint } from "@opencoredev/email-sdk/lettermint";
import { mailgun } from "@opencoredev/email-sdk/mailgun";

const adapterNames = ["lettermint", "mailgun"] as const;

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
    lettermint({ apiToken: requireEnv("LETTERMINT_API_TOKEN") }),
    mailgun({
      apiKey: requireEnv("MAILGUN_API_KEY"),
      domain: requireEnv("MAILGUN_DOMAIN"),
      baseUrl: "https://api.eu.mailgun.net",
    }),
  ],
  defaultAdapter: parsePrimary(process.env.EMAIL_PRIMARY),
  fallback: { adapters: ["lettermint", "mailgun"] },
});
```

The fallback list names both adapters. The SDK skips whichever one is primary, so the other one is the backup in either direction.

`src/email.test.ts` checks the route against fake provider responses with `bun test`, so no real email is sent:

```ts
import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { EmailRouteError, EmailValidationError } from "@opencoredev/email-sdk";

const testEnv = {
  LETTERMINT_API_TOKEN: "lm_test",
  MAILGUN_API_KEY: "key-test",
  MAILGUN_DOMAIN: "mg.acme.eu",
  EMAIL_PRIMARY: "lettermint",
};

const savedEnv = Object.fromEntries(Object.keys(testEnv).map((key) => [key, process.env[key]]));
const realFetch = globalThis.fetch;
const calls: string[] = [];
let lettermintStatus = 200;

function fakeProviders(input: RequestInfo | URL): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : String(input));

  calls.push(url.host);

  if (url.host === "api.lettermint.co") {
    return Promise.resolve(
      lettermintStatus === 200
        ? Response.json({ message_id: "lm_1", status: "pending" }, { status: 202 })
        : Response.json({ message: "error" }, { status: lettermintStatus }),
    );
  }

  if (url.host === "api.eu.mailgun.net") {
    return Promise.resolve(Response.json({ id: "<mg_1@mg.acme.eu>", message: "Queued. Thank you." }));
  }

  return Promise.reject(new Error(`Unexpected request to ${url}`));
}

let client: typeof import("./email");

const message = {
  from: "Acme <hello@mg.acme.eu>",
  to: "ada@example.com",
  subject: "Your Acme sign-in link",
  text: "https://acme.eu/login/abc",
};

beforeAll(async () => {
  Object.assign(process.env, testEnv);
  globalThis.fetch = Object.assign(fakeProviders, { preconnect: realFetch.preconnect });
  client = await import("./email");
});

afterEach(() => {
  calls.length = 0;
  lettermintStatus = 200;
});

afterAll(() => {
  globalThis.fetch = realFetch;

  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("SendGrid or Mailgun to Lettermint, with Mailgun EU as the fallback", () => {
  test("sends through Lettermint when it accepts the message", async () => {
    const result = await client.email.send(message);

    expect(result.adapter).toBe("lettermint");
    expect(calls).toEqual(["api.lettermint.co"]);
  });

  test("falls back to Mailgun EU when Lettermint rejects the request with a 401", async () => {
    lettermintStatus = 401;

    const result = await client.email.send(message);

    expect(result.adapter).toBe("mailgun");
    expect(calls).toEqual(["api.lettermint.co", "api.eu.mailgun.net"]);
  });

  test("stops instead of failing over when Lettermint returns a 503", async () => {
    lettermintStatus = 503;

    const failure = await client.email.send(message).catch((error) => error);

    expect(failure).toBeInstanceOf(EmailRouteError);
    expect(calls).not.toContain("api.eu.mailgun.net");
  });

  test("rejects a scheduled send before any request, because the Lettermint adapter has no sendAt", async () => {
    const failure = await client.email
      .send({ ...message, sendAt: new Date(Date.now() + 3_600_000) })
      .catch((error) => error);

    expect(failure).toBeInstanceOf(EmailValidationError);
    expect(calls).toEqual([]);
  });
});
```

The four tests pass on `@opencoredev/email-sdk` 3.1.0 with Bun 1.4, and both files type-check with `tsc --strict`.

## FAQ

### Is Mailgun's EU region enough for GDPR?

GDPR doesn't require EU hosting by itself, and Mailgun's EU region keeps message data, event logs and suppression lists in the EU. Your account data stays global, and Mailgun remains the company you contract with. If your customers ask for a European provider rather than European storage, the region doesn't answer that.

### Can I keep SendGrid and send from the EU?

Yes, with an EU subuser, a dedicated EU IP and `https://api.eu.sendgrid.com`. Twilio says shared-IP customers need a Pro or Premier package for it, and EU subusers can't use Marketing, Activity, Validation or Geostats.

### Which European provider is closest to SendGrid?

By message fields, Brevo and Lettr: through Email SDK both accept every top-level field the SDK models, including scheduled sends, but each has the limits listed above, so check inline images, tags, headers and reply-to before you switch. The SDK's Lettermint adapter doesn't take scheduled sends, and its Scaleway adapter doesn't take tags, metadata or scheduled sends. Of these four, only Lettermint supports idempotency keys through the SDK.

Related: [Lettermint adapter](/docs/adapters/lettermint), [Brevo adapter](/docs/adapters/brevo), [Lettr adapter](/docs/adapters/lettr), [Mailgun adapter](/docs/adapters/mailgun), [SendGrid adapter](/docs/adapters/sendgrid).
