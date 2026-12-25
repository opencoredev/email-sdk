# @opencoredev/convex-email

## 7.0.0

### Minor Changes

- 44548f0: Add experimental Convex support for Email SDK workflows at `@opencoredev/convex-email/workflows`. A new `workflowRuns` table with revision-checked `workflows:*` functions backs `convexWorkflowStore`, `convexWorkflowScheduler` uses `ctx.scheduler.runAt` for waits, and `convexWorkflowEmail` sends each step through the new `ConvexEmail.sendWorkflowStep` and `workflows:enqueueSend`. That mutation records each send in a new `workflowSends` table, keyed by the step's idempotency key, in the same transaction that queues the email, so a replayed step never queues a second email, even after `cleanupAfterDays` deleted the first. Records are kept while the run is active and for the new `workflowSendRetentionDays` config option (default 30) after it finishes; a send that lands after its run ended starts that clock at once. Workflow emails are deduped only through `workflowSends`, so a caller's `send` with the same idempotency key never becomes a workflow's send, and the reverse. The resume function `convexWorkflowScheduler` calls takes `{ runId, owner? }` and should call `engine.resume(runId, { owner })`, so lease-expiry jobs left by earlier claims stop instead of re-arming. Ordinary sends are unchanged. Using workflows requires the `@opencoredev/email-sdk` release that adds `createWorkflowEngine`. The entry imports only types from `@opencoredev/email-sdk/workflows`, so the component's peer range does not change for workflows. `workflows:enqueueSend` takes the app's sender handle like every other enqueue, and `sendWorkflowStep` passes the client's `sender`, so workflow emails are delivered by the app's `emailSender()` action.
- c667645: Add a Nightmail adapter (`@opencoredev/email-sdk/nightmail`) with native idempotency keys, scheduling through `sendAt`, cc, bcc, reply-to, custom headers, and attachments uploaded to Nightmail before the send with idempotency keys derived from the send's key. Add `verifyNightmailInbound` and `parseNightmailInbound` (and `handleInbound({ provider: "nightmail" })`) for Nightmail's signed `inbound`-format webhooks. `InboundEmail` gains optional `truncated` and `messageUrl` fields, which Nightmail sets when it cut a large message to fit its 512 KiB webhook limit. Also adds a `doctor --live` check that reads `GET /v1/me` without sending. The Convex component accepts `adapter: "nightmail"` with `NIGHTMAIL_API_KEY`.

### Patch Changes

- e2a2f64: The sender action passes `idempotency: "best-effort"` with each email's `idempotencyKey`. The component already deduplicates by that key, so emails keep sending through adapters without provider-side idempotency, such as SendGrid or SES, when `@opencoredev/email-sdk` rejects a strict key on those adapters.
- fd33cd8: Respect cancellation during retries and fallback, report rejected recipients accurately, and preserve display names and empty inbound headers. Workflow retries now respect their due time. Convex can link an early bounce on redelivery and finish cleaning up long event histories.
- Updated dependencies [e2a2f64]
- Updated dependencies [6b56f95]
- Updated dependencies [e2a2f64]
- Updated dependencies [e2a2f64]
- Updated dependencies [e2a2f64]
- Updated dependencies [e2a2f64]
- Updated dependencies [44548f0]
- Updated dependencies [bf7e9ef]
- Updated dependencies [e2a2f64]
- Updated dependencies [e2a2f64]
- Updated dependencies [e2a2f64]
- Updated dependencies [0b6a7fe]
- Updated dependencies [c667645]
- Updated dependencies [c77fd08]
- Updated dependencies [e2a2f64]
- Updated dependencies [926242c]
- Updated dependencies [fd33cd8]
- Updated dependencies [e2a2f64]
- Updated dependencies [e2a2f64]
- Updated dependencies [e2a2f64]
- Updated dependencies [e2a2f64]
- Updated dependencies [7938965]
- Updated dependencies [445d658]
- Updated dependencies [e2a2f64]
- Updated dependencies [e2a2f64]
- Updated dependencies [926242c]
- Updated dependencies [44548f0]
  - @opencoredev/email-sdk@4.0.0

