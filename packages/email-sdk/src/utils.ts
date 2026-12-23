import {
  EmailAbortError,
  EmailAdapterError,
  EmailSdkError,
  EmailValidationError,
} from "./errors.js";
import { mailboxAddress } from "./internal/address.js";
import { readAttachmentFile } from "./internal/attachment-file.js";
import { base64ToBytes, bytesToBase64, utf8ToBytes } from "./internal/bytes.js";
import {
  causeString,
  isBinaryBuffer,
  isBlobLike,
  isDateLike,
  isFunction,
  isJsonObject,
  isJsonString,
  isNonArrayObject,
  isObjectLike,
  isString,
  isStringMember,
  readJson,
} from "./internal/decode.js";
import type { JsonValue } from "./internal/decode.js";
import { copyBoundedArray, snapshotMessageForSend } from "./internal/snapshot.js";
import { snapshotValidators } from "./internal/validators.js";
import type {
  EmailAddress,
  EmailAdapter,
  EmailAdapterCapabilities,
  EmailAttachment,
  EmailHeader,
  EmailMessage,
  EmailSendResult,
  OneOrMany,
  RecipientVariables,
} from "./types.js";

/** What legacy adapters return: the adapter name may be missing or reported as `provider`. */
export type LegacyEmailSendResult = Omit<EmailSendResult, "adapter"> & {
  adapter?: string;
  provider?: string;
  messageId?: string;
};

/** An acknowledgement accessor must not fail or retry a completed send. */
function readResultField<Key extends keyof LegacyEmailSendResult>(
  result: LegacyEmailSendResult,
  key: Key,
): LegacyEmailSendResult[Key] | undefined {
  try {
    return result[key];
  } catch {
    return undefined;
  }
}

function readOptionalString(
  result: LegacyEmailSendResult,
  key: "adapter" | "provider" | "id" | "messageId",
) {
  const value = readResultField(result, key);

  return isString(value) && value.length > 0 ? value : undefined;
}

type StrictStringListResult =
  | { readonly ok: true; readonly value: readonly string[] | undefined }
  | { readonly ok: false };

function readStrictStringList(
  result: LegacyEmailSendResult,
  key: "accepted" | "rejected",
): StrictStringListResult {
  let raw: unknown;

  try {
    raw = result[key];
  } catch {
    return { ok: false };
  }

  if (raw === undefined) return { ok: true, value: undefined };

  if (!Array.isArray(raw)) return { ok: false };

  try {
    const entries = copyBoundedArray(raw, `Adapter result ${key}`);

    return entries.every((entry) => isString(entry))
      ? { ok: true, value: entries }
      : { ok: false };
  } catch {
    return { ok: false };
  }
}

function readOptionalStringList(
  result: LegacyEmailSendResult,
  key: "accepted" | "rejected",
): readonly string[] | undefined {
  const parsed = readStrictStringList(result, key);

  return parsed.ok ? parsed.value : undefined;
}

export function normalizePersonalizedAdapterResult<Name extends string>(
  adapter: Name,
  result: LegacyEmailSendResult,
): EmailSendResult<Name> & { readonly accepted: readonly string[]; readonly rejected: readonly string[] } {
  if (!isObjectLike(result) || Array.isArray(result)) {
    throw new EmailAdapterError(`${adapter} resolved without a valid result object.`, {
      adapter,
      delivery: "unknown",
      retryable: false,
    });
  }

  const accepted = readStrictStringList(result, "accepted");

  if (!accepted.ok || !Array.isArray(accepted.value)) {
    throw new EmailAdapterError(
      `${adapter}.sendPersonalized resolved without an accepted recipient list.`,
      { adapter, delivery: "unknown", retryable: false },
    );
  }

  const rejected = readStrictStringList(result, "rejected");

  if (!rejected.ok) {
    throw new EmailAdapterError(
      `${adapter}.sendPersonalized resolved with an invalid rejected recipient list.`,
      { adapter, delivery: "unknown", retryable: false },
    );
  }

  return {
    // SAFETY: an adapter reports its own name; legacy adapters report it as `provider`.
    adapter: (readOptionalString(result, "adapter") ??
      readOptionalString(result, "provider") ??
      adapter) as Name,
    id: readOptionalString(result, "id") ?? readOptionalString(result, "messageId"),
    accepted: accepted.value,
    rejected: rejected.value ?? [],
    raw: readResultField(result, "raw"),
  };
}

