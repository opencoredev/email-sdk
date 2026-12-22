import { EmailAdapterError, EmailValidationError } from "./errors.js";
import { snapshotMessageForSend } from "./http.js";
import { isJsonString, isNonArrayObject, jsonField, jsonString, readJsonBody } from "./internal/decode.js";
import type { JsonValue } from "./internal/decode.js";
import type { EmailAttachment, EmailMessage, EmailAdapter } from "./types.js";
import {
  builtInAdapterDefinition,
  SUPPORTED_MESSAGE_FIELDS,
  assertMaxItems,
  assertSupportedMessageFields,
  attachmentToBase64,
  formatAddress,
  formatAddresses,
  httpErrorMessage,
  httpErrorDelivery,
  isRetryableStatus,
  readErrorBody,
  arrayify,
  validateBuiltInAdapter,
  type MessageRules,
} from "./utils.js";

export type PrimitiveAdapterOptions = {
  apiKey: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  headers?: Record<string, string>;
};

const primitiveRules: MessageRules = (message) => {
  assertMaxItems("primitive", "recipient", arrayify(message.to), 1);
};

export function primitive(
  options: PrimitiveAdapterOptions,
): EmailAdapter<"primitive", { baseUrl: string }> {
  const baseUrl = options.baseUrl ?? "https://api.primitive.dev/v1";
  const fetcher = options.fetch ?? fetch;

  return {
    name: "primitive",
    ...builtInAdapterDefinition("primitive", primitiveRules),
    raw: { baseUrl },
    async send(rawMessage, context) {
      const message = snapshotMessageForSend(rawMessage);

      if (isNonArrayObject(message) && arrayify(message.to).length === 0) {
        throw new EmailValidationError("primitive requires one recipient.", {
          adapter: "primitive",
          field: "to",
        });
      }

      validateBuiltInAdapter("primitive", message, primitiveRules);

      const headers = new Headers({
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
        ...options.headers,
      });

      // set() replaces a static key in any casing; spreading a second object key would let
      // fetch join both values into "static, per-send".
      if (context.idempotencyKey) headers.set("Idempotency-Key", context.idempotencyKey);

      const response = await fetcher(`${baseUrl}/send-mail`, {
        method: "POST",
        signal: context.signal,
        redirect: "manual",
        headers,
        body: JSON.stringify(await toPrimitivePayload(message)),
      });

      if (!response.ok) {
        const body = await readErrorBody(response);
        throw new EmailAdapterError(primitiveErrorMessage(response.status, body), {
          adapter: "primitive",
          status: response.status,
          retryable: isRetryableStatus(response.status),
          delivery: httpErrorDelivery(response.status),
        });
      }

      const body = await readJsonBody(response);
      const data = jsonField(body, "data");

      return {
        adapter: "primitive",
        id: jsonString(data, "id"),
        accepted: optionalStringList(data, "accepted"),
        rejected: optionalStringList(data, "rejected"),
        raw: body,
      };
    },
  };
}

async function toPrimitivePayload(message: EmailMessage) {
  assertSupportedMessageFields("primitive", message, SUPPORTED_MESSAGE_FIELDS.primitive);

  const to = formatAddresses(message.to);

  // Primitive's send-mail accepts exactly one recipient and has no cc or bcc, so
  // the adapter fails fast rather than silently dropping or omitting recipients.
  assertMaxItems("primitive", "recipient", to, 1);

  const recipient = to[0];

  if (!recipient) {
    throw new EmailValidationError("primitive requires one recipient.", {
      adapter: "primitive",
      field: "to",
    });
  }

  const attachments = message.attachments?.length
    ? await Promise.all(message.attachments.map(toPrimitiveAttachment))
    : undefined;

  return {
    from: formatAddress(message.from),
    to: recipient,
    subject: message.subject,
    body_text: message.text,
    body_html: message.html,
    attachments,
  };
}

async function toPrimitiveAttachment(attachment: EmailAttachment) {
  return {
    filename: attachment.filename,
    content_base64: await attachmentToBase64(attachment),
    content_type: attachment.contentType,
  };
}

function optionalStringList(value: JsonValue | undefined, key: string) {
  const field = jsonField(value, key);

  return Array.isArray(field) ? field.filter(isJsonString) : undefined;
}

function primitiveErrorMessage(status: number, body: JsonValue | undefined) {
  const error = jsonField(body, "error");
  const message = jsonString(error, "message");

  if (message !== undefined) {
    const code = jsonString(error, "code");

    return code !== undefined
      ? `Primitive failed with ${status}: ${message} (${code})`
      : `Primitive failed with ${status}: ${message}`;
  }

  return httpErrorMessage("Primitive", status, body);
}
