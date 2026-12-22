import { EmailAdapterError } from "./errors.js";
import { snapshotMessageForSend } from "./http.js";
import { jsonString, readJsonBody } from "./internal/decode.js";
import type { EmailAttachment, EmailMessage, EmailAdapter } from "./types.js";
import {
  builtInAdapterDefinition,
  SUPPORTED_MESSAGE_FIELDS,
  assertMaxItems,
  assertSupportedMessageFields,
  attachmentToBase64,
  formatAddress,
  formatAddresses,
  headersToObject,
  httpErrorMessage,
  httpErrorDelivery,
  isRetryableStatus,
  readErrorBody,
  validateBuiltInAdapter,
  type MessageRules,
} from "./utils.js";

export type LettermintAdapterOptions = {
  apiToken: string;
  baseUrl?: string;
  /** Optional routing key (Lettermint route slug). Defaults to the project's default route. */
  route?: string;
  fetch?: typeof fetch;
  headers?: Record<string, string>;
};

const lettermintRules: MessageRules = (message) => {
  assertMaxItems("lettermint", "tag", message.tags ?? [], 1);
};

export function lettermint(
  options: LettermintAdapterOptions,
): EmailAdapter<"lettermint", { baseUrl: string }> {
  const baseUrl = options.baseUrl ?? "https://api.lettermint.co/v1";
  const fetcher = options.fetch ?? fetch;

  return {
    name: "lettermint",
    ...builtInAdapterDefinition("lettermint", lettermintRules),
    raw: { baseUrl },
    async send(message, context) {
      const safeMessage = snapshotMessageForSend(message);
      validateBuiltInAdapter("lettermint", safeMessage, lettermintRules);

      const headers = new Headers({
        Accept: "application/json",
        "Content-Type": "application/json",
        "x-lettermint-token": options.apiToken,
        ...options.headers,
      });

      // set() replaces a static key in any casing; spreading a second object key would let
      // fetch join both values into "static, per-send".
      if (context.idempotencyKey) headers.set("Idempotency-Key", context.idempotencyKey);

      const response = await fetcher(`${baseUrl}/send`, {
        method: "POST",
        signal: context.signal,
        redirect: "manual",
        headers,
        body: JSON.stringify(await toLettermintPayload(safeMessage, options.route)),
      });

      if (!response.ok) {
        const body = await readErrorBody(response);
        throw new EmailAdapterError(httpErrorMessage("Lettermint", response.status, body), {
          adapter: "lettermint",
          status: response.status,
          retryable: isRetryableStatus(response.status),
          delivery: httpErrorDelivery(response.status),
        });
      }

      const body = await readJsonBody(response);

      return {
        adapter: "lettermint",
        id: jsonString(body, "message_id"),
        raw: body,
      };
    },
  };
}

async function toLettermintPayload(message: EmailMessage, route?: string) {
  assertSupportedMessageFields("lettermint", message, SUPPORTED_MESSAGE_FIELDS.lettermint);

  // Lettermint exposes a single freeform `tag` (alphanumeric, underscores, hyphens, spaces),
  // so the adapter fails fast rather than silently dropping extra tags, and forwards the tag
  // value to stay within Lettermint's tag charset (a "name:value" join would be rejected).
  assertMaxItems("lettermint", "tag", message.tags ?? [], 1);

  const cc = formatAddresses(message.cc);
  const bcc = formatAddresses(message.bcc);
  const replyTo = formatAddresses(message.replyTo);

  const attachments = message.attachments?.length
    ? await Promise.all(message.attachments.map(toLettermintAttachment))
    : undefined;

  return {
    route,
    from: formatAddress(message.from),
    to: formatAddresses(message.to),
    cc: cc.length > 0 ? cc : undefined,
    bcc: bcc.length > 0 ? bcc : undefined,
    reply_to: replyTo.length > 0 ? replyTo : undefined,
    subject: message.subject,
    html: message.html,
    text: message.text,
    tag: message.tags?.[0]?.value,
    headers: headersToObject(message.headers),
    metadata: lettermintMetadata(message.metadata),
    attachments,
  };
}

async function toLettermintAttachment(attachment: EmailAttachment) {
  return {
    filename: attachment.filename,
    content: await attachmentToBase64(attachment),
    content_type: attachment.contentType,
    content_id: attachment.contentId,
  };
}

function lettermintMetadata(metadata: EmailMessage["metadata"]) {
  if (!metadata || Object.keys(metadata).length === 0) {
    return undefined;
  }

  // Lettermint metadata values must be strings, so coerce the normalized scalar values.
  return Object.fromEntries(
    Object.entries(metadata).map(([key, value]) => [key, value === null ? "" : String(value)]),
  );
}