export function normalizeAdapterResult<Name extends string>(
  adapter: Name,
  result: LegacyEmailSendResult,
): EmailSendResult<Name> {
  if (!isObjectLike(result) || Array.isArray(result)) {
    throw new EmailAdapterError(`${adapter} resolved without a valid result object.`, {
      adapter,
      delivery: "unknown",
      retryable: false,
    });
  }

  return {
    // SAFETY: an adapter reports its own name; legacy adapters report it as `provider`.
    // Either way the value names the adapter registered under `Name`.
    adapter: (readOptionalString(result, "adapter") ??
      readOptionalString(result, "provider") ??
      adapter) as Name,
    id: readOptionalString(result, "id") ?? readOptionalString(result, "messageId"),
    accepted: readOptionalStringList(result, "accepted"),
    rejected: readOptionalStringList(result, "rejected"),
    raw: readResultField(result, "raw"),
  };
}

export function arrayify<T>(value: OneOrMany<T> | undefined): T[] {
  if (value === undefined) {
    return [];
  }

  return isList(value) ? copyBoundedArray(value, "Email address list") : [value];
}

function isList<T>(value: OneOrMany<T>): value is readonly T[] {
  return Array.isArray(value);
}

export function formatAddress(address: EmailAddress): string {
  if (isStringMember(address)) {
    return address;
  }

  if (!address.name) {
    return address.email;
  }

  return `${address.name} <${address.email}>`;
}

export function formatAddresses(addresses: OneOrMany<EmailAddress> | undefined): string[] {
  if (addresses === undefined) return [];

  // Map the caller's list directly; arrayify would copy it first.
  return isList(addresses) ? addresses.map(formatAddress) : [formatAddress(addresses)];
}

export function emailAddressOf(address: EmailAddress): string {
  return mailboxAddress(address);
}

/**
 * Legacy messages may still carry headers as a name-to-value object instead of the
 * `EmailHeader[]` list the v1 types declare.
 */
type HeaderInput = EmailMessage["headers"] | Readonly<Record<string, string>>;

function isHeaderList(headers: NonNullable<HeaderInput>): headers is readonly EmailHeader[] {
  return Array.isArray(headers);
}

export function headersToObject(headers: HeaderInput): Record<string, string> | undefined {
  if (!headers) {
    return undefined;
  }

  if (!isHeaderList(headers)) {
    return { ...headers };
  }

  return Object.fromEntries(headers.map((header) => [header.name, header.value]));
}

// The HTTP transport frames the body with these, so a native copy would misdescribe it.
const TRANSPORT_HEADERS = new Set(["content-length", "host", "transfer-encoding"]);

/**
 * The header an adapter maps the `idempotencyKey` send option to. Such an adapter reserves it on
 * every send, set or not, so a native copy can't pin one key across sends or the recipients of a
 * personalized send.
 */
const IDEMPOTENCY_HEADER = "idempotency-key";

export const IDEMPOTENCY_HEADERS: ReadonlySet<string> = new Set([IDEMPOTENCY_HEADER]);

/**
 * Add a send's `native.headers` to the HTTP request headers an adapter builds. A native header
 * may not name one the adapter sets itself (`own`, plus `reserved` for headers it sets later, like
 * a generated multipart Content-Type or a signature) or one the transport frames the body with.
 * Names compare case-insensitively, as HTTP defines them. A collision throws an
 * `EmailValidationError` before any request, so native headers can't swap credentials, the
 * content type, or the idempotency key, or break the body's framing.
 */
export function withNativeRequestHeaders(
  adapter: string,
  own: HeadersInit,
  native: Readonly<Record<string, string>>,
  reserved?: ReadonlySet<string>,
): Headers {
  const headers = new Headers(own);

  for (const name of Object.keys(native)) {
    const lower = name.toLowerCase();

    if (headers.has(lower) || TRANSPORT_HEADERS.has(lower) || reserved?.has(lower)) {
      const hint = lower === IDEMPOTENCY_HEADER ? " Use the idempotencyKey send option instead." : "";

      throw new EmailValidationError(
        `${adapter} sets "${name}" itself, so native.headers can't set it.${hint}`,
      );
    }
  }

  for (const [name, value] of Object.entries(native)) headers.set(name, value);

  return headers;
}

export function headersToArray(headers: HeaderInput): EmailHeader[] | undefined {
  if (!headers) {
    return undefined;
  }

  if (!isHeaderList(headers)) {
    return Object.entries(headers).map(([name, value]) => ({
      name,
      value,
    }));
  }

  return headers.map((header) => ({
    name: header.name,
    value: header.value,
  }));
}

export function isValidAddress(address: EmailAddress): boolean {
  if (isStringMember(address)) return address.trim().length > 0;

  if (!isNonArrayObject(address)) return false;

  try {
    return isStringMember(address.email) && address.email.trim().length > 0;
  } catch {
    return false;
  }
}

