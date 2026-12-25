export const providers = [
  {
    name: "Resend",
    key: "resend",
    importPath: "@opencoredev/email-sdk/resend",
    docs: "/docs/adapters/resend",
    website: "https://resend.com",
    summary: "A strong default for developer-first transactional email.",
    logo: "/og/provider-logos/resend-mark.svg",
    invertOnDark: true,
  },
  {
    name: "Postmark",
    key: "postmark",
    importPath: "@opencoredev/email-sdk/postmark",
    docs: "/docs/adapters/postmark",
    website: "https://postmarkapp.com",
    summary: "Great for focused transactional email and deliverability.",
    logo: "https://www.google.com/s2/favicons?domain=postmarkapp.com&sz=64",
  },
  {
    name: "SendGrid",
    key: "sendgrid",
    importPath: "@opencoredev/email-sdk/sendgrid",
    docs: "/docs/adapters/sendgrid",
    website: "https://sendgrid.com",
    summary: "Best when your product already runs on Twilio SendGrid.",
    logo: "https://www.google.com/s2/favicons?domain=sendgrid.com&sz=64",
  },
  {
    name: "AWS SES",
    key: "ses",
    importPath: "@opencoredev/email-sdk/ses",
    docs: "/docs/adapters/ses",
    website: "https://aws.amazon.com/ses/",
    summary: "A good fit for AWS teams sending at high volume.",
    logo: "https://www.google.com/s2/favicons?domain=aws.amazon.com&sz=64",
  },
  {
    name: "Mailgun",
    key: "mailgun",
    importPath: "@opencoredev/email-sdk/mailgun",
    docs: "/docs/adapters/mailgun",
    website: "https://www.mailgun.com",
    summary: "Use with an existing Mailgun setup or sending domain.",
    logo: "https://cdn.simpleicons.org/mailgun",
  },
  {
    name: "MailerSend",
    key: "mailersend",
    importPath: "@opencoredev/email-sdk/mailersend",
    docs: "/docs/adapters/mailersend",
    website: "https://www.mailersend.com",
    summary: "A simple API with a friendly dashboard for growing teams.",
    logo: "https://www.google.com/s2/favicons?domain=mailersend.com&sz=64",
  },
  {
    name: "Brevo",
    key: "brevo",
    importPath: "@opencoredev/email-sdk/brevo",
    docs: "/docs/adapters/brevo",
    website: "https://www.brevo.com",
    summary: "Use transactional email alongside your Brevo marketing stack.",
    logo: "https://cdn.simpleicons.org/brevo",
  },
  {
    name: "Mailchimp Transactional",
    key: "mailchimp",
    importPath: "@opencoredev/email-sdk/mailchimp",
    docs: "/docs/adapters/mailchimp",
    website: "https://mailchimp.com/features/transactional-email",
    summary: "Best for products already using Mailchimp Transactional.",
    logo: "https://cdn.simpleicons.org/mailchimp",
  },
  {
    name: "SparkPost",
    key: "sparkpost",
    importPath: "@opencoredev/email-sdk/sparkpost",
    docs: "/docs/adapters/sparkpost",
    website: "https://www.sparkpost.com",
    summary: "Use when SparkPost already powers your email delivery.",
    logo: "https://cdn.simpleicons.org/sparkpost",
  },
  {
    name: "Mailtrap",
    key: "mailtrap",
    importPath: "@opencoredev/email-sdk/mailtrap",
    docs: "/docs/adapters/mailtrap",
    website: "https://mailtrap.io",
    summary: "Useful when testing and production email live in Mailtrap.",
    logo: "https://cdn.simpleicons.org/mailtrap",
  },
  {
    name: "Cloudflare Email Sending",
    key: "cloudflare",
    importPath: "@opencoredev/email-sdk/cloudflare",
    docs: "/docs/adapters/cloudflare",
    website: "https://developers.cloudflare.com/email-service/",
    summary: "Send directly from apps running on Cloudflare Workers.",
    logo: "https://cdn.simpleicons.org/cloudflare",
    addedIn: "0.4.0",
  },
  {
    name: "Unosend",
    key: "unosend",
    importPath: "@opencoredev/email-sdk/unosend",
    docs: "/docs/adapters/unosend",
    website: "https://www.unosend.co",
    summary: "A lightweight choice for straightforward product email.",
    logo: "/provider-logos/unosend.svg",
    invertOnDark: true,
    addedIn: "0.5.0",
  },
  {
    name: "Scaleway",
    key: "scaleway",
    importPath: "@opencoredev/email-sdk/scaleway",
    docs: "/docs/adapters/scaleway",
    website: "https://www.scaleway.com/en/transactional-email-tem",
    summary: "A natural fit for apps hosted in the Scaleway ecosystem.",
    logo: "https://cdn.simpleicons.org/scaleway",
  },
  {
    name: "ZeptoMail",
    key: "zeptomail",
    importPath: "@opencoredev/email-sdk/zeptomail",
    docs: "/docs/adapters/zeptomail",
    website: "https://www.zoho.com/zeptomail",
    summary: "Use transactional email alongside Zoho and ZeptoMail.",
    logo: "https://cdn.simpleicons.org/zoho",
  },
  {
    name: "MailPace",
    key: "mailpace",
    importPath: "@opencoredev/email-sdk/mailpace",
    docs: "/docs/adapters/mailpace",
    website: "https://mailpace.com",
    summary: "A simple transactional email API for smaller products.",
    logo: "https://www.google.com/s2/favicons?domain=mailpace.com&sz=64",
  },
  {
    name: "Iterable",
    key: "iterable",
    importPath: "@opencoredev/email-sdk/iterable",
    docs: "/docs/adapters/iterable",
    website: "https://iterable.com",
    summary: "Best for lifecycle email managed through Iterable.",
    logo: "https://www.google.com/s2/favicons?domain=iterable.com&sz=64",
    addedIn: "0.6.0",
  },
  {
    name: "Loops",
    key: "loops",
    importPath: "@opencoredev/email-sdk/loops",
    docs: "/docs/adapters/loops",
    website: "https://loops.so",
    summary: "Send product and lifecycle email through your Loops account.",
    logo: "https://cdn.simpleicons.org/loops",
  },
  {
    name: "Sequenzy",
    key: "sequenzy",
    importPath: "@opencoredev/email-sdk/sequenzy",
    docs: "/docs/adapters/sequenzy",
    website: "https://www.sequenzy.com/",
    summary: "Use one API for transactional email and email sequences.",
    logo: "/og/provider-logos/sequenzy.jpeg",
    addedIn: "0.6.0",
  },
  {
    name: "JetEmail",
    key: "jetemail",
    importPath: "@opencoredev/email-sdk/jetemail",
    docs: "/docs/adapters/jetemail",
    website: "https://jetemail.com",
    summary: "A focused transactional email API for product teams.",
    logo: "/og/provider-logos/jetemail.jpeg",
    addedIn: "0.6.3",
  },
  {
    name: "Primitive",
    key: "primitive",
    importPath: "@opencoredev/email-sdk/primitive",
    docs: "/docs/adapters/primitive",
    website: "https://www.primitive.dev",
    summary: "Use when your product already sends through Primitive.",
    logo: "/og/provider-logos/primitive.png",
    addedIn: "0.6.4",
  },
  {
    name: "Lettermint",
    key: "lettermint",
    importPath: "@opencoredev/email-sdk/lettermint",
    docs: "/docs/adapters/lettermint",
    website: "https://lettermint.co",
    summary: "Straightforward transactional email with a simple API.",
    logo: "/og/provider-logos/lettermint.png",
    addedIn: "0.6.5",
  },
  {
    name: "Lettr",
    key: "lettr",
    importPath: "@opencoredev/email-sdk/lettr",
    docs: "/docs/adapters/lettr",
    website: "https://lettr.com/?utm_source=email-sdk.dev&utm_medium=referral&utm_campaign=sponsor",
    summary: "Transactional and marketing email for SaaS, with a REST API and editor.",
    logo: "/og/provider-logos/lettr.svg",
    addedIn: "1.2.0",
  },
  {
    name: "Plunk",
    key: "plunk",
    importPath: "@opencoredev/email-sdk/plunk",
    docs: "/docs/adapters/plunk",
    website: "https://www.useplunk.com",
    summary: "An open-source-friendly option for product email.",
    logo: "https://www.google.com/s2/favicons?domain=useplunk.com&sz=64",
  },
  {
    name: "SMTP",
    key: "smtp",
    importPath: "@opencoredev/email-sdk/smtp",
    docs: "/docs/adapters/smtp",
    website: "https://datatracker.ietf.org/doc/html/rfc5321",
    summary: "Connect any existing SMTP server or self-hosted mail system.",
    logo: "",
  },
  {
    name: "Microsoft Graph",
    key: "graph",
    importPath: "@opencoredev/email-sdk/graph",
    docs: "/docs/adapters/graph",
    website: "https://learn.microsoft.com/en-us/graph/api/user-sendmail",
    summary: "Send through Microsoft 365 and Azure AD with Microsoft Graph.",
    logo: "",
    addedIn: "2.0.0",
  },
  {
    name: "SendHeron",
    key: "sendheron",
    importPath: "@opencoredev/email-sdk/sendheron",
    docs: "/docs/adapters/sendheron",
    website: "https://sendheron.com/?utm_source=email-sdk&utm_medium=sponsor&utm_campaign=adapter",
    summary: "EU-hosted transactional and marketing email with a compliance gate on every send.",
    logo: "https://www.google.com/s2/favicons?domain=sendheron.com&sz=64",
    addedIn: "3.0.0",
  },
  {
    name: "Helo",
    key: "helo",
    importPath: "@opencoredev/email-sdk/helo",
    docs: "/docs/adapters/helo",
    website: "https://www.helohq.com",
    summary: "Usage-priced transactional email with Channels for separating senders and tenants.",
    logo: "https://www.google.com/s2/favicons?domain=helohq.com&sz=64",
    addedIn: "3.0.0",
  },
  {
    name: "Nightmail",
    key: "nightmail",
    importPath: "@opencoredev/email-sdk/nightmail",
    docs: "/docs/adapters/nightmail",
    website: "https://nightmail.dev",
    summary: "Email API on Amazon SES that sends, receives, and replies on your own domains.",
    logo: "https://www.google.com/s2/favicons?domain=nightmail.dev&sz=64",
    addedIn: "4.0.0",
  },
] as const;

