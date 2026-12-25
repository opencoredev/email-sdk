// Relative imports (not "@/..."): vite.config.ts imports this module at config
// time to prerender the compare routes, where tsconfig path aliases don't resolve.
import fieldSupport from "./field-support.generated.json" with { type: "json" };
import { type Provider, providers } from "./providers";

export const messageFields = [
  "cc",
  "bcc",
  "replyTo",
  "headers",
  "attachments",
  "tags",
  "metadata",
  "sendAt",
] as const;

export type MessageField = (typeof messageFields)[number];

export const messageFieldLabels: Record<MessageField, string> = {
  cc: "CC recipients",
  bcc: "BCC recipients",
  replyTo: "Reply-To address",
  headers: "Custom headers",
  attachments: "Attachments",
  tags: "Tags",
  metadata: "Metadata",
  sendAt: "Scheduled sending (sendAt)",
};

export type ProviderKey = keyof typeof fieldSupport;

export function getFieldSupport(key: ProviderKey): Partial<Record<MessageField, boolean>> {
  return fieldSupport[key];
}

export function getProvider(key: ProviderKey): Provider {
  const provider = providers.find((entry) => entry.key === key);

  if (!provider) throw new Error(`Unknown provider key: ${key}`);

  return provider;
}

/**
 * Fields that are lost when failing over from `from` to `to` — exactly what
 * assertSupportedMessageFields rejects on the fallback adapter. This is the
 * SDK's own compatibility data, surfaced for comparison pages.
 */
export function getFallbackGaps(from: ProviderKey, to: ProviderKey): MessageField[] {
  const fromSupport = getFieldSupport(from);
  const toSupport = getFieldSupport(to);

  return messageFields.filter((field) => fromSupport[field] && !toSupport[field]);
}

export type ComparePair = {
  slug: string;
  a: ProviderKey;
  b: ProviderKey;
  /**
   * Hand-written, pair-specific intro (>=120 words). Never templated — this is
   * what keeps the pages from being thin programmatic content.
   */
  intro: string;
  /** Date this pair's own content last changed; the published date is comparePairLastmod(). */
  lastmod: string;
  /**
   * Search copy for pairs that already rank, written to the queries people type
   * ("resend vs mailgun", "should i use resend or loops?"). Without it the page
   * uses the shared template title and description.
   */
  search?: CompareSearchCopy;
};

export type CompareSearchCopy = {
  /** Full <title>, without the site name suffix. Keep it under about 60 characters. */
  title: string;
  /** Meta description, under about 160 characters. */
  description: string;
  /** Answer-first verdict shown under the H1, in the .md mirror, and as the first FAQ answer. */
  verdict: string;
};

/**
 * Floor for every pair's published modification date: bump when shared compare
 * page dependencies change (renderer, field matrix, FAQ data, config snippets),
 * since those change every pair's rendered output without touching its entry.
 */
export const compareRenderLastmod = "2026-12-10";

/** Published modification date for a compare page: its own edit or the latest shared-render change, whichever is newer. */
export function comparePairLastmod(pair: ComparePair): string {
  return pair.lastmod > compareRenderLastmod ? pair.lastmod : compareRenderLastmod;
}