function isValidAttachmentContent(content: NonNullable<EmailAttachment["content"]>): boolean {
  return (
    isStringMember(content) ||
    isBlobLike(content) ||
    isBinaryBuffer(content) ||
    ArrayBuffer.isView(content)
  );
}

function attachmentLabel(filename: EmailAttachment["filename"]): string {
  return isStringMember(filename) && filename.length > 0 ? filename : "(unnamed)";
}

export function assertMessage(message: EmailMessage) {
  try {
    if (!isNonArrayObject(message)) {
      throw new EmailValidationError("Email message must be an object.");
    }

    if (!isValidAddress(message.from)) {
      throw new EmailValidationError("Email message requires a valid from address.");
    }

    const inspectAddress = (entry: EmailAddress) => {
      if (!isStringMember(entry) && isNonArrayObject(entry)) {
        void entry.name;
      }
    };

    inspectAddress(message.from);

    const recipients = arrayify(message.to);

    if (recipients.length === 0 || !recipients.every((entry) => isValidAddress(entry))) {
      throw new EmailValidationError("Email message requires at least one valid recipient.");
    }

    for (const entry of recipients) inspectAddress(entry);

    if (message.cc !== undefined) {
      const cc = arrayify(message.cc);

      if (!cc.every((entry) => isValidAddress(entry))) {
        throw new EmailValidationError("Email message cc addresses must be valid.");
      }

      for (const entry of cc) inspectAddress(entry);
    }

    if (message.bcc !== undefined) {
      const bcc = arrayify(message.bcc);

      if (!bcc.every((entry) => isValidAddress(entry))) {
        throw new EmailValidationError("Email message bcc addresses must be valid.");
      }

      for (const entry of bcc) inspectAddress(entry);
    }

    if (message.replyTo !== undefined) {
      const replyTo = arrayify(message.replyTo);

      if (!replyTo.every((entry) => isValidAddress(entry))) {
        throw new EmailValidationError("Email message replyTo addresses must be valid.");
      }

      for (const entry of replyTo) inspectAddress(entry);
    }

    if (!isStringMember(message.subject) || message.subject.length === 0) {
      throw new EmailValidationError("Email message requires a string subject.");
    }

    if (message.html !== undefined && !isStringMember(message.html)) {
      throw new EmailValidationError("Email message html content must be a string.");
    }

    if (message.text !== undefined && !isStringMember(message.text)) {
      throw new EmailValidationError("Email message text content must be a string.");
    }

    if (!message.html && !message.text) {
      throw new EmailValidationError("Email message requires either html or text content.");
    }

    if (message.headers !== undefined) {
      if (Array.isArray(message.headers)) {
        for (const header of message.headers) {
          if (
            !isNonArrayObject(header) ||
            !isStringMember(header.name) ||
            header.name.length === 0 ||
            !isStringMember(header.value)
          ) {
            throw new EmailValidationError(
              "Each email header must be an object with a non-empty string name and string value.",
            );
          }

          if (/[\r\n]/.test(header.name)) {
            throw new EmailValidationError(
              "Email header names must not contain CR or LF characters.",
            );
          }
        }
      } else if (isNonArrayObject(message.headers)) {
        for (const [key, value] of Object.entries(message.headers)) {
          if (key.length === 0) {
            throw new EmailValidationError(
              "Each email header must be an object with a non-empty string name and string value.",
            );
          }

          if (/[\r\n]/.test(key)) {
            throw new EmailValidationError(
              "Email header names must not contain CR or LF characters.",
            );
          }

          if (!isStringMember(value)) {
            throw new EmailValidationError("Each email header value must be a string.");
          }
        }
      } else {
        throw new EmailValidationError(
          "Email message headers must be an object or array of headers.",
        );
      }
    }

    if (message.tags !== undefined) {
      if (!Array.isArray(message.tags)) {
        throw new EmailValidationError("Email message tags must be an array.");
      }

      for (const tag of message.tags) {
        if (!isNonArrayObject(tag) || !isStringMember(tag.name) || !isStringMember(tag.value)) {
          throw new EmailValidationError(
            "Each email tag must be an object with string name and string value.",
          );
        }
      }
    }

    if (message.metadata !== undefined) {
      if (!isNonArrayObject(message.metadata)) {
        throw new EmailValidationError("Email message metadata must be an object.");
      }

      for (const key of Object.keys(message.metadata)) {
        void message.metadata[key];
      }
    }

    // null stays an empty list, as it always was; only other non-array values are rejected.
    if (message.attachments !== undefined && message.attachments !== null) {
      if (!Array.isArray(message.attachments)) {
        throw new EmailValidationError("Email message attachments must be an array.");
      }

      for (const [index, attachment] of message.attachments.entries()) {
        if (!isNonArrayObject(attachment)) {
          throw new EmailValidationError(`Email message attachments[${index}] must be an object.`);
        }

        if (!isStringMember(attachment.filename) || attachment.filename.length === 0) {
          throw new EmailValidationError(
            "Each email attachment requires a non-empty string filename.",
          );
        }

        void attachment.contentType;
        void attachment.contentEncoding;
        void attachment.contentId;
        void attachment.disposition;

        const name = attachmentLabel(attachment.filename);

        if (attachment.content === null) {
          throw new EmailValidationError(`Attachment "${name}" has invalid attachment content.`);
        }

        if (
          attachment.path !== undefined &&
          (!isStringMember(attachment.path) || attachment.path.length === 0)
        ) {
          throw new EmailValidationError(`Attachment "${name}" path must be a non-empty string.`);
        }

        const hasContent = attachment.content !== undefined;
        const hasPath = attachment.path !== undefined;

        if (hasContent === hasPath) {
          throw new EmailValidationError(
            `Attachment "${name}" requires exactly one of content or path.`,
          );
        }

        if (hasContent && !isValidAttachmentContent(attachment.content!)) {
          throw new EmailValidationError(
            `Attachment "${name}" content must be a string, Blob, ArrayBuffer, or typed array.`,
          );
        }
      }
    }

    if (message.sendAt !== undefined) {
      toSendAtDate(message.sendAt);
    }
  } catch (error) {
    if (error instanceof EmailSdkError) throw error;

    throw new EmailValidationError("Email message could not be read.", error);
  }
}