## 6.0.0

### Major Changes

- a8975b5: Make the component deployable. Convex rejects `"use node"` modules inside components, and 5.0.0 shipped three, so `convex dev` and `convex deploy` refused every app that mounted it. The component now runs entirely in Convex's default runtime and keeps the queue, retries, cleanup, and webhook records. Provider requests, SMTP, and URL attachment fetching move into a sender action your app exports from a `"use node"` file with `emailSender()` from the new `@opencoredev/convex-email/node` entry, and `new ConvexEmail()` takes it as the required `sender` option. Adapter credentials are read from the deployment environment, so the component no longer declares environment variables and `app.use(convexEmail, { env })` mappings must be removed. `emailSender(component, { telemetry: false })` turns off Email SDK telemetry for component sends, and `emailSender(component, { env: () => ({ RESEND_API_KEY: process.env.OTHER_KEY }) })` maps differently named secrets, replacing the old per-instance `app.use` mapping. `retry()` now passes the client's current sender, so it works after the sender action is renamed. Because the sender can read every credential in the deployment environment, `exposeApi()` `send` and `sendBatch` now reject an `adapters` field: public sends use the adapters configured on the client, and callers can still pick one by name.

  Before:

  ```ts
  // convex/convex.config.ts
  app.use(convexEmail, { env: { RESEND_API_KEY: app.env.RESEND_API_KEY } });

  // convex/email.ts
  export const email = new ConvexEmail(components.convexEmail, {
    adapters: [{ kind: "resend" }],
  });
  ```

  After:

  ```ts
  // convex/convex.config.ts
  app.use(convexEmail);

  // convex/emailSender.ts
  ("use node");
  import { emailSender } from "@opencoredev/convex-email/node";
  import { components } from "./_generated/api";
  export const send = emailSender(components.convexEmail);

  // convex/email.ts
  export const email: ConvexEmail = new ConvexEmail(components.convexEmail, {
    sender: internal.emailSender.send,
    adapters: [{ kind: "resend" }],
  });
  ```

### Patch Changes

- e0ee155: Queued retries no longer fall back to another provider after an earlier attempt may have sent the email. The email records the first adapter whose outcome was unknown in the new `unknownDeliveryAdapter` field, and every later attempt, including a manual `retry`, goes only to that adapter with the same idempotency key. An outcome counts as unknown after a timeout, 5xx or network error, after any error once a request went out (such as failing to record a send the provider accepted), and when a stalled worker is recovered. Before, each queued attempt started again at the primary adapter, so a 503 followed by a 401 on the next attempt could send a second copy through the fallback adapter. The pin uses the adapter's registered name, so an adapter registered under another provider's name never receives the retry. Manual retries of emails that failed with an unknown outcome before this change are pinned the same way; if the stored adapter name matches more than one registered adapter, `retry` returns `false` instead of guessing.

  The worker also records each provider attempt before the request goes out, and does not send if it cannot. The new `dispatchedAdapter` field shows the adapter the current attempt last reached.

- c1a455b: Update Nodemailer to 10.2.1 for SMTP delivery and Zod to 4.6.7 for Convex input validation.
- Updated dependencies [bb81df3]
- Updated dependencies [e0ee155]
- Updated dependencies [dc1bda4]
- Updated dependencies [bb81df3]
- Updated dependencies [5ba46c0]
- Updated dependencies [c13c2c0]
- Updated dependencies [9f32ee0]
- Updated dependencies [3dee481]
- Updated dependencies [ceceea2]
- Updated dependencies [c1a455b]
- Updated dependencies [57d9da0]
  - @opencoredev/email-sdk@3.1.0

## 5.0.0

### Major Changes