export const comparePairs: ComparePair[] = [
  {
    slug: "resend-vs-postmark",
    a: "resend",
    b: "postmark",
    lastmod: "2026-12-01",
    search: {
      title: "Resend vs Postmark: Which Transactional Email API?",
      description:
        "Resend vs Postmark: a short verdict, field support, the fields only one provider supports, and how to run both from one Node.js client.",
      verdict:
        "Pick Postmark for transactional mail on its own message stream, 45 days of message history and per-message metadata. Pick Resend for a modern API with React Email templates, scheduled sending and native idempotency keys: a retry that reuses the same key within 24 hours doesn't send twice. Email SDK's field checks pass a Resend-to-Postmark fallback for messages with no sendAt and at most one tag (Postmark accepts one), and Postmark-to-Resend for messages without metadata or repeated header names. Falling back when delivery is unknown also needs onUnknownDelivery: \"continue\", which can send a duplicate.",
    },
    intro:
      "In Email SDK's message model, Resend and Postmark both support CC, BCC, reply-to, custom headers, attachments and tags, though only Postmark accepts a header name repeated. The differences sit in a few fields. Resend takes sendAt for scheduled sending and more than one tag, and the Resend adapter passes your idempotency key as Resend's Idempotency-Key header. Postmark takes per-message metadata but only one tag, and its adapter has no sendAt. So pick Resend when you schedule sends or tag messages in several dimensions, and Postmark when you attach metadata to each message. When both are on the same fallback route, every message has to fit both providers, and the client checks that before the first call. Fallback is decided only after the first provider's retries finish; [Fall back from Resend to Postmark](/docs/concepts/fallbacks-and-retries#fall-back-from-resend-to-postmark) covers the setup and when a failed send moves to the backup.",
  },
  {
    slug: "resend-vs-sendgrid",
    a: "resend",
    b: "sendgrid",
    lastmod: "2026-12-11",
    search: {
      title: "Resend vs SendGrid: Which Transactional Email API?",
      description:
        "Resend vs SendGrid compared (Dec 2026): free tier vs 60-day trial, field support, idempotency, 30-day vs 72-hour scheduling, and one TypeScript SDK for both.",
      verdict:
        "Pick Resend for a permanent 3,000/month free plan (100/day), React Email templates, 30-day scheduling, 30 days of data retention and native idempotency keys (24-hour dedup). Pick SendGrid for subusers, dedicated IP management, Marketing Campaigns in the same account, or per-message metadata (custom_args), accepting no permanent free plan (60-day trial at 100/day). On Email SDK's normalized message fields, SendGrid supports metadata and Resend does not, so a SendGrid-to-Resend fallback fails validation on messages with metadata. SendGrid has no provider-side idempotency (idempotency: \"none\"), so a send with idempotencyKey on a route that includes SendGrid fails with EmailValidationError unless you pass idempotency: \"best-effort\". The SendGrid adapter also drops tag names to send values as categories and does not enforce SendGrid's 10-category or 72-hour send_at caps locally. Falling back when delivery is unknown requires onUnknownDelivery: \"continue\", which can send a duplicate.",
    },
    intro:
      "Resend and Twilio SendGrid cost almost the same at 50,000 and 100,000 emails a month ($20 vs $19.95 and $35 vs $34.95; checked December 2026 on [resend.com/pricing](https://resend.com/pricing) and [Twilio SendGrid pricing](https://www.twilio.com/en-us/products/email-api/pricing), with full breakdowns in our [Resend Free, Pro and Scale tiers](/blog/resend-pricing) and [SendGrid plan and overage breakdown](/blog/sendgrid-pricing) guides and all 27 providers in the [interactive 27-provider pricing table](/docs/adapters/pricing)), so the choice comes down to free tiers, retention, and API limits. Resend (an [Email SDK sponsor](/#landing-sponsors-heading)) keeps a permanent free plan at 3,000 emails a month (100 a day), includes 30 days of data retention across Free, Pro and Scale, pairs with React Email templates, schedules sends up to 30 days ahead ([Resend scheduling](https://resend.com/docs/dashboard/emails/schedule-email)), and forwards `idempotencyKey` as its `Idempotency-Key` header with a 24-hour window ([Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys)). SendGrid retired its permanent free tier in May 2025 ([SendGrid changelog](https://www.twilio.com/en-us/changelog/sendgrid-free-plan)) in favor of a 60-day trial at 100 emails a day, keeps 3 days of email activity on Essentials (7 days on Pro), caps `send_at` scheduling at 72 hours ([Twilio Mail Send API](https://www.twilio.com/docs/sendgrid/api-reference/mail-send/mail-send)), and adds subusers, dedicated IPs, email validations, and Marketing Campaigns in one Twilio account. On Email SDK's normalized message fields, SendGrid supports per-message `metadata` (`custom_args`) while Resend does not. Moving a message from Resend to SendGrid still has adapter and API differences: SendGrid discards tag names and forwards tag values as `categories` (Twilio caps requests at 10 per email, [SendGrid categories](https://www.twilio.com/docs/sendgrid/glossary/categories), which the SDK does not enforce locally), has no provider-side idempotency (`idempotency: \"none\"`, so a send with `idempotencyKey` on any route containing SendGrid fails with `EmailValidationError` unless you pass `idempotency: \"best-effort\"`), and rejects `sendAt` timestamps more than 72 hours out at Twilio's API.",
  },
  {
    slug: "resend-vs-ses",
    a: "resend",
    b: "ses",
    lastmod: "2026-11-23",
    search: {
      title: "Resend vs Amazon SES: Managed API or AWS Infrastructure?",
      description:
        "Resend vs Amazon SES for transactional email: SES is cheaper per message on AWS, Resend is a managed product. Verdict, field support and code for both.",
      verdict:
        "Pick Amazon SES if you already run on AWS, want the lowest unit cost, and will manage sending reputation and bounces yourself. Pick Resend for a managed product with a clean dashboard and React Email templates. Resend supports scheduled sending and SES doesn't, so Email SDK rejects a fallback to SES for messages that set sendAt.",
    },
    intro:
      "Amazon SES is the cheapest way to send email at scale — fractions of a cent per message — and it sits inside the AWS ecosystem you may already run on, with IAM auth, CloudWatch metrics, and regional endpoints. The trade-off is that SES is infrastructure, not a product: you manage your own sending reputation, configuration sets, and bounce handling, and the console is unmistakably AWS. Resend is a managed product with opinionated defaults, a clean dashboard, and React Email support, priced per-message at a premium over raw SES. In the unified message model the gap is scheduling and structured data: Resend supports sendAt natively while SES has no scheduled-send API, and neither exposes per-message metadata, so both lean on tags for categorization.",
  },
  {
    slug: "resend-vs-mailgun",
    a: "resend",
    b: "mailgun",
    lastmod: "2026-11-27",
    search: {
      title: "Resend vs Mailgun: Which Email API Is Better for Developers?",
      description:
        "Resend vs Mailgun for developers: when Resend's simple API and React Email win, when Mailgun's metadata and inbound Routes matter. Fields and code compared.",
      verdict:
        'Pick Resend for a small, modern outbound API with React Email templates and a fast first send. Pick Mailgun when you need per-message metadata or its mature routing and inbound parsing. Both support CC, BCC, custom headers, attachments, tags and scheduled sending, so Email SDK\'s field checks pass a Resend-to-Mailgun fallback for any message, and Mailgun-to-Resend for messages without metadata or repeated header names. Falling back after a failed request also needs onUnknownDelivery: "continue", which can send a duplicate.',
    },
    intro:
      "Mailgun was one of the original developer email APIs and it still shows: flexible routing, inbound parsing, EU and US regions, and a message API that supports everything in the unified shape — CC, BCC, headers, attachments, tags, metadata, and scheduled delivery. It is a strong pick when you need inbound mail or regional data residency alongside outbound sends. Resend is younger and more focused: outbound transactional email with a polished developer experience, React Email templates, and a simpler pricing page, but no per-message metadata field. If your application round-trips structured data on every message, Mailgun's metadata support matters; if your priority is shipping the first send this afternoon, Resend's onboarding is hard to beat, and the SDK keeps a later migration to a single-line change.",
  },
  {
    slug: "resend-vs-loops",
    a: "resend",
    b: "loops",
    lastmod: "2026-12-13",
    search: {
      title: "Resend vs Loops: Which Transactional Email API Fits Your App?",
      description:
        "Resend or Loops? Resend sends email built in code or from a template, with CC, BCC, headers and scheduling. Loops sends a published template. Fields compared.",
      verdict:
        "Use Resend if you send content built in code or from a template and need CC, BCC, custom headers, tags or scheduled sending on each request. Use Loops if every transactional email can be a published Loops template: its API sends that template to one recipient with data variables, plus attachments once Loops support turns them on for your account. The request itself has no CC, BCC, header, tag or scheduling fields, though a template can fill its own CC, BCC and Reply-To from data variables.",
    },
    intro:
      "Resend and Loops both target modern SaaS teams but solve different problems. Resend is a transactional email API in the classic sense: you construct a message (recipients, subject, HTML, attachments) and it delivers it, with scheduling, tags, and custom headers. Loops is an email platform for product companies where transactional sends are one feature next to marketing loops and audience management; its transactional API is intentionally minimal and template-driven, so the unified message shape maps onto a much smaller surface: no CC or BCC fields, no custom headers, no tags, and no scheduled sending, though it does carry per-message metadata (data variables) and attachments (which Loops support must enable first). A Loops template can still set CC, BCC and Reply-To from data variables, so those addresses live in the template, not in your send call ([Loops transactional API](https://loops.so/docs/api-reference/send-transactional-email), checked December 2026). Pick Loops when every transactional email can be a published Loops template; pick Resend when you want to send content built in code, with an optional template, through a full-fidelity send API. A fallback to Loops sends its configured template, with the original subject and body passed only as data variables, so the template decides what the recipient sees.",
  },
  {
    slug: "resend-vs-mailersend",
    a: "resend",
    b: "mailersend",
    lastmod: "2026-11-22",
    intro:
      "MailerSend is the transactional arm of the MailerLite family, and it inherits that lineage: a generous free tier, a template gallery with a drag-and-drop editor, and team-friendly features like domain-level permissions that appeal to mixed marketing-and-engineering orgs. Its API covers the full common surface — CC, BCC, reply-to, headers, attachments, tags, and scheduled sending — making it structurally one of the closest matches to Resend in the SDK's capability matrix; neither exposes per-message metadata. Resend differentiates on developer experience instead: React Email integration, a minimal API, and fast domain verification. Costs diverge with volume and features, so the practical decision is usually whether you want MailerSend's built-in template tooling or prefer owning templates in code with Resend and React Email.",
  },
  {
    slug: "resend-vs-mailtrap",
    a: "resend",
    b: "mailtrap",
    lastmod: "2026-11-01",
    intro:
      "Mailtrap grew up as an email testing product: its Email Sandbox is a fake SMTP server that captures outgoing mail in dev, staging, and QA so nothing reaches real inboxes, and its Email Sending API handles production delivery from the same account. Resend skips the sandbox story and focuses on a polished transactional API with fast onboarding and React Email templates. In the unified message shape the two trade exactly one field each way: Mailtrap carries per-message metadata (sent as custom_variables) and Resend does not, while Resend supports native scheduled sending and Mailtrap has none. Two Mailtrap edges matter when it sits behind another adapter: a message may carry at most one tag, which Mailtrap stores as its category, and at most one replyTo, and the SDK rejects a second of either before any request. With Email SDK the swap is a one-line adapter change, so testing on Mailtrap's sandbox and sending through either provider can share the same send call.",
  },
  {
    slug: "postmark-vs-sendgrid",
    a: "postmark",
    b: "sendgrid",
    lastmod: "2026-11-26",
    search: {
      title: "Postmark vs SendGrid: Which Transactional Email API?",
      description:
        "Postmark vs SendGrid (Twilio SendGrid) for transactional email: a short verdict, side-by-side field support, and one TypeScript send call for either API.",
      verdict:
        'Pick Postmark if you send transactional email only and want fast delivery, 45 days of message history and simple volume pricing. Pick SendGrid if marketing campaigns, subusers and dedicated IPs should share an account with your transactional email, or if you need scheduled sending, which Postmark lacks. Email SDK\'s field checks pass a Postmark-to-SendGrid fallback for messages without repeated header names, and SendGrid-to-Postmark for messages with no sendAt and at most one tag (Postmark accepts one). Falling back when delivery is unknown also needs onUnknownDelivery: "continue", which can send a duplicate.',
    },
    intro:
      "Postmark and SendGrid are the classic head-to-head of transactional email. Postmark's pitch is focus: transactional mail only (broadcasts live on a separate stream), consistently fast inbox delivery, 45 days of full-content message history, and pricing that is simple if never the cheapest. SendGrid's pitch is breadth: one platform for transactional and marketing email, dedicated IP options, subusers for multi-tenant setups, and an API that has accumulated every feature over fifteen years — including native scheduled sending, which Postmark lacks. Both support CC, BCC, reply-to, custom headers, attachments, tags, and per-message metadata in the unified message shape, so switching between them with the SDK is nearly lossless; only scheduled sends need a migration plan when moving from SendGrid to Postmark, and the SDK's field checks will flag exactly that.",
  },
  {
    slug: "postmark-vs-mailgun",
    a: "postmark",
    b: "mailgun",
    lastmod: "2026-11-27",
    search: {
      title: "Postmark vs Mailgun: Which Transactional Email API to Pick?",
      description:
        "Postmark vs Mailgun: when Postmark's message streams and default 45-day history win, when Mailgun's Routes, EU region and scheduling matter. Code included.",
      verdict:
        'Pick Postmark for transactional-only mail with separate message streams and 45 days of message history. Pick Mailgun for inbound routing, EU region hosting, scheduled sending and native batch personalization. Both support metadata and repeated header names, so Email SDK\'s field checks pass a Postmark-to-Mailgun fallback for any message, and Mailgun-to-Postmark for messages with no sendAt and at most one tag (Postmark accepts one). Falling back when delivery is unknown also needs onUnknownDelivery: "continue", which can send a duplicate.',
    },
    intro:
      "Postmark and Mailgun both come from the developer-tools generation of email providers, but they optimize for different things. Postmark optimizes for deliverability and clarity: separate transactional and broadcast message streams, aggressive list hygiene, detailed delivery events, and a UI your support team can actually use. Mailgun optimizes for flexibility: powerful routing and inbound parsing, EU region hosting for data residency, send-time optimization, and native scheduled delivery — the one field in the unified message shape Postmark doesn't support. Both carry CC, BCC, reply-to, headers, attachments, tags, and metadata, so the SDK can fail over between them for most messages. Teams typically choose Postmark for critical low-volume transactional mail and Mailgun when inbound processing or EU residency is a requirement — or run both, with one as the fallback route.",
  },
  {
    slug: "postmark-vs-ses",
    a: "postmark",
    b: "ses",
    lastmod: "2026-11-26",
    search: {
      title: "Postmark vs Amazon SES: Managed Email or Raw AWS?",
      description:
        "Postmark vs Amazon SES (AWS SES) for transactional email: a managed service against raw AWS sending. A short verdict, field support and code for both.",
      verdict:
        "Pick Postmark if you want deliverability, message history and support handled for you and accept a higher price per message. Pick Amazon SES if you run on AWS, want the lowest unit cost, and will manage sending reputation and bounces yourself. Neither supports scheduled sending. Postmark supports per-message metadata and SES doesn't, so Email SDK's field checks pass an SES-to-Postmark fallback for messages with at most one tag (Postmark accepts one) and reject Postmark-to-SES for messages with metadata. Falling back when delivery is unknown also needs onUnknownDelivery: \"continue\", which can send a duplicate.",
    },
    intro:
      "Postmark and Amazon SES sit at opposite ends of the managed-vs-infrastructure spectrum. Postmark is a premium managed service: you pay per message for excellent deliverability out of the box, human support, and a dashboard with full message history — a strong default for teams that want transactional email to be someone else's operational problem. SES is a raw sending engine priced near cost; deliverability is largely yours to manage through dedicated IPs, configuration sets, and bounce processing, which rewards teams with the volume to justify the effort. In the unified message model Postmark's structured metadata has no SES equivalent, while neither offers native scheduled sending. The SDK's fail-fast checks flag metadata before a Postmark-to-SES fallback silently drops it, so the cost gap can be exploited without losing data integrity.",
  },
  {
    slug: "sendgrid-vs-mailgun",
    a: "sendgrid",
    b: "mailgun",
    lastmod: "2026-11-16",
    search: {
      title: "SendGrid vs Mailgun: Which Email API to Choose?",
      description:
        "SendGrid vs Mailgun for developers: a short verdict, side-by-side message field support, and one TypeScript send call that works with either API.",
      verdict:
        'Pick SendGrid if marketing campaigns, subusers and IP management should live in the same account as your transactional email. Pick Mailgun for inbound routing and parsing, EU region hosting and developer-friendly logs. Both support every message field Email SDK models, including metadata and scheduled sending, so its field checks pass a SendGrid-to-Mailgun fallback for any message, and Mailgun-to-SendGrid for messages without repeated header names. Falling back when delivery is unknown also needs onUnknownDelivery: "continue", which can send a duplicate.',
    },
    intro:
      "SendGrid and Mailgun are the two heavyweight generalists of email infrastructure, and on the unified message shape they are actually identical: both support every field the SDK models (CC, BCC, reply-to, custom headers, attachments, tags, metadata, and scheduled sending), so either can serve as the other's fallback. The one edge is repeated header names, which Mailgun accepts and SendGrid rejects. The decision therefore comes down to the platforms around the API. SendGrid brings Twilio-scale infrastructure, marketing campaigns in the same account, subusers, and granular IP management. Mailgun counters with stronger inbound mail processing, straightforward EU data residency, message retention options, and a reputation for developer-friendly logs and webhooks. Pricing at low volume is comparable; at high volume both reward negotiation, so benchmark real traffic, ideally through the SDK, where swapping the adapter is one line, before committing either way.",
  },
  {
    slug: "sendgrid-vs-ses",
    a: "sendgrid",
    b: "ses",
    lastmod: "2026-11-27",
    search: {
      title: "SendGrid vs AWS SES: Which Email Service Should You Use?",
      description:
        "SendGrid vs AWS SES: SES costs less per email at comparable volumes; SendGrid adds a dynamic template editor. Field support, fallback and code compared.",
      verdict:
        "Pick Amazon SES if you are on AWS and want the lowest cost per message, and can handle deliverability yourself. Pick SendGrid if you want templates, analytics and marketing email bundled in one product and accept a higher per-message price. SendGrid supports per-message metadata and scheduled sending and SES supports neither, so a SendGrid-to-SES fallback only works for messages that skip both.",
    },
    intro:
      "SendGrid versus Amazon SES is usually a cost-versus-convenience decision. SES wins on raw price by an order of magnitude and integrates natively with IAM, CloudWatch, and the rest of AWS — if your infrastructure already lives there, sending through SES keeps billing and auth in one place. What SES does not give you is a product: no template marketing tools, minimal UI, and deliverability management is your job. SendGrid charges more per message but bundles IP management, marketing email, template editing, and analytics into one platform. In the message model SendGrid supports per-message metadata and native scheduled sending; SES supports neither, so the SDK's field-support checks matter when SES is your fallback — tags are the only categorization that survives the hop.",
  },
  {
    slug: "sendgrid-vs-brevo",
    a: "sendgrid",
    b: "brevo",
    lastmod: "2026-12-13",
    search: {
      title: "SendGrid vs Brevo: Pricing, EU Hosting & Email API",
      description:
        "SendGrid vs Brevo compared (Dec 2026): 60-day trial vs 300/day free plan, EU hosting, message fields, adapter limits, and one TypeScript SDK for both.",
      verdict:
        "Pick Brevo for a permanent 300 emails/day free plan (after sending approval), EU-hosted infrastructure from a Paris company, and transactional plus marketing email on one Starter plan (from $9/month for 5,000 emails, checked December 2026). Pick SendGrid for subusers, webhook-visible custom_args metadata, Email SDK's native personalized batching (up to 1,000 recipients per request, whereas the Brevo adapter expands personalized sends into individual requests even though Brevo's own API supports messageVersions batches), or separate Marketing Campaigns inside a Twilio account, accepting no permanent free plan (60-day trial at 100/day, Essentials from $19.95/month for 50,000 emails). Both support all eight normalized message fields in Email SDK, so normalized field checks pass in either direction, though Brevo accepts only one replyTo address, neither supports repeated header names, both discard tag names and report idempotency: \"none\" (Email SDK 4.0.0 rejects a send with idempotencyKey on either unless you pass idempotency: \"best-effort\"), and Brevo maps metadata to template params rather than webhook custom_args. Falling back when delivery is unknown requires onUnknownDelivery: \"continue\", which can send a duplicate.",
    },
    intro:
      "Twilio SendGrid and Brevo (formerly Sendinblue) cover similar transactional API capabilities, so the choice usually comes down to pricing, free tiers, and EU hosting. SendGrid retired its permanent free Email API plan in May 2025 ([SendGrid changelog](https://www.twilio.com/en-us/changelog/sendgrid-free-plan)) and starts new accounts on a 60-day trial at 100 emails a day, with paid Email API plans from $19.95 a month for Essentials 50K ($34.95 for 100K, Pro from $89.95; checked December 2026 on [Twilio SendGrid pricing](https://www.twilio.com/en-us/products/email-api/pricing) and broken down in our [SendGrid pricing guide](/blog/sendgrid-pricing)). SendGrid Marketing Campaigns is priced as a separate Twilio product rather than bundled into Email API plans, while Pro adds subusers, dedicated IPs, and 7-day activity history (3 days on Essentials). Brevo is a Paris company ([Brevo SAS](https://www.brevo.com/legal/termsofuse/)) that describes its platform as hosted in the EU, keeps a permanent free tier of up to 300 emails a day once sending is approved, and puts transactional and marketing email on the same Starter plan from $9 a month for 5,000 emails (Standard from $18; SMS credits sold separately; checked December 2026 on [Brevo pricing](https://www.brevo.com/pricing/) and compared across 27 providers in the [interactive pricing table](/docs/adapters/pricing)). Both cap scheduled sends at 72 hours ([Twilio Mail Send API](https://www.twilio.com/docs/sendgrid/api-reference/mail-send/mail-send) and [Brevo scheduling](https://developers.brevo.com/docs/schedule-batch-sendings)). On Email SDK's normalized message fields both support CC, BCC, reply-to, headers, attachments, tags, metadata, and sendAt, but adapter limits and mapping still matter: Brevo accepts one replyTo address, sends attachments as plain files (no inline contentId), expands personalized sends into individual requests rather than one native batch, and sends metadata as Brevo template params rather than SendGrid's webhook-visible custom_args (use the X-Mailin-custom header for Brevo webhook correlation). Neither adapter supports repeated header names, both discard tag names to forward tag values only, and both report idempotency: \"none\" (Email SDK 4.0.0 rejects a send with idempotencyKey on either unless you pass idempotency: \"best-effort\").",
  },
  {
    slug: "mailgun-vs-ses",
    a: "mailgun",
    b: "ses",
    lastmod: "2026-11-23",
    search: {
      title: "Mailgun vs Amazon SES: Price, Features and Fallback",
      description:
        "Mailgun vs Amazon SES: lowest unit price against an included operations layer. A short verdict, message field support, and code for both via one SDK.",
      verdict:
        "Pick Amazon SES for the lowest unit price if you can run deliverability yourself. Pick Mailgun if you want inbound routing, EU region hosting, searchable logs and send-time optimization included. Mailgun supports per-message metadata and scheduled sending and SES supports neither, so Email SDK rejects a Mailgun-to-SES fallback for messages that use them.",
    },
    intro:
      "Mailgun and Amazon SES both court high-volume senders, but with different bargains. SES offers the lowest unit price in the industry and rock-solid infrastructure, in exchange for doing your own deliverability work: warming IPs, processing bounces via SNS, and living without much of a UI. Mailgun costs more per message but includes the operational layer — send-time optimization, inbound routing and parsing, EU region hosting, searchable logs, and human support tiers. The unified message shape exposes a real functional gap too: Mailgun supports per-message metadata and native scheduled delivery while SES supports neither, so a Mailgun-to-SES fallback drops both fields and the SDK will fail fast rather than lose them silently. Teams often start on Mailgun and graduate to SES when volume justifies the operational investment.",
  },
  {
    slug: "brevo-vs-mailersend",
    a: "brevo",
    b: "mailersend",
    lastmod: "2026-11-22",
    search: {
      title: "Brevo vs MailerSend: Transactional Email API Compared",
      description:
        "Brevo vs MailerSend for developers: suite against focused transactional API. A short verdict, message field support, and the same send code for both.",
      verdict:
        "Pick Brevo if one vendor should run transactional email next to campaigns, automation, SMS and a CRM. Pick MailerSend for a narrower, developer-focused transactional API with a template editor and inbound routing. On the message shape they differ on one field: Brevo supports per-message metadata and MailerSend doesn't.",
    },
    intro:
      "Brevo and MailerSend are both European-rooted platforms that pair transactional APIs with approachable marketing tooling, which makes them a common shortlist for teams that want one vendor for both jobs. Brevo is the broader suite: campaigns, automation, SMS, WhatsApp, and a CRM alongside its SMTP and API sending, priced by send volume with a usable free tier. MailerSend is narrower and more developer-focused within the MailerLite family, with a clean REST API, template editor, and inbound routing. In the unified message shape they differ on exactly one field: Brevo supports per-message metadata while MailerSend does not — both handle CC, BCC, reply-to, headers, attachments, tags, and scheduled sending — so failing over from Brevo to MailerSend only needs care when messages carry metadata.",
  },
  {
    slug: "mailersend-vs-ses",
    a: "mailersend",
    b: "ses",
    lastmod: "2026-11-23",
    intro:
      "MailerSend and Amazon SES are the managed-service-versus-infrastructure trade in its purest form. SES keeps costs near the floor at scale — à-la-carte outbound at $0.10 per 1K sends — and sits inside the AWS ecosystem — IAM credentials, CloudWatch metrics, regional endpoints — in exchange for you owning deliverability: dedicated IPs, configuration sets, and bounce processing are all your job, and the console is unmistakably AWS. MailerSend, the transactional arm of the MailerLite family, wraps sending in a product instead: a template gallery with a drag-and-drop editor, a 500-send free tier, and a clean REST API, at a higher per-message price. In the unified message shape MailerSend covers the full common surface except per-message metadata, including native scheduled sending; SES supports neither scheduling nor metadata, so a MailerSend-to-SES fallback drops sendAt and Email SDK's field checks flag it before the send.",
  },
];