const RFC_3339_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

// Past sendAt values are intentionally allowed: providers either send immediately or reject
// with their own scheduling-window errors, and clock skew makes a client-side cutoff unreliable.
export function toSendAtDate(sendAt: NonNullable<EmailMessage["sendAt"]>): Date {
  if (!isStringMember(sendAt) && !isDateLike(sendAt)) {
    throw new EmailValidationError("Email message sendAt must be a Date or RFC 3339 string.");
  }

  if (isStringMember(sendAt) && !RFC_3339_TIMESTAMP.test(sendAt)) {
    throw new EmailValidationError(
      `Email message sendAt must be an RFC 3339 timestamp with Z or an explicit offset: "${sendAt}".`,
      { sendAt },
    );
  }

  const date = sendAt instanceof Date ? sendAt : new Date(sendAt);

  if (Number.isNaN(date.getTime())) {
    throw new EmailValidationError(
      `Email message sendAt is not a valid date: "${String(sendAt)}".`,
      { sendAt },
    );
  }

  return date;
}

type LegacyRecipientMessage = EmailMessage & {
  recipientVariables?: RecipientVariables;
};

function recipientVariablesOf(message: LegacyRecipientMessage): RecipientVariables | undefined {
  return message.recipientVariables;
}

export function hasRecipientVariables(message: EmailMessage): boolean {
  const recipientVariables = recipientVariablesOf(message);

  return Boolean(recipientVariables && Object.keys(recipientVariables).length > 0);
}

// Custom fetch implementations can return a Node Readable instead of a Web stream.
// Keep cleanup off the delivery path, including synchronous throws and rejected promises.
async function discardErrorBody(response: Response) {
  const body = response.body;

  if (!body) return;

  if (isFunction(body.cancel)) return body.cancel();

  if ("destroy" in body && isFunction(body.destroy)) return body.destroy();
}

/**
 * Error diagnostics use only JSON fields, including those in application/problem+json.
 * Mailgun and SES also use this reader for successful receipts and expose the raw text.
 */
export async function readErrorBody(response: Response): Promise<JsonValue | undefined> {
  const contentType = response.headers.get("content-type") ?? "";

  if (/application\/(?:[\w.-]+\+)?json/i.test(contentType)) {
    return readJson(response).catch(() => undefined);
  }

  if (response.ok) return response.text().catch(() => undefined);

  void discardErrorBody(response).catch(() => {});

  return undefined;
}

export function httpErrorMessage(provider: string, status: number, body: JsonValue | undefined) {
  if (isJsonObject(body)) {
    const message = body.message ?? body.Message ?? body.error ?? body.ErrorCode;

    if (isJsonString(message)) {
      return `${provider} failed with ${status}: ${message}`;
    }

    const errors = body.errors;

    if (Array.isArray(errors)) {
      const nestedMessage = errors
        .map((error: JsonValue) => (isJsonObject(error) ? error.message : undefined))
        .find(isJsonString);

      if (nestedMessage) {
        return `${provider} failed with ${status}: ${nestedMessage}`;
      }
    }
  }

  return `${provider} failed with HTTP ${status}.`;
}