- c96c58b: Require `@opencoredev/email-sdk` `^3.0.0`. Upgrade the SDK alongside the component; see the [v2 to v3 migration guide](https://email-sdk.dev/docs/guides/migrate/v2-to-v3).
- 7c01879: Secure webhook routes by default, harden URL attachment fetching, and type the component API.

  **Breaking: `registerRoutes()` requires webhook verification.** Calling it without `verify` now throws. Use the new verifier helpers, pass your own function, or opt out explicitly for local development.

  Before:

  ```ts
  email.registerRoutes(http, { providers: ["resend"] });
  ```

  After:

  ```ts
  import {
    resendWebhookVerifier,
    verifyByProvider,
  } from "@opencoredev/convex-email";

  email.registerRoutes(http, {
    providers: ["resend"],
    verify: verifyByProvider({
      resend: resendWebhookVerifier({
        secret: process.env.RESEND_WEBHOOK_SECRET!,
      }),
    }),
  });

  // Local development only. Logs a warning; never deploy this.
  email.registerRoutes(http, {
    providers: ["resend"],
    unsafeAllowUnverifiedWebhooks: true,
  });
  ```

  The new helpers are `resendWebhookVerifier`, `mailgunWebhookVerifier`, `postmarkBasicAuthVerifier`, and `verifyByProvider`. The Resend and Mailgun helpers check signatures with `@opencoredev/email-sdk/webhooks`. Each helper rejects requests for other providers, and `verifyByProvider` rejects providers it has no verifier for. Custom `verify` functions keep the same `{ provider, request, body, headers }` signature.

  **Fix: webhook routes now reach the component.** `worker.handleWebhook` was an internal component function, which the host app cannot call, so routes created by `registerRoutes()` failed at runtime. It is now a public component action. Component functions are only callable by the app that mounts the component, never by clients.

  **Breaking: stricter types.** `new ConvexEmail(component)` now expects the typed component API (`ConvexEmailComponentApi`, also exported as `ComponentApi` from `_generated/component`). Pass `components.convexEmail` from your generated `api` as before. Code that passed an untyped `any` reference may need a type fix. Records returned by `status`, `listEvents`, and the `exposeApi()` functions are validated with ids as strings.

  Before:

  ```ts
  const email = new ConvexEmail(components.convexEmail as any);
  ```

  After:

  ```ts
  const email = new ConvexEmail(components.convexEmail);
  ```

  **Behavior change: malformed email ids.** `status` returns `null`, `listEvents` returns `[]`, and `cancel` and `retry` return `false` for an id that is not a valid email id, instead of throwing.

  **Security: URL attachments.** The component now resolves the attachment host before every request, rejects the fetch when any resolved address is private, loopback, link-local, or otherwise non-public (including IPv4-mapped, NAT64, and 6to4 forms), and pins the connection to the checked addresses so DNS rebinding cannot redirect it. Redirects are followed manually for at most 3 hops, each checked the same way. The request asks for an uncompressed body and rejects a response with any other `Content-Encoding`, and the socket is paused while the body waits to be read so the 10 MB cap bounds memory. New errors: `Attachment "<name>" URL host could not be resolved.`, `Attachment "<name>" URL host resolves to a non-public address.`, and `Attachment "<name>" was sent with unsupported content encoding "<encoding>".`

  The package now depends on `zod`.

### Minor Changes

- 558c7e7: Add a Helo adapter (`@opencoredev/email-sdk/helo`) with native idempotency keys, an optional `channelId` for all-Channel credentials, attachments, tags, metadata, and a `doctor --live` check that authenticates without sending. Sends Helo reports as failed are non-retryable errors. The Convex component accepts `adapter: "helo"` with `HELO_API_KEY` and an optional `HELO_CHANNEL_ID`.
- 6bcfe96: Add a SendHeron adapter (`@opencoredev/email-sdk/sendheron`) with native idempotency keys, `sendAt` scheduling, attachments, and a `doctor --live` check that authenticates without sending. Suppressed sends are reported as non-retryable errors. The Convex component accepts `adapter: "sendheron"` with `SENDHERON_API_KEY`.

### Patch Changes

- Updated dependencies [6880ed6]
- Updated dependencies [558c7e7]
- Updated dependencies [ccec883]
- Updated dependencies [6bcfe96]
- Updated dependencies [84f308a]
  - @opencoredev/email-sdk@3.0.0

## 4.0.0

### Major Changes

- 32e98c9: Secure `exposeApi()` with authenticated ownership checks. Unauthenticated callers can no longer send, read, cancel, or retry email records; use `authorize` for custom tenant or operation policy, and `authorizeConfig` for explicitly authorized configuration access.

### Minor Changes

- 3b7a833: Add Microsoft Graph adapter (`graph`) for sending email through Microsoft 365 and Azure AD using the Microsoft Graph sendMail API with OAuth 2.0 client credentials flow. The adapter supports both client secret and custom `getAccessToken` options (for managed identity, certificate credentials, or external token providers), automatic token caching with refresh skew, mailbox resolution via user ID or UPN, and optional `saveToSentItems` control. Graph enforces x- prefixed custom headers only and caps combined recipients at 1,000. The adapter is available via `@opencoredev/email-sdk/graph` and through the CLI with `--adapter graph`.

### Patch Changes

- 308074d: Prevent stale recovered email workers from overwriting the active worker's result.
- 3e07cf2: Require Email SDK ^1.3.0 for the shared webhook export used by the component. SDK 1.2.0 does not provide this entry point; the accumulated SDK minor changesets introduce it in 1.3.0.
- 3e07cf2: Reuse the SDK webhook normalizer for Resend, Postmark, and Mailgun, reject malformed non-object payloads, and handle Resend delivery headers case-insensitively while preserving optional application verification and generic-provider compatibility.
- bcf0306: Harden remote attachment downloads by validating every redirect, limiting redirects and response size, and applying a fetch timeout.
- Updated dependencies [3b7a833]
- Updated dependencies [3e07cf2]
- Updated dependencies [bcf0306]
- Updated dependencies [9a40f72]
- Updated dependencies [97ab553]
- Updated dependencies [3e07cf2]
- Updated dependencies [4381362]
- Updated dependencies [e0827a3]
- Updated dependencies [3e07cf2]
- Updated dependencies [14a6dc0]
  - @opencoredev/email-sdk@2.0.0

## 3.0.0

### Minor Changes

- 92d4fb6: Add a Lettr adapter for transactional sends through Lettr's REST API. Convex Email now preserves normalized provider failure metadata and does not retry non-retryable delivery failures.

### Patch Changes

- Updated dependencies [3b46d04]
- Updated dependencies [92d4fb6]
  - @opencoredev/email-sdk@1.2.0

## 2.0.0

### Minor Changes

- e555af3: Support every built-in Email SDK adapter in the Convex component, including Lettermint, JetEmail, and Primitive.

  Adapter configuration is now driven by a single registry (`src/shared/adapters.ts`) that declares each adapter's options, default environment variables, and which fields may be set inline. The wire validators, the `ConvexEmailAdapterConfig` union, the component's declared environment, and runtime option resolution are all derived from that registry, so a new adapter needs one registry entry plus one factory line rather than four parallel edits.

  The wire format is unchanged for existing adapters. `LOOPS_TRANSACTIONAL_ID` is now declared in the component environment, so the Loops adapter can actually read it.

### Patch Changes

- Updated dependencies [6430485]
  - @opencoredev/email-sdk@1.1.0

## 1.0.1

### Patch Changes

- 1eaa029: License the SDK packages under MIT. Future cloud application code remains AGPL-3.0-only.
- Updated dependencies [1eaa029]
  - @opencoredev/email-sdk@1.0.1

## 1.0.0

### Minor Changes

- 86d54a4: Publish the Convex component with durable multi-provider email queues, reactive status, webhook history, test-mode redirection, and manual recovery for terminal failures.

### Patch Changes

- Updated dependencies [86d54a4]
  - @opencoredev/email-sdk@1.0.0

## 0.1.0

### Minor Changes

- c80935f: Add the Convex Email component package with durable queued sends, retries, fallback adapters, idempotency, webhook ingestion, and test-mode delivery controls.

  Ship the component alongside a patch SDK release so the docs, package entrypoints, and provider surface move forward as `0.6.1` instead of a larger version jump.

### Patch Changes

- Updated dependencies [c80935f]
  - @opencoredev/email-sdk@0.6.1