/**
 * Real constructor arguments per adapter (they differ: Postmark takes a server
 * token, SES takes IAM credentials, Loops needs a template id), so the code
 * snippets on comparison pages compile as written.
 */
export const adapterConfigSnippets: Partial<Record<ProviderKey, string>> = {
  resend: `resend({ apiKey: process.env.RESEND_API_KEY! })`,
  postmark: `postmark({ serverToken: process.env.POSTMARK_SERVER_TOKEN! })`,
  sendgrid: `sendgrid({ apiKey: process.env.SENDGRID_API_KEY! })`,
  ses: `ses({
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    region: "us-east-1",
  })`,
  mailgun: `mailgun({ apiKey: process.env.MAILGUN_API_KEY!, domain: "mg.yourdomain.com" })`,
  brevo: `brevo({ apiKey: process.env.BREVO_API_KEY! })`,
  mailersend: `mailersend({ apiKey: process.env.MAILERSEND_API_KEY! })`,
  mailtrap: `mailtrap({ apiKey: process.env.MAILTRAP_API_KEY! })`,
  loops: `loops({
    apiKey: process.env.LOOPS_API_KEY!,
    transactionalId: "your-template-id",
  })`,
};

export type ProviderBlogGuide = {
  slug: string;
  title: string;
  /** Question shown before the link, for example "Moving off SendGrid?". */
  lead: string;
};