export function isRetryableStatus(status: number) {
  return status === 408 || status === 409 || status === 425 || status === 429 || status >= 500;
}

/**
 * Delivery state of a failed HTTP send. A definite 4xx rejection means the provider refused the
 * request, so trying another adapter cannot send the message twice. 408 (the request may have
 * been processed), 409 (often an idempotency conflict with a send still in flight), 429, 5xx, and
 * anything outside 4xx stay unknown so fallback keeps its at-most-once default.
 */
export function httpErrorDelivery(status: number): EmailAdapterError["delivery"] {
  if (status === 408 || status === 409 || status === 429) return "unknown";

  return status >= 400 && status < 500 ? "not_sent" : "unknown";
}

export function toProviderError(provider: string, cause: unknown) {
  if (cause instanceof EmailAbortError || cause instanceof EmailValidationError) {
    return cause;
  }

  if (cause instanceof EmailAdapterError) {
    return cause;
  }

  if (cause instanceof EmailSdkError) {
    return new EmailAdapterError(cause.message, {
      adapter: provider,
      retryable: cause.retryable,
      delivery: "unknown",
      cause,
    });
  }

  if (cause instanceof Error) {
    return new EmailAdapterError(cause.message, {
      adapter: provider,
      retryable: isRetryableRuntimeError(cause),
      delivery: "unknown",
      cause,
    });
  }

  return new EmailAdapterError(`${provider} failed with an unknown error.`, {
    adapter: provider,
    retryable: false,
    delivery: "unknown",
    cause,
  });
}

function isRetryableRuntimeError(error: Error) {
  if (error.name === "AbortError") {
    return false;
  }

  const code = causeString(error, "code");

  if (code !== undefined && /^(ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|EPIPE)$/i.test(code)) {
    return true;
  }

  return /fetch failed|failed to fetch|network|socket|timeout|timed out|connection reset/i.test(
    error.message,
  );
}

export async function attachmentContentToString(
  content: string | Uint8Array | ArrayBuffer | Blob | undefined,
  encoding: "raw" | "base64" = "raw",
) {
  if (content === undefined) {
    return content;
  }

  if (isStringMember(content)) {
    if (encoding === "base64") {
      try {
        return bytesToBase64(base64ToBytes(content));
      } catch (error) {
        throw new EmailValidationError("Attachment has invalid base64 content.", error);
      }
    }

    return bytesToBase64(utf8ToBytes(content));
  }

  if (isBlobLike(content)) {
    let buffer: unknown;

    try {
      buffer = await content.arrayBuffer();
    } catch (error) {
      throw new EmailValidationError("Attachment Blob could not be read.", error);
    }

    if (!isBinaryBuffer(buffer)) {
      throw new EmailValidationError(
        "Attachment Blob.arrayBuffer() did not return an ArrayBuffer.",
      );
    }

    return bytesToBase64(new Uint8Array(buffer));
  }

  if (isBinaryBuffer(content)) {
    return bytesToBase64(new Uint8Array(content));
  }

  if (ArrayBuffer.isView(content)) {
    return bytesToBase64(new Uint8Array(content.buffer, content.byteOffset, content.byteLength));
  }

  throw new EmailValidationError(
    "Attachment content must be a string, Blob, ArrayBuffer, or typed array.",
  );
}

/** Maps attachments concurrently, without a promise round-trip when there are none. */
export function mapAttachments<T>(
  attachments: readonly EmailAttachment[] | undefined,
  map: (attachment: EmailAttachment) => Promise<T>,
): T[] | Promise<T[]> {
  if (!attachments?.length) return [];

  return Promise.all(attachments.map(map));
}

export async function attachmentToBase64(attachment: EmailAttachment) {
  if (attachment.path) {
    return bytesToBase64(await readAttachmentFile(attachment.path));
  }

  return attachmentContentToString(attachment.content, attachment.contentEncoding);
}