export type Provider = (typeof providers)[number];

/** Keys of adapters merged on `main` that the next npm release will ship. Empty it when that release goes out. */
const unreleasedAdapterKeys: ReadonlySet<string> = new Set();

/** Merged on `main` but not in a published npm release yet. */
export function isUnreleased(provider: Provider): boolean {
  return unreleasedAdapterKeys.has(provider.key);
}

export function isUnreleasedAdapter(key: string): boolean {
  const provider = providers.find((item) => item.key === key);

  return provider !== undefined && isUnreleased(provider);
}

function releaseNumbers(release: string): number[] {
  return release.replace(/^v/, "").split(".").map(Number);
}

/** Whether `release` (such as "v3.1.0") shipped the adapter. Current docs pass no release. */
export function isShippedIn(key: string, release: string | undefined): boolean {
  const provider = providers.find((item) => item.key === key);

  if (release === undefined || provider === undefined || !("addedIn" in provider)) return true;

  const added = releaseNumbers(provider.addedIn);
  const target = releaseNumbers(release);
  const changed = added.findIndex((part, index) => part !== target[index]);

  return changed === -1 || (target[changed] ?? 0) > (added[changed] ?? 0);
}

/** The providers a docs page lists. Archived snapshots pass their release and drop later adapters. */
export function listedProviders(release?: string): readonly Provider[] {
  return providers.filter((provider) => isShippedIn(provider.key, release));
}