/** Blog guides about a provider, linked from every compare page that includes the provider. */
export const providerBlogGuides: Partial<Record<ProviderKey, readonly ProviderBlogGuide[]>> = {
  mailersend: [
    {
      slug: "mailersend-pricing",
      title: "MailerSend pricing guide",
      lead: "Estimating the bill?",
    },
  ],
  brevo: [
    {
      slug: "brevo-api-nodejs-typescript",
      title: "Brevo API guide for Node.js and TypeScript",
      lead: "Calling the API directly?",
    },
  ],
  mailgun: [
    {
      slug: "mailgun-api-nodejs-typescript",
      title: "Mailgun API guide for Node.js and TypeScript",
      lead: "Calling the API directly?",
    },
    {
      slug: "mailgun-alternatives",
      title: "Mailgun alternatives guide",
      lead: "Moving off Mailgun?",
    },
    {
      slug: "mailgun-pricing",
      title: "Mailgun pricing guide",
      lead: "Estimating the bill?",
    },
  ],
  resend: [
    {
      slug: "resend-api-nodejs-typescript",
      title: "Resend API guide for Node.js and TypeScript",
      lead: "Calling the API directly?",
    },
    {
      slug: "resend-pricing",
      title: "Resend pricing guide",
      lead: "Choosing a plan?",
    },
    {
      slug: "resend-smtp-nodejs",
      title: "Resend SMTP guide",
      lead: "Connecting over SMTP?",
    },
    {
      slug: "resend-alternatives",
      title: "Resend alternatives guide",
      lead: "Moving off Resend?",
    },
  ],
  postmark: [
    {
      slug: "postmark-alternatives",
      title: "Postmark alternatives guide",
      lead: "Moving off Postmark?",
    },
  ],
  ses: [
    {
      slug: "amazon-ses-pricing",
      title: "Amazon SES pricing guide",
      lead: "Estimating the bill?",
    },
  ],
  sendgrid: [
    {
      slug: "sendgrid-api-nodejs-typescript",
      title: "SendGrid API guide for Node.js and TypeScript",
      lead: "Calling the API directly?",
    },
    {
      slug: "sendgrid-alternatives",
      title: "SendGrid alternatives guide",
      lead: "Moving off SendGrid?",
    },
    {
      slug: "sendgrid-pricing",
      title: "SendGrid pricing guide",
      lead: "Estimating the bill?",
    },
  ],
};