/** Attachment bytes in a fresh, non-shared buffer that Blob and FormData accept. */
export async function attachmentToBytes(
  attachment: EmailAttachment,
): Promise<Uint8Array<ArrayBuffer>> {
  if (attachment.path) {
    return new Uint8Array(await readAttachmentFile(attachment.path));
  }

  const { content } = attachment;

  if (content === undefined) {
    return new Uint8Array(0);
  }

  if (isStringMember(content)) {
    if (attachment.contentEncoding !== "base64") {
      return utf8ToBytes(content);
    }

    try {
      return base64ToBytes(content);
    } catch (error) {
      throw new EmailValidationError(
        `Attachment "${attachmentLabel(attachment.filename)}" has invalid base64 content.`,
        error,
      );
    }
  }

  if (isBlobLike(content)) {
    let buffer: unknown;

    try {
      buffer = await content.arrayBuffer();
    } catch (error) {
      throw new EmailValidationError(
        `Attachment "${attachmentLabel(attachment.filename)}" Blob could not be read.`,
        error,
      );
    }

    if (!isBinaryBuffer(buffer)) {
      throw new EmailValidationError(
        `Attachment "${attachmentLabel(attachment.filename)}" Blob.arrayBuffer() did not return an ArrayBuffer.`,
      );
    }

    return new Uint8Array(new Uint8Array(buffer));
  }

  if (isBinaryBuffer(content)) {
    return new Uint8Array(new Uint8Array(content));
  }

  if (ArrayBuffer.isView(content)) {
    return new Uint8Array(new Uint8Array(content.buffer, content.byteOffset, content.byteLength));
  }

  throw new EmailValidationError(
    `Attachment "${attachmentLabel(attachment.filename)}" content must be a string, Blob, ArrayBuffer, or typed array.`,
  );
}

export type MessageFieldSupport = Partial<
  Record<
    "cc" | "bcc" | "replyTo" | "headers" | "attachments" | "tags" | "metadata" | "sendAt",
    boolean
  >
>;

export const SUPPORTED_MESSAGE_FIELDS = {
  resend: {
    cc: true,
    bcc: true,
    replyTo: true,
    headers: true,
    attachments: true,
    tags: true,
    sendAt: true,
  },
  postmark: {
    cc: true,
    bcc: true,
    replyTo: true,
    headers: true,
    attachments: true,
    tags: true,
    metadata: true,
  },
  sendgrid: {
    cc: true,
    bcc: true,
    replyTo: true,
    headers: true,
    attachments: true,
    tags: true,
    metadata: true,
    sendAt: true,
  },
  cloudflare: { cc: true, bcc: true, replyTo: true, headers: true, attachments: true },
  unosend: { cc: true, bcc: true, replyTo: true, headers: true, attachments: true, tags: true },
  ses: { cc: true, bcc: true, replyTo: true, headers: true, attachments: true, tags: true },
  mailgun: {
    cc: true,
    bcc: true,
    replyTo: true,
    headers: true,
    attachments: true,
    tags: true,
    metadata: true,
    sendAt: true,
  },
  mailersend: {
    cc: true,
    bcc: true,
    replyTo: true,
    headers: true,
    attachments: true,
    tags: true,
    sendAt: true,
  },
  brevo: {
    cc: true,
    bcc: true,
    replyTo: true,
    headers: true,
    attachments: true,
    tags: true,
    metadata: true,
    sendAt: true,
  },
  mailchimp: {
    cc: true,
    bcc: true,
    headers: true,
    attachments: true,
    tags: true,
    metadata: true,
    sendAt: true,
  },
  sparkpost: {
    replyTo: true,
    headers: true,
    attachments: true,
    tags: true,
    metadata: true,
    sendAt: true,
  },
  iterable: { metadata: true },
  loops: { attachments: true, metadata: true },
  sequenzy: { replyTo: true, attachments: true, metadata: true },
  jetemail: { cc: true, bcc: true, replyTo: true, headers: true, attachments: true },
  lettermint: {
    cc: true,
    bcc: true,
    replyTo: true,
    headers: true,
    attachments: true,
    tags: true,
    metadata: true,
  },
  lettr: {
    cc: true,
    bcc: true,
    replyTo: true,
    headers: true,
    attachments: true,
    tags: true,
    metadata: true,
    sendAt: true,
  },
  primitive: { attachments: true },
  plunk: { replyTo: true, headers: true, attachments: true, metadata: true },
  mailtrap: {
    cc: true,
    bcc: true,
    replyTo: true,
    headers: true,
    attachments: true,
    tags: true,
    metadata: true,
  },
  scaleway: { cc: true, bcc: true, replyTo: true, headers: true, attachments: true },
  zeptomail: { cc: true, bcc: true, replyTo: true, attachments: true },
  mailpace: { cc: true, bcc: true, replyTo: true },
  smtp: { cc: true, bcc: true, replyTo: true, headers: true, attachments: true },
  graph: { cc: true, bcc: true, replyTo: true, headers: true, attachments: true },
  sendheron: {
    cc: true,
    bcc: true,
    replyTo: true,
    headers: true,
    attachments: true,
    sendAt: true,
  },
  helo: {
    cc: true,
    bcc: true,
    replyTo: true,
    headers: true,
    attachments: true,
    tags: true,
    metadata: true,
  },
  nightmail: {
    cc: true,
    bcc: true,
    replyTo: true,
    headers: true,
    attachments: true,
    sendAt: true,
  },
} satisfies Record<string, MessageFieldSupport>;

