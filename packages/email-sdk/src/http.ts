import { EmailProviderError } from "./errors.js";
import { jsonString, readJsonBody } from "./internal/decode.js";
import type { JsonValue } from "./internal/decode.js";
import { snapshotMessageForSend } from "./internal/snapshot.js";
import type {
  EmailAdapter,
  EmailMessage,
  EmailNativeObject,
  EmailNativePassthrough,
} from "./types.js";
import {
  BUILT_IN_ADAPTER_CAPABILITIES,
  builtInValidator,
  httpErrorDelivery,
  httpErrorMessage,
  isRetryableStatus,
  normalizeAdapterResult,
  readErrorBody,
  validateBuiltInSnapshot,
  withNativeRequestHeaders,
  type AdapterRulesOption,
  type BuiltInAdapterName,
  type LegacyEmailSendResult,
  type MessageRules,
} from "./utils.js";

export { snapshotMessageForSend };

export type JsonProviderOptions<
  Name extends BuiltInAdapterName,
  TPayload extends object,
  Native extends EmailNativePassthrough = EmailNativePassthrough,
> = AdapterRulesOption<Name> & {
  name: Name;
  baseUrl: string;
  endpoint: string;
  /**
   * Request headers, built on every send. Credentials must be read inside this function, not
   * when the adapter is created, so a rotated key or a getter on the adapter options reaches the
   * next request without rebuilding the client.
   */
  headers: () => Record<string, string>;
  fetch?: typeof fetch;
  /** `native` is this adapter's entry from the send's `native` option, when one was given. */
  buildPayload: (message: EmailMessage, native: Native | undefined) => TPayload | Promise<TPayload>;
  /** Receives the parsed JSON response body, or `{}` when the body is empty or malformed. */
  parseResponse?: (
    body: JsonValue,
    message: EmailMessage,
    response: Response,
    requestBody: string,
  ) => LegacyEmailSendResult;
};

export function jsonProvider<
  const Name extends BuiltInAdapterName,
  TPayload extends object,
  Native extends EmailNativePassthrough & EmailNativeObject = EmailNativePassthrough,
>(
  options: JsonProviderOptions<Name, TPayload, Native>,
): EmailAdapter<Name, { baseUrl: string }, unknown, Native> {
  const rules: MessageRules | undefined = options.rules;
  const url = `${options.baseUrl}${options.endpoint}`;

  return {
    name: options.name,
    capabilities: BUILT_IN_ADAPTER_CAPABILITIES[options.name],
    validate: builtInValidator(options.name, rules),
    raw: { baseUrl: options.baseUrl },
    async send(message, context) {
      const safeMessage = snapshotMessageForSend(message);

      validateBuiltInSnapshot(options.name, safeMessage, rules);
      const fetcher = options.fetch ?? fetch;
      const native = context.native;
      const payload = await options.buildPayload(safeMessage, native);
      const headers = { "Content-Type": "application/json", ...options.headers() };

      const requestHeaders = native?.headers
        ? withNativeRequestHeaders(options.name, headers, native.headers)
        : headers;

      const requestBody = JSON.stringify(native?.body ? { ...payload, ...native.body } : payload);

      const response = await fetcher(url, {
        method: "POST",
        signal: context.signal,
        // A followed redirect can hand the credentials and message to another host, or turn the
        // send into a GET whose 200 reads as success. Cloudflare Workers reject "error", so a
        // redirect comes back as a 3xx response and fails below.
        redirect: "manual",
        headers: requestHeaders,
        body: requestBody,
      });

      if (!response.ok) {
        const body = await readErrorBody(response);
        throw new EmailProviderError(httpErrorMessage(options.name, response.status, body), {
          provider: options.name,
          status: response.status,
          retryable: isRetryableStatus(response.status),
          delivery: httpErrorDelivery(response.status),
        });
      }

      const body = await readJsonBody(response);

      const result = options.parseResponse?.(body, safeMessage, response, requestBody) ?? {
        adapter: options.name,
        raw: body,
      };

      return normalizeAdapterResult(options.name, result);
    },
  };
}

/** Return the first of `keys` whose value on a JSON object is a string. */
export function firstString(record: JsonValue | undefined, keys: readonly string[]) {
  for (const key of keys) {
    const value = jsonString(record, key);

    if (value !== undefined) {
      return value;
    }
  }

  return undefined;
}