/** Blog guides tied to a specific comparison pair rather than every pair mentioning one provider. */
export const pairBlogGuides: Partial<Record<ComparePair["slug"], readonly ProviderBlogGuide[]>> = {
  "sendgrid-vs-mailgun": [
    {
      slug: "european-sendgrid-mailgun-alternatives",
      title: "European SendGrid and Mailgun alternatives",
      lead: "Need EU data residency?",
    },
  ],
  "sendgrid-vs-brevo": [
    {
      slug: "european-sendgrid-mailgun-alternatives",
      title: "European email API alternatives",
      lead: "Comparing EU providers?",
    },
  ],
};

export function getProviderBlogGuides(pair: ComparePair): ProviderBlogGuide[] {
  return [
    ...[pair.a, pair.b].flatMap((key) => providerBlogGuides[key] ?? []),
    ...(pairBlogGuides[pair.slug] ?? []),
  ];
}

export function getAdapterConfigSnippet(key: ProviderKey): string {
  return adapterConfigSnippets[key] ?? `${key}({ apiKey: process.env.EMAIL_API_KEY! })`;
}

export function getComparePair(slug: string): ComparePair | undefined {
  return comparePairs.find((pair) => pair.slug === slug);
}

export function getComparePairsForProvider(key: ProviderKey): ComparePair[] {
  return comparePairs.filter((pair) => pair.a === key || pair.b === key);
}

export function getComparePairTitle(pair: ComparePair): string {
  return `${getProvider(pair.a).name} vs ${getProvider(pair.b).name}`;
}