const NATIVE_IDEMPOTENCY = new Set([
  "resend",
  "jetemail",
  "lettermint",
  "primitive",
  "sendheron",
  "helo",
  "nightmail",
]);

const REPEATED_HEADERS = new Set(["mailgun", "postmark", "scaleway", "ses", "smtp", "graph"]);

const NATIVE_PERSONALIZED = new Set(["mailgun", "sendgrid"]);

// SAFETY: the entries map every key of SUPPORTED_MESSAGE_FIELDS to its capabilities, so the
// rebuilt object has exactly those keys.
export const BUILT_IN_ADAPTER_CAPABILITIES = Object.fromEntries(
  Object.entries(SUPPORTED_MESSAGE_FIELDS).map(([name, fields]) => [
    name,
    {
      repeatedHeaders: REPEATED_HEADERS.has(name),
      idempotency: NATIVE_IDEMPOTENCY.has(name)
        ? "native"
        : name === "smtp"
          ? "message_id"
          : "none",
      scheduling: "sendAt" in fields && fields.sendAt === true,
      personalized: NATIVE_PERSONALIZED.has(name) ? "native" : "expanded",
    } satisfies EmailAdapterCapabilities,
  ]),
) as Record<BuiltInAdapterName, EmailAdapterCapabilities>;

export type BuiltInAdapterName = keyof typeof SUPPORTED_MESSAGE_FIELDS;

/** Checks a built-in adapter runs after the shared field-support and header checks. */
export type MessageRules = (message: EmailMessage) => void;

/**
 * Built-in adapters with provider limits beyond field support and header repetition. Each
 * keeps its rules in its own module, so importing one adapter does not bundle every
 * provider's limits; the compiler makes each of these supply them.
 */
type RuledAdapterName =
  | "brevo"
  | "cloudflare"
  | "graph"
  | "helo"
  | "iterable"
  | "jetemail"
  | "lettermint"
  | "lettr"
  | "loops"
  | "mailersend"
  | "mailtrap"
  | "nightmail"
  | "plunk"
  | "postmark"
  | "primitive"
  | "scaleway"
  | "sendheron"
  | "sequenzy"
  | "ses"
  | "smtp"
  | "unosend";

export type AdapterRules<Name extends BuiltInAdapterName> = Name extends RuledAdapterName
  ? [rules: MessageRules]
  : [];

/** The `rules` option for factories, such as jsonProvider, that build a built-in adapter. */
export type AdapterRulesOption<Name extends BuiltInAdapterName> = Name extends RuledAdapterName
  ? { rules: MessageRules }
  : { rules?: undefined };

export function builtInAdapterDefinition<Name extends BuiltInAdapterName>(
  name: Name,
  ...rules: AdapterRules<Name>
): Pick<EmailAdapter<Name>, "capabilities" | "validate"> {
  const checks: readonly MessageRules[] = rules;

  return {
    capabilities: BUILT_IN_ADAPTER_CAPABILITIES[name],
    validate: builtInValidator(name, checks[0]),
  };
}

export function builtInValidator(name: BuiltInAdapterName, rules: MessageRules | undefined) {
  const check = (message: EmailMessage) => validateBuiltInSnapshot(name, message, rules);
  const validate = (message: EmailMessage) => check(snapshotMessageForSend(message));

  snapshotValidators.set(validate, check);

  return validate;
}

// An app can load a client from the ESM build of "@opencoredev/email-sdk" and an
// adapter from the CommonJS build of "@opencoredev/email-sdk/resend", which
// hold different copies of these objects. A registered symbol is the same in
// every copy, so it marks them instead of object identity.
const BUILT_IN_ADAPTER_MARK = Symbol.for("@opencoredev/email-sdk/built-in-adapter");

for (const capabilities of Object.values(BUILT_IN_ADAPTER_CAPABILITIES)) {
  Object.defineProperty(capabilities, BUILT_IN_ADAPTER_MARK, { value: true });
}

/**
 * True for adapters an SDK factory built. Every factory takes its capabilities
 * object from BUILT_IN_ADAPTER_CAPABILITIES, so the mark proves where the
 * adapter came from; a caller can name their own adapter "resend".
 */
export function isBuiltInAdapter(adapter: EmailAdapter | undefined) {
  // Plain JavaScript callers can register an adapter without capabilities.
  const capabilities: unknown = adapter?.capabilities;

  return isObjectLike(capabilities) && Object.hasOwn(capabilities, BUILT_IN_ADAPTER_MARK);
}

export function validateBuiltInAdapter<Name extends BuiltInAdapterName>(
  adapter: Name,
  message: EmailMessage,
  ...rules: AdapterRules<Name>
) {
  const checks: readonly MessageRules[] = rules;
  validateBuiltInSnapshot(adapter, snapshotMessageForSend(message), checks[0]);
}

/** Shared built-in checks, then the adapter's own rules. Prefer the typed entry points. */
export function validateBuiltInSnapshot(
  adapter: BuiltInAdapterName,
  safeMessage: EmailMessage,
  rules: MessageRules | undefined,
) {
  assertMessage(safeMessage);
  assertSupportedMessageFields(adapter, safeMessage, SUPPORTED_MESSAGE_FIELDS[adapter]);

  if (!BUILT_IN_ADAPTER_CAPABILITIES[adapter].repeatedHeaders) {
    assertUniqueHeaderNames(adapter, safeMessage.headers);
  }

  rules?.(safeMessage);
}

const NO_HEADERS: readonly EmailHeader[] = [];

/** Headers as a list, without copying when they already are one. */
export function headerList(headers: HeaderInput): readonly EmailHeader[] {
  if (!headers) return NO_HEADERS;

  return isHeaderList(headers) ? headers : (headersToArray(headers) ?? NO_HEADERS);
}

function assertUniqueHeaderNames(adapter: string, headers: HeaderInput) {
  const list = headerList(headers);

  if (list.length < 2) return;

  const names = new Set<string>();

  for (const header of list) {
    const normalized = header.name.toLowerCase();

    if (names.has(normalized)) {
      throw new EmailValidationError(
        `${adapter} does not support repeated email header names: ${header.name}.`,
      );
    }

    names.add(normalized);
  }
}

/** to, cc, and bcc as one list, in that order. */
export function allRecipients(message: EmailMessage): EmailAddress[] {
  return [...arrayify(message.to), ...arrayify(message.cc), ...arrayify(message.bcc)];
}

export function hasDisplayName(address: EmailAddress) {
  return isStringMember(address) ? address.includes("<") : Boolean(address.name);
}

export function assertSupportedMessageFields(
  adapter: string,
  message: EmailMessage,
  supported: MessageFieldSupport,
) {
  try {
    const unsupported: string[] = [];

    if (hasOptionalRecipients(message.cc) && !supported.cc) unsupported.push("cc");

    if (hasOptionalRecipients(message.bcc) && !supported.bcc) unsupported.push("bcc");

    if (hasOptionalRecipients(message.replyTo) && !supported.replyTo) unsupported.push("replyTo");

    if (hasValues(message.headers) && !supported.headers) unsupported.push("headers");

    if (message.attachments?.length && !supported.attachments) unsupported.push("attachments");

    if (message.tags?.length && !supported.tags) unsupported.push("tags");

    if (hasValues(message.metadata) && !supported.metadata) unsupported.push("metadata");

    if (message.sendAt !== undefined && !supported.sendAt) unsupported.push("sendAt");

    if (unsupported.length > 0) {
      throw new EmailValidationError(
        `${adapter} does not support these EmailMessage fields: ${unsupported.join(", ")}.`,
        { adapter, unsupported },
      );
    }
  } catch (error) {
    if (error instanceof EmailSdkError) throw error;

    throw new EmailValidationError("Email message could not be read.", error);
  }
}

export function assertMaxItems<T>(
  adapter: string,
  field: string,
  values: readonly T[],
  max: number,
) {
  if (values.length <= max) {
    return;
  }

  throw new EmailValidationError(
    `${adapter} only supports ${max} ${field}${max === 1 ? "" : "s"} per message.`,
    { adapter, field, max, count: values.length },
  );
}

function hasValues(value: EmailMessage["headers"] | EmailMessage["metadata"] | undefined) {
  if (!value) {
    return false;
  }

  if (Array.isArray(value)) {
    return value.length > 0;
  }

  return Object.keys(value).length > 0;
}

function hasOptionalRecipients(
  value: EmailMessage["cc"] | EmailMessage["bcc"] | EmailMessage["replyTo"] | undefined,
) {
  return Array.isArray(value) ? value.length > 0 : value !== undefined;
}
