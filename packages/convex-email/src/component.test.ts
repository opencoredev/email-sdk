import { afterEach, describe, expect, test } from "bun:test";
import { convexTest, type TestConvex } from "convex-test";

import { api } from "./component/_generated/api.js";
import schema from "./component/schema.js";
import { buildEmailClient, gateDispatch } from "./node/providers.js";
import { memoryAdapter } from "@opencoredev/email-sdk/testing";
import {
  BROKEN_ENV_SENDER,
  MAPPED_SENDER,
  modules,
  RENAMED_SENDER,
  replacementSenderCalls,
  SENDER,
} from "../test-support/sender.js";

function createTest() {
  return convexTest(schema, modules);
}

async function flushScheduled(t: TestConvex<typeof schema>) {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await t.finishInProgressScheduledFunctions();
}

const nativeFetch = globalThis.fetch;

const message = {
  from: "Acme <hello@example.com>",
  to: "ada@example.com",
  subject: "Welcome",
  text: "Your account is ready.",
};

async function sendToSent(t: TestConvex<typeof schema>) {
  const emailId = await t.mutation(api.lib.enqueue, {
    sender: SENDER,
    ...message,
    adapters: [{ kind: "memory" }],
    adapter: "memory",
    maxAttempts: 1,
  });

  await flushScheduled(t);

  const status = await t.query(api.lib.status, { emailId });

  if (status?.status !== "sent" || !status.providerMessageId) {
    throw new Error("Expected the memory adapter send to reach sent.");
  }

  return { emailId, providerMessageId: status.providerMessageId };
}

describe("convex-email component", () => {
  test("a sender's env mapping supplies the credential instead of the default variable", async () => {
    const t = createTest();
    const authorizations: (string | null)[] = [];

    process.env.RESEND_API_KEY = "default-key";
    process.env.MAPPED_RESEND_KEY = "mapped-key";
    globalThis.fetch = async (_input, init) => {
      authorizations.push(new Headers(init?.headers).get("authorization"));

      return new Response(JSON.stringify({ id: "mapped-message" }), { status: 200 });
    };

    try {
      const emailId = await t.mutation(api.lib.enqueue, {
        sender: MAPPED_SENDER,
        ...message,
        adapters: [{ kind: "resend", baseUrl: "https://resend.example.test" }],
        adapter: "resend",
        maxAttempts: 1,
      });

      await flushScheduled(t);

      expect((await t.query(api.lib.status, { emailId }))?.status).toBe("sent");
      expect(authorizations).toEqual(["Bearer mapped-key"]);
    } finally {
      delete process.env.MAPPED_RESEND_KEY;
    }
  });

  test("a throwing env mapping fails the attempt instead of leaving the email queued", async () => {
    const t = createTest();

    const emailId = await t.mutation(api.lib.enqueue, {
      sender: BROKEN_ENV_SENDER,
      ...message,
      adapters: [{ kind: "memory" }],
      adapter: "memory",
      maxAttempts: 1,
    });

    await flushScheduled(t);

    expect(await t.query(api.lib.status, { emailId })).toMatchObject({
      status: "failed",
      attemptCount: 1,
      lastError: "Secret store unavailable.",
    });
  });

  test("a manual retry registers and uses the client's current sender", async () => {
    const t = createTest();

    // No LETTERMINT_API_TOKEN, so the only attempt fails and the email ends failed.
    const emailId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      adapters: [{ kind: "lettermint" }],
      adapter: "lettermint",
      maxAttempts: 1,
    });

    await flushScheduled(t);
    expect((await t.query(api.lib.status, { emailId }))?.status).toBe("failed");

    replacementSenderCalls.length = 0;
    expect(await t.mutation(api.lib.retry, { emailId, sender: RENAMED_SENDER })).toBe(true);
    await flushScheduled(t);

    expect(replacementSenderCalls).toEqual([emailId]);
  });

  afterEach(() => {
    globalThis.fetch = nativeFetch;
    delete process.env.LETTR_API_KEY;
    delete process.env.RESEND_API_KEY;
    delete process.env.POSTMARK_SERVER_TOKEN;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PORT;
    delete process.env.SMTP_SECURE;
  });

  test("queues a memory-adapter email and records sent status", async () => {
    const t = createTest();

    const emailId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      adapters: [{ kind: "memory" }],
      adapter: "memory",
      maxAttempts: 1,
    });

    await flushScheduled(t);

    const status = await t.query(api.lib.status, { emailId });
    const events = await t.query(api.lib.listEvents, { emailId });

    expect(status).toMatchObject({
      status: "sent",
      attemptedAdapters: ["memory"],
      providerMessageId: expect.any(String),
    });
    expect(events.map((event) => event.type)).toEqual([
      "queued",
      "processing",
      "provider_attempt",
      "sent",
    ]);
  });

  test("marks emails failed when no adapter can be built", async () => {
    const t = createTest();

    const emailId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      adapters: [],
      maxAttempts: 1,
    });

    await flushScheduled(t);

    const status = await t.query(api.lib.status, { emailId });
    const events = await t.query(api.lib.listEvents, { emailId });

    expect(status).toMatchObject({
      status: "failed",
      lastError: "Convex Email requires at least one adapter configuration.",
    });
    expect(events.map((event) => event.type)).toContain("failed");
  });

  test("manually retries a failed email and records a new retry cycle", async () => {
    const t = createTest();

    const emailId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      adapters: [],
      maxAttempts: 1,
    });

    await flushScheduled(t);

    expect(await t.mutation(api.lib.retry, { emailId, sender: SENDER })).toBe(true);
    await flushScheduled(t);

    const status = await t.query(api.lib.status, { emailId });
    const events = await t.query(api.lib.listEvents, { emailId });

    expect(status).toMatchObject({
      status: "failed",
      attemptCount: 1,
      lastError: "Convex Email requires at least one adapter configuration.",
    });
    expect(events.map((event) => event.type)).toEqual([
      "queued",
      "processing",
      "failed",
      "retry_scheduled",
      "processing",
      "failed",
    ]);
    const sent = await sendToSent(t);
    expect(await t.mutation(api.lib.retry, { emailId: sent.emailId, sender: SENDER })).toBe(false);
  });

  test("returns the existing email id for duplicate idempotency keys", async () => {
    const t = createTest();

    const firstId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      idempotencyKey: "welcome:ada@example.com",
      adapters: [{ kind: "memory" }],
      adapter: "memory",
    });

    const secondId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      subject: "Duplicate",
      idempotencyKey: "welcome:ada@example.com",
      adapters: [{ kind: "memory" }],
      adapter: "memory",
    });

    expect(secondId).toBe(firstId);
  });

  test("scopes public API idempotency keys to their stamped owner", async () => {
    const t = createTest();
    const enqueueOwned = api.lib.enqueueOwned;

    const email = {
      ...message,
      idempotencyKey: "welcome",
      adapters: [{ kind: "memory" }],
      adapter: "memory",
    };

    const firstId = await t.mutation(enqueueOwned, { sender: SENDER, email, ownerId: "user_1" });

    const sameOwnerId = await t.mutation(enqueueOwned, {
      sender: SENDER,
      email,
      ownerId: "user_1",
    });

    const anotherOwnerId = await t.mutation(enqueueOwned, {
      sender: SENDER,
      email,
      ownerId: "user_2",
    });

    expect(sameOwnerId).toBe(firstId);
    expect(anotherOwnerId).not.toBe(firstId);
  });

  test("enqueues owner-stamped batches atomically and preserves the batch limit", async () => {
    const t = createTest();
    const enqueueOwnedBatch = api.lib.enqueueOwnedBatch;

    const email = {
      ...message,
      adapters: [{ kind: "memory" }],
      adapter: "memory",
    };

    await expect(
      t.mutation(enqueueOwnedBatch, {
        sender: SENDER,
        ownerId: "user_1",
        messages: Array.from({ length: 101 }, () => email),
      }),
    ).rejects.toThrow("at most 100");

    const ids = await t.mutation(enqueueOwnedBatch, {
      sender: SENDER,
      ownerId: "user_1",
      messages: [email, { ...email, to: "grace@example.com" }],
    });

    expect(ids).toHaveLength(2);
    expect((await t.query(api.lib.status, { emailId: ids[0] }))?.ownerId).toBe("user_1");
  });

  test("enqueues a batch, applies config defaults, and returns ids in order", async () => {
    const t = createTest();

    await t.mutation(api.lib.setConfig, {
      config: { defaultFrom: "Ops <ops@example.com>" },
    });

    const ids = await t.mutation(api.lib.enqueueBatch, {
      sender: SENDER,
      messages: [
        {
          to: "a@example.com",
          subject: "One",
          text: "1",
          adapters: [{ kind: "memory" }],
          adapter: "memory",
        },
        {
          to: "b@example.com",
          subject: "Two",
          text: "2",
          adapters: [{ kind: "memory" }],
          adapter: "memory",
        },
      ],
    });

    expect(ids).toHaveLength(2);
    await flushScheduled(t);

    const first = await t.query(api.lib.status, { emailId: ids[0] });
    const second = await t.query(api.lib.status, { emailId: ids[1] });

    expect(first?.message).toMatchObject({ from: "Ops <ops@example.com>", to: "a@example.com" });
    expect(second?.message).toMatchObject({ from: "Ops <ops@example.com>", to: "b@example.com" });
    expect(first?.status).toBe("sent");
    expect(second?.status).toBe("sent");
  });

  test("deduplicates idempotency keys inside one batch", async () => {
    const t = createTest();

    const ids = await t.mutation(api.lib.enqueueBatch, {
      sender: SENDER,
      messages: [
        {
          ...message,
          idempotencyKey: "batch:ada",
          adapters: [{ kind: "memory" }],
          adapter: "memory",
        },
        {
          ...message,
          subject: "Duplicate",
          idempotencyKey: "batch:ada",
          adapters: [{ kind: "memory" }],
          adapter: "memory",
        },
      ],
    });

    expect(ids[1]).toBe(ids[0]);
  });

  test("limits batch size to avoid mutation operation blowups", async () => {
    const t = createTest();

    await expect(
      t.mutation(api.lib.enqueueBatch, {
        sender: SENDER,
        messages: Array.from({ length: 101 }, () => ({
          ...message,
          adapters: [{ kind: "memory" }],
          adapter: "memory",
        })),
      }),
    ).rejects.toThrow("sendBatch accepts at most 100 messages");
  });

  test("test mode redirects recipients and strips copied recipients", async () => {
    const t = createTest();

    await t.mutation(api.lib.setConfig, {
      config: {
        testMode: true,
        sandboxTo: ["dev@example.test"],
        defaultFrom: "Ops <ops@example.com>",
      },
    });

    const emailId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      to: "real@example.com",
      cc: "cc@example.com",
      bcc: "bcc@example.com",
      subject: "Sandbox",
      text: "Redirect me.",
      adapters: [{ kind: "memory" }],
      adapter: "memory",
    });

    const status = await t.query(api.lib.status, { emailId });

    expect(status?.message).toMatchObject({
      from: "Ops <ops@example.com>",
      to: ["dev@example.test"],
      metadata: { convexEmailTestMode: true },
    });
    expect(status?.message.cc).toBeUndefined();
    expect(status?.message.bcc).toBeUndefined();
  });

  test("test mode requires sandbox recipients", async () => {
    const t = createTest();

    await t.mutation(api.lib.setConfig, {
      config: {
        testMode: true,
        defaultFrom: "Ops <ops@example.com>",
      },
    });

    await expect(
      t.mutation(api.lib.enqueue, {
        sender: SENDER,
        to: "real@example.com",
        subject: "Sandbox",
        text: "This should not send.",
        adapters: [{ kind: "memory" }],
        adapter: "memory",
      }),
    ).rejects.toThrow("testMode is enabled but sandboxTo is not configured");
  });

  test("requires from or a configured defaultFrom", async () => {
    const t = createTest();

    await expect(
      t.mutation(api.lib.enqueue, {
        sender: SENDER,
        to: "ada@example.com",
        subject: "No sender",
        text: "Missing from.",
        adapters: [{ kind: "memory" }],
        adapter: "memory",
      }),
    ).rejects.toThrow("Provide `from` when sending email or configure `defaultFrom`");
  });

  test("cancels queued emails and refuses everything else", async () => {
    const t = createTest();

    const emailId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      adapters: [{ kind: "memory" }],
      adapter: "memory",
    });

    const canceled = await t.mutation(api.lib.cancel, { emailId });
    const again = await t.mutation(api.lib.cancel, { emailId });
    await flushScheduled(t);

    const status = await t.query(api.lib.status, { emailId });
    const events = await t.query(api.lib.listEvents, { emailId });

    expect(canceled).toBe(true);
    expect(again).toBe(false);
    expect(status?.status).toBe("canceled");
    expect(events.map((event) => event.type)).toEqual(["queued", "canceled"]);
  });

  test("retries with backoff and fails once attempts are exhausted", async () => {
    const t = createTest();
    delete process.env.RESEND_API_KEY;

    const emailId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      adapters: [{ kind: "resend" }],
      adapter: "resend",
      maxAttempts: 2,
      retryBaseMs: 0,
    });

    await flushScheduled(t);
    await flushScheduled(t);
    await flushScheduled(t);

    const status = await t.query(api.lib.status, { emailId });
    const events = await t.query(api.lib.listEvents, { emailId });
    const types = events.map((event) => event.type);

    expect(status).toMatchObject({
      status: "failed",
      attemptCount: 2,
      lastError: expect.stringContaining("RESEND_API_KEY"),
    });
    expect(types).toEqual(["queued", "processing", "retry_scheduled", "processing", "failed"]);
  });

  test("does not retry a non-retryable partial provider failure", async () => {
    const t = createTest();
    let requests = 0;
    process.env.LETTR_API_KEY = "test-key";
    globalThis.fetch = async () => {
      requests += 1;

      return Response.json({
        data: { request_id: "lttr_partial", accepted: 1, rejected: 1 },
      });
    };

    const emailId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      to: ["ada@example.com", "linus@example.com"],
      adapters: [{ kind: "lettr" }],
      adapter: "lettr",
      maxAttempts: 3,
      retryBaseMs: 0,
    });

    await flushScheduled(t);

    const status = await t.query(api.lib.status, { emailId });
    const events = await t.query(api.lib.listEvents, { emailId });

    expect(requests).toBe(1);
    expect(status).toMatchObject({
      status: "failed",
      attemptCount: 1,
      lastError: "All configured email adapters failed.",
      providerMessageId: "lttr_partial",
      providerFailure: {
        adapter: "lettr",
        requestId: "lttr_partial",
        retryable: false,
        delivery: "unknown",
        acceptedCount: 1,
        rejectedCount: 1,
      },
    });
    expect(events.map((event) => event.type)).toEqual([
      "queued",
      "processing",
      "provider_attempt",
      "failed",
    ]);
    expect(events.at(-1)).toMatchObject({
      adapter: "lettr",
      providerMessageId: "lttr_partial",
      payload: {
        providerFailure: {
          acceptedCount: 1,
          rejectedCount: 1,
        },
      },
    });
  });

  test("retries a retryable provider failure", async () => {
    const t = createTest();
    let requests = 0;
    process.env.LETTR_API_KEY = "test-key";
    globalThis.fetch = async () => {
      requests += 1;

      return Response.json({ message: "Email transmission failed." }, { status: 502 });
    };

    const emailId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      adapters: [{ kind: "lettr" }],
      adapter: "lettr",
      maxAttempts: 2,
      retryBaseMs: 0,
    });

    await flushScheduled(t);
    await flushScheduled(t);

    const status = await t.query(api.lib.status, { emailId });
    const events = await t.query(api.lib.listEvents, { emailId });

    expect(requests).toBe(2);
    expect(status).toMatchObject({ status: "failed", attemptCount: 2 });
    expect(events.map((event) => event.type)).toEqual([
      "queued",
      "processing",
      "provider_attempt",
      "retry_scheduled",
      "processing",
      "provider_attempt",
      "failed",
    ]);
  });

  test("falls back after a definite provider rejection", async () => {
    const t = createTest();
    let requests = 0;
    process.env.RESEND_API_KEY = "test-key";
    globalThis.fetch = async () => {
      requests += 1;

      return Response.json({ message: "Invalid API key" }, { status: 401 });
    };

    const emailId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      adapters: [{ kind: "resend" }, { kind: "memory" }],
      adapter: "resend",
      fallbackAdapters: ["memory"],
      idempotencyKey: "fallback-after-401",
      maxAttempts: 2,
      retryBaseMs: 0,
    });

    await flushScheduled(t);

    const status = await t.query(api.lib.status, { emailId });

    expect(requests).toBe(1);
    expect(status).toMatchObject({ status: "sent", attemptedAdapters: ["resend", "memory"] });
    expect(status?.unknownDeliveryAdapter).toBeUndefined();
  });

  test("never falls back after an earlier queued attempt left delivery unknown", async () => {
    const t = createTest();
    const statuses = [503, 401];
    let requests = 0;
    process.env.RESEND_API_KEY = "test-key";
    globalThis.fetch = async () => {
      const status = statuses[requests] ?? 401;
      requests += 1;

      return Response.json({ message: "Provider error" }, { status });
    };

    const emailId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      adapters: [{ kind: "resend" }, { kind: "memory" }],
      adapter: "resend",
      fallbackAdapters: ["memory"],
      idempotencyKey: "no-fallback-after-503",
      maxAttempts: 2,
      retryBaseMs: 0,
    });

    await flushScheduled(t);
    await flushScheduled(t);

    const status = await t.query(api.lib.status, { emailId });

    // The 503 may have been accepted, so the 401 on the queued retry must not reach the backup.
    expect(requests).toBe(2);
    expect(status).toMatchObject({
      status: "failed",
      attemptCount: 2,
      attemptedAdapters: ["resend"],
      unknownDeliveryAdapter: "resend",
    });
  });

  test("does not send when the attempt cannot be recorded", async () => {
    let requests = 0;
    process.env.RESEND_API_KEY = "test-key";
    globalThis.fetch = async () => {
      requests += 1;

      return Response.json({ id: "email_1" });
    };

    const client = buildEmailClient({
      adapters: [{ kind: "resend" }],
      defaultAdapter: "resend",
      async recordAttempt() {
        throw new Error("record failed");
      },
    });

    await expect(client.send(message)).rejects.toThrow();
    expect(requests).toBe(0);
  });

  test("stale recovery pins the adapter the current lease reached, not the oldest in history", async () => {
    const t = createTest();
    const originalNow = Date.now;
    const startedAt = 1_000;

    Date.now = () => startedAt;

    try {
      const emailId = await t.mutation(api.lib.enqueue, {
        sender: SENDER,
        ...message,
        adapters: [{ kind: "resend" }, { kind: "memory" }],
        adapter: "resend",
        fallbackAdapters: ["memory"],
        idempotencyKey: "stale-pin",
        maxAttempts: 3,
      });

      // Lease 1 tried resend (rejected) and then memory, and failed with a proven not_sent.
      await t.mutation(api.lib.markProcessing, { emailId });
      await t.mutation(api.lib.recordProviderAttempt, {
        emailId,
        processingLease: 1,
        adapter: "resend",
        attempt: 1,
      });
      await t.mutation(api.lib.recordProviderAttempt, {
        emailId,
        processingLease: 1,
        adapter: "memory",
        attempt: 1,
      });
      await t.mutation(api.lib.markFailedOrRetry, {
        emailId,
        processingLease: 1,
        error: "rejected",
        retryable: true,
      });

      // Convex can advance transaction time even while the test clock is frozen.
      const queued = await t.query(api.lib.status, { emailId });

      if (queued?.nextAttemptAt === undefined) throw new Error("Expected a scheduled retry.");

      const retryAt = queued.nextAttemptAt;

      expect(retryAt).toBe(queued.updatedAt + 1_000);

      Date.now = () => retryAt - 1;
      expect(await t.mutation(api.lib.markProcessing, { emailId })).toBeNull();
      Date.now = () => retryAt;

      // Lease 2 reached resend and then the worker stopped.
      expect(await t.mutation(api.lib.markProcessing, { emailId })).toMatchObject({ processingLease: 2 });
      await t.mutation(api.lib.recordProviderAttempt, {
        emailId,
        processingLease: 2,
        adapter: "resend",
        attempt: 1,
      });
      Date.now = () => retryAt + 10 * 60 * 1_000 + 1;
      await t.mutation(api.lib.processDueEmails, { limit: 25 });

      const status = await t.query(api.lib.status, { emailId });

      expect(status?.attemptedAdapters).toEqual(["resend", "memory"]);
      expect(status?.unknownDeliveryAdapter).toBe("resend");
    } finally {
      Date.now = originalNow;
    }
  });

  test("a manual retry after a stalled send without an idempotency key never falls back", async () => {
    const t = createTest();
    const originalNow = Date.now;
    const startedAt = 1_000;
    let requests = 0;
    process.env.RESEND_API_KEY = "test-key";
    globalThis.fetch = async () => {
      requests += 1;

      return Response.json({ message: "Invalid API key" }, { status: 401 });
    };

    Date.now = () => startedAt;

    try {
      const emailId = await t.mutation(api.lib.enqueue, {
        sender: SENDER,
        ...message,
        adapters: [{ kind: "resend" }, { kind: "memory" }],
        adapter: "resend",
        fallbackAdapters: ["memory"],
        maxAttempts: 1,
        retryBaseMs: 0,
      });

      await t.mutation(api.lib.markProcessing, { emailId });
      await t.mutation(api.lib.recordProviderAttempt, {
        emailId,
        processingLease: 1,
        adapter: "resend",
        attempt: 1,
      });
      Date.now = () => startedAt + 10 * 60 * 1_000 + 1;
      await t.mutation(api.lib.processDueEmails, { limit: 25 });

      expect(await t.query(api.lib.status, { emailId })).toMatchObject({
        status: "failed",
        unknownDeliveryAdapter: "resend",
      });

      Date.now = originalNow;
      expect(await t.mutation(api.lib.retry, { emailId, sender: SENDER })).toBe(true);
      await flushScheduled(t);

      const status = await t.query(api.lib.status, { emailId });

      // The enqueue's own scheduled run also wakes here, so Resend may see two requests; the
      // memory fallback would have marked the email sent.
      expect(requests).toBeGreaterThan(0);
      expect(status).toMatchObject({ status: "failed", attemptedAdapters: ["resend"] });
    } finally {
      Date.now = originalNow;
    }
  });

  test("a manual retry keeps an unknown outcome recorded before the pin field existed", async () => {
    const t = createTest();
    let requests = 0;
    process.env.RESEND_API_KEY = "test-key";
    globalThis.fetch = async () => {
      requests += 1;

      return Response.json({ message: "Invalid API key" }, { status: 401 });
    };

    const emailId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      adapters: [{ kind: "resend" }, { kind: "memory" }],
      adapter: "resend",
      fallbackAdapters: ["memory"],
      maxAttempts: 1,
      retryBaseMs: 0,
    });

    await t.run(async (ctx) => {
      const id = ctx.db.normalizeId("emails", emailId);

      if (!id) throw new Error("Expected a component email id.");

      await ctx.db.patch(id, {
        status: "failed",
        providerFailure: { adapter: "resend", retryable: true, delivery: "unknown" },
      });
    });

    expect(await t.mutation(api.lib.retry, { emailId, sender: SENDER })).toBe(true);
    await flushScheduled(t);

    const status = await t.query(api.lib.status, { emailId });

    expect(requests).toBe(1);
    expect(status).toMatchObject({ status: "failed", unknownDeliveryAdapter: "resend" });
    expect(status?.attemptedAdapters).not.toContain("memory");
  });

  test("pins the registered adapter name even when another adapter is aliased to the factory name", async () => {
    const t = createTest();
    const requests = { resend: 0, postmark: 0 };
    process.env.RESEND_API_KEY = "test-key";
    process.env.POSTMARK_SERVER_TOKEN = "test-token";
    globalThis.fetch = async (input) => {
      const url = String(input instanceof Request ? input.url : input);

      if (url.includes("postmarkapp.com")) {
        requests.postmark += 1;

        return Response.json({ MessageID: "pm-1", ErrorCode: 0, Message: "OK" });
      }

      requests.resend += 1;

      return Response.json({ message: "Unavailable" }, { status: 503 });
    };

    // Resend is registered as "primary"; Postmark is registered under Resend's factory name.
    const emailId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      adapters: [
        { kind: "resend", name: "primary" },
        { kind: "postmark", name: "resend" },
      ],
      adapter: "primary",
      fallbackAdapters: ["resend"],
      idempotencyKey: "alias-pin",
      maxAttempts: 2,
      retryBaseMs: 0,
    });

    await flushScheduled(t);
    await flushScheduled(t);

    const status = await t.query(api.lib.status, { emailId });

    expect(requests.resend).toBe(2);
    expect(requests.postmark).toBe(0);
    expect(status).toMatchObject({ status: "failed", unknownDeliveryAdapter: "primary" });
  });

  test("refuses a manual retry when an older unknown outcome names an ambiguous adapter", async () => {
    const t = createTest();

    const emailId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      adapters: [
        { kind: "resend", name: "primary" },
        { kind: "postmark", name: "resend" },
      ],
      adapter: "primary",
      fallbackAdapters: ["resend"],
      maxAttempts: 1,
    });

    await t.run(async (ctx) => {
      const id = ctx.db.normalizeId("emails", emailId);

      if (!id) throw new Error("Expected a component email id.");

      await ctx.db.patch(id, {
        status: "failed",
        providerFailure: { adapter: "resend", retryable: true, delivery: "unknown" },
      });
    });

    expect(await t.mutation(api.lib.retry, { emailId, sender: SENDER })).toBe(false);
    expect(await t.query(api.lib.status, { emailId })).toMatchObject({ status: "failed" });
  });

  test("the dispatch gate keeps a renamed memory adapter marked as a test adapter", () => {
    const marker = Symbol.for("@opencoredev/email-sdk/test-adapter-send");
    const backup = { ...memoryAdapter(), name: "backup" };
    const gated = gateDispatch(backup, async () => {});

    expect(marker in backup.send).toBe(true);
    expect(marker in gated.send).toBe(true);
  });

  test("setConfig replaces the stored config instead of merging", async () => {
    const t = createTest();

    await t.mutation(api.lib.setConfig, {
      config: { defaultFrom: "Ops <ops@example.com>", cleanupAfterDays: 30 },
    });
    await t.mutation(api.lib.setConfig, {
      config: { testMode: true, sandboxTo: ["dev@example.test"] },
    });

    const config = await t.query(api.lib.getConfig, {});

    expect(config).toMatchObject({ testMode: true, sandboxTo: ["dev@example.test"] });
    expect(config?.defaultFrom).toBeUndefined();
    expect(config?.cleanupAfterDays).toBeUndefined();
  });

  test("rejects non-object webhook JSON for known providers", async () => {
    const t = createTest();

    for (const provider of ["resend", "postmark", "mailgun"]) {
      for (const body of ["null", "[]", "true", "malformed"]) {
        await expect(
          t.action(api.worker.handleWebhook, { provider, body, headers: {} }),
        ).rejects.toThrow();
      }
    }
  });

  test("deduplicates Resend delivery headers case-insensitively", async () => {
    const t = createTest();

    const args = {
      provider: "resend",
      headers: { "Svix-Id": "case-id" },
      body: '{"type":"email.opened"}',
    };

    expect(await t.action(api.worker.handleWebhook, args)).toEqual({ ok: true });
    expect(await t.action(api.worker.handleWebhook, { ...args, body: args.body + " " })).toEqual({
      ok: true,
      duplicate: true,
    });
  });

  test("retains generic provider compatibility", async () => {
    const t = createTest();

    const args = {
      provider: "custom",
      headers: {},
      body: '{"eventId":"custom-event","event":"delivered","messageId":"m"}',
    };

    expect(await t.action(api.worker.handleWebhook, args)).toEqual({ ok: true });
    expect(await t.action(api.worker.handleWebhook, args)).toEqual({ ok: true, duplicate: true });
  });

  test("records duplicate webhook deliveries idempotently", async () => {
    const t = createTest();

    const args = {
      provider: "resend",
      headers: { "svix-id": "evt_duplicate" },
      body: JSON.stringify({ data: { email_id: "msg_123" } }),
    };

    const first = await t.action(api.worker.handleWebhook, args);
    const second = await t.action(api.worker.handleWebhook, args);

    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true, duplicate: true });
  });

  test("an early bounce links once when redelivered after the provider id is known", async () => {
    const t = createTest();

    const emailId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      adapters: [{ kind: "resend" }],
      adapter: "resend",
    });

    await t.mutation(api.lib.markProcessing, { emailId });

    const bounce = {
      provider: "resend",
      headers: { "svix-id": "bounce" },
      body: JSON.stringify({ type: "email.bounced", data: { email_id: "msg" } }),
    };

    expect(await t.action(api.worker.handleWebhook, bounce)).toEqual({ ok: true });
    await t.mutation(api.lib.markSent, {
      emailId,
      processingLease: 1,
      response: { adapter: "resend", id: "msg" },
    });

    for (let retry = 0; retry < 2; retry += 1) {
      expect(await t.action(api.worker.handleWebhook, bounce)).toEqual({ ok: true, duplicate: true });
    }

    const events = await t.query(api.lib.listEvents, { emailId });

    expect(events.filter((event) => event.type === "webhook")).toHaveLength(1);
    expect((await t.query(api.lib.status, { emailId }))?.deliveryStatus).toBe("bounced");
    expect(await t.run((ctx) => ctx.db.query("webhookDeliveries").collect())).toMatchObject([
      { emailId, deliveryId: "bounce" },
    ]);
  });

  test("deduplicates generic webhooks without provider delivery ids", async () => {
    const t = createTest();

    const args = {
      provider: "postmark",
      headers: {},
      body: JSON.stringify({ type: "delivered", message_id: "msg_generic" }),
    };

    const first = await t.action(api.worker.handleWebhook, args);
    const second = await t.action(api.worker.handleWebhook, args);

    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true, duplicate: true });
  });

  test("delivered webhooks set deliveryStatus on the matching email", async () => {
    const t = createTest();
    const { emailId, providerMessageId } = await sendToSent(t);

    await t.action(api.worker.handleWebhook, {
      provider: "resend",
      headers: { "svix-id": "evt_delivered" },
      body: JSON.stringify({ type: "email.delivered", data: { email_id: providerMessageId } }),
    });

    const status = await t.query(api.lib.status, { emailId });
    const events = await t.query(api.lib.listEvents, { emailId });

    expect(status).toMatchObject({
      status: "sent",
      deliveryStatus: "delivered",
      deliveredAt: expect.any(Number),
    });
    expect(events.map((event) => event.type)).toContain("webhook");
  });

  test("bounces stick even when a late delivered webhook arrives", async () => {
    const t = createTest();
    const { emailId, providerMessageId } = await sendToSent(t);

    await t.action(api.worker.handleWebhook, {
      provider: "resend",
      headers: { "svix-id": "evt_bounced" },
      body: JSON.stringify({ type: "email.bounced", data: { email_id: providerMessageId } }),
    });
    await t.action(api.worker.handleWebhook, {
      provider: "resend",
      headers: { "svix-id": "evt_late_delivered" },
      body: JSON.stringify({ type: "email.delivered", data: { email_id: providerMessageId } }),
    });

    const status = await t.query(api.lib.status, { emailId });

    expect(status?.deliveryStatus).toBe("bounced");
    expect(status?.deliveredAt).toBeUndefined();
  });

  test("unknown webhook events are recorded without touching deliveryStatus", async () => {
    const t = createTest();
    const { emailId, providerMessageId } = await sendToSent(t);

    await t.action(api.worker.handleWebhook, {
      provider: "resend",
      headers: { "svix-id": "evt_opened" },
      body: JSON.stringify({ type: "email.opened", data: { email_id: providerMessageId } }),
    });

    const status = await t.query(api.lib.status, { emailId });
    const events = await t.query(api.lib.listEvents, { emailId });

    expect(status?.deliveryStatus).toBeUndefined();
    expect(events.map((event) => event.type)).toContain("webhook");
  });

  test("normalizes Postmark-style webhooks through MessageID", async () => {
    const t = createTest();
    const { emailId, providerMessageId } = await sendToSent(t);

    await t.action(api.worker.handleWebhook, {
      provider: "postmark",
      headers: {},
      body: JSON.stringify({ RecordType: "Bounce", MessageID: providerMessageId }),
    });

    const status = await t.query(api.lib.status, { emailId });

    expect(status?.deliveryStatus).toBe("bounced");
  });

  test("Postmark hard bounces stick even when a late Delivery arrives", async () => {
    const t = createTest();
    const { emailId, providerMessageId } = await sendToSent(t);

    await t.action(api.worker.handleWebhook, {
      provider: "postmark",
      headers: {},
      body: JSON.stringify({
        RecordType: "Bounce",
        Type: "HardBounce",
        ID: 42,
        MessageID: providerMessageId,
      }),
    });
    await t.action(api.worker.handleWebhook, {
      provider: "postmark",
      headers: {},
      body: JSON.stringify({ RecordType: "Delivery", MessageID: providerMessageId }),
    });

    const status = await t.query(api.lib.status, { emailId });

    expect(status?.deliveryStatus).toBe("bounced");
    expect(status?.deliveredAt).toBeUndefined();
  });

  test("Postmark transient bounces do not block a later Delivery", async () => {
    const t = createTest();
    const { emailId, providerMessageId } = await sendToSent(t);

    await t.action(api.worker.handleWebhook, {
      provider: "postmark",
      headers: {},
      body: JSON.stringify({
        RecordType: "Bounce",
        Type: "Transient",
        ID: 43,
        MessageID: providerMessageId,
      }),
    });

    const afterBounce = await t.query(api.lib.status, { emailId });
    expect(afterBounce?.deliveryStatus).toBeUndefined();

    await t.action(api.worker.handleWebhook, {
      provider: "postmark",
      headers: {},
      body: JSON.stringify({ RecordType: "Delivery", MessageID: providerMessageId }),
    });

    const status = await t.query(api.lib.status, { emailId });
    const events = await t.query(api.lib.listEvents, { emailId });

    expect(status?.deliveryStatus).toBe("delivered");
    expect(events.filter((event) => event.type === "webhook")).toHaveLength(2);
  });

  test("deduplicates Postmark webhooks by numeric ID even when the retry body differs", async () => {
    const t = createTest();

    const first = await t.action(api.worker.handleWebhook, {
      provider: "postmark",
      headers: {},
      body: JSON.stringify({ RecordType: "Bounce", Type: "HardBounce", ID: 4242 }),
    });

    const second = await t.action(api.worker.handleWebhook, {
      provider: "postmark",
      headers: {},
      body: JSON.stringify({ RecordType: "Bounce", Type: "HardBounce", ID: 4242, Tag: "retry" }),
    });

    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true, duplicate: true });
  });

  test("normalizes Mailgun-style webhooks through event-data", async () => {
    const t = createTest();
    const { emailId, providerMessageId } = await sendToSent(t);

    await t.action(api.worker.handleWebhook, {
      provider: "mailgun",
      headers: {},
      body: JSON.stringify({
        signature: { token: "tok" },
        "event-data": {
          event: "delivered",
          id: "mg_evt_1",
          message: { headers: { "message-id": providerMessageId } },
        },
      }),
    });

    const status = await t.query(api.lib.status, { emailId });

    expect(status?.deliveryStatus).toBe("delivered");
  });

  test("Mailgun permanent failures map to bounced", async () => {
    const t = createTest();
    const { emailId, providerMessageId } = await sendToSent(t);

    await t.action(api.worker.handleWebhook, {
      provider: "mailgun",
      headers: {},
      body: JSON.stringify({
        signature: { token: "tok" },
        "event-data": {
          event: "failed",
          severity: "permanent",
          id: "mg_evt_perm",
          message: { headers: { "message-id": providerMessageId } },
        },
      }),
    });

    const status = await t.query(api.lib.status, { emailId });

    expect(status?.deliveryStatus).toBe("bounced");
  });

  test("Mailgun temporary failures are stored without touching deliveryStatus", async () => {
    const t = createTest();
    const { emailId, providerMessageId } = await sendToSent(t);

    await t.action(api.worker.handleWebhook, {
      provider: "mailgun",
      headers: {},
      body: JSON.stringify({
        signature: { token: "tok" },
        "event-data": {
          event: "failed",
          severity: "temporary",
          id: "mg_evt_temp",
          message: { headers: { "message-id": providerMessageId } },
        },
      }),
    });

    const status = await t.query(api.lib.status, { emailId });
    const events = await t.query(api.lib.listEvents, { emailId });

    expect(status?.deliveryStatus).toBeUndefined();
    expect(events.map((event) => event.type)).toContain("webhook");
  });

  test("between bounced and complained the most recent webhook wins", async () => {
    const t = createTest();
    const { emailId, providerMessageId } = await sendToSent(t);

    await t.action(api.worker.handleWebhook, {
      provider: "resend",
      headers: { "svix-id": "evt_bounce_first" },
      body: JSON.stringify({ type: "email.bounced", data: { email_id: providerMessageId } }),
    });
    await t.action(api.worker.handleWebhook, {
      provider: "resend",
      headers: { "svix-id": "evt_complaint_second" },
      body: JSON.stringify({ type: "email.complained", data: { email_id: providerMessageId } }),
    });

    const status = await t.query(api.lib.status, { emailId });

    expect(status?.deliveryStatus).toBe("complained");
  });

  test("SMTP adapter reads numeric port from component environment", () => {
    process.env.SMTP_HOST = "smtp.example.test";
    process.env.SMTP_PORT = "2525";
    process.env.SMTP_SECURE = "false";

    expect(() =>
      buildEmailClient({
        adapters: [{ kind: "smtp" }],
        defaultAdapter: "smtp",
      }),
    ).not.toThrow();
  });

  test("Loops adapter reads its transactional template ID from component environment", () => {
    process.env.LOOPS_API_KEY = "test-key";
    process.env.LOOPS_TRANSACTIONAL_ID = "transactional-template";

    expect(() =>
      buildEmailClient({
        adapters: [{ kind: "loops" }],
        defaultAdapter: "loops",
      }),
    ).not.toThrow();
  });

  test("recovers emails stuck in processing", async () => {
    const t = createTest();
    const originalNow = Date.now;
    const startedAt = 1_000;

    Date.now = () => startedAt;

    try {
      const emailId = await t.mutation(api.lib.enqueue, {
        sender: SENDER,
        ...message,
        idempotencyKey: "stale-processing:ada@example.com",
        adapters: [{ kind: "memory" }],
        adapter: "memory",
        maxAttempts: 2,
      });

      await t.mutation(api.lib.markProcessing, { emailId });
      Date.now = () => startedAt + 10 * 60 * 1_000 + 1;

      const recovered = await t.mutation(api.lib.processDueEmails, { limit: 25 });
      const status = await t.query(api.lib.status, { emailId });
      const events = await t.query(api.lib.listEvents, { emailId });

      expect(recovered).toBe(1);
      expect(status).toMatchObject({
        status: "queued",
        lastError: "Email processing exceeded recovery timeout.",
      });
      expect(events.map((event) => event.type)).toContain("retry_scheduled");
    } finally {
      Date.now = originalNow;
    }
  });

  test("ignores stale worker completion after a processing lease is recovered", async () => {
    const t = createTest();
    const originalNow = Date.now;
    const startedAt = 1_000;

    Date.now = () => startedAt;

    try {
      const emailId = await t.mutation(api.lib.enqueue, {
        sender: SENDER,
        ...message,
        idempotencyKey: "stale-lease:ada@example.com",
        adapters: [{ kind: "memory" }],
        adapter: "memory",
        maxAttempts: 2,
      });

      const staleWorker = await t.mutation(api.lib.markProcessing, { emailId });

      Date.now = () => startedAt + 10 * 60 * 1_000 + 1;
      await t.mutation(api.lib.processDueEmails, { limit: 25 });
      const currentWorker = await t.mutation(api.lib.markProcessing, { emailId });

      expect(staleWorker?.processingLease).toBe(1);
      expect(currentWorker?.processingLease).toBe(2);

      expect(
        await t.mutation(api.lib.markSent, {
          emailId,
          processingLease: staleWorker!.processingLease,
          response: { id: "stale-provider-id", adapter: "memory" },
        }),
      ).toBe(false);
      expect(
        await t.mutation(api.lib.markFailedOrRetry, {
          emailId,
          processingLease: staleWorker!.processingLease,
          error: "late stale worker failure",
          retryable: true,
        }),
      ).toBe(false);
      expect(
        await t.mutation(api.lib.recordProviderAttempt, {
          emailId,
          processingLease: staleWorker!.processingLease,
          adapter: "memory",
          attempt: 1,
        }),
      ).toBe(false);

      const statusBeforeCurrentCompletion = await t.query(api.lib.status, { emailId });
      expect(statusBeforeCurrentCompletion).toMatchObject({
        status: "processing",
        processingLease: currentWorker?.processingLease,
      });

      expect(
        await t.mutation(api.lib.markSent, {
          emailId,
          processingLease: currentWorker!.processingLease,
          response: { id: "current-provider-id", adapter: "memory" },
        }),
      ).toBe(true);

      const status = await t.query(api.lib.status, { emailId });
      const events = await t.query(api.lib.listEvents, { emailId });
      expect(status).toMatchObject({
        status: "sent",
        providerMessageId: "current-provider-id",
      });
      expect(events.filter((event) => event.type === "sent")).toHaveLength(1);
      expect(events.some((event) => event.error === "late stale worker failure")).toBe(false);
      expect(
        events.some((event) => event.adapter === "memory" && event.type === "provider_attempt"),
      ).toBe(false);
    } finally {
      Date.now = originalNow;
    }
  });

  test("keeps processing leases monotonic across manual retries", async () => {
    const t = createTest();

    const emailId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      adapters: [{ kind: "memory" }],
      adapter: "memory",
      maxAttempts: 1,
    });

    const firstWorker = await t.mutation(api.lib.markProcessing, { emailId });

    await t.mutation(api.lib.markFailedOrRetry, {
      emailId,
      processingLease: firstWorker!.processingLease,
      error: "first attempt failed",
      retryable: true,
    });
    expect(await t.mutation(api.lib.retry, { emailId, sender: SENDER })).toBe(true);

    const retriedWorker = await t.mutation(api.lib.markProcessing, { emailId });
    expect(firstWorker?.processingLease).toBe(1);
    expect(retriedWorker?.processingLease).toBe(2);
  });

  test("does not auto-retry stale processing emails without an idempotency key", async () => {
    const t = createTest();
    const originalNow = Date.now;
    const startedAt = 1_000;

    Date.now = () => startedAt;

    try {
      const emailId = await t.mutation(api.lib.enqueue, {
        sender: SENDER,
        ...message,
        adapters: [{ kind: "memory" }],
        adapter: "memory",
        maxAttempts: 2,
      });

      await t.mutation(api.lib.markProcessing, { emailId });
      Date.now = () => startedAt + 10 * 60 * 1_000 + 1;

      const recovered = await t.mutation(api.lib.processDueEmails, { limit: 25 });
      const status = await t.query(api.lib.status, { emailId });
      const events = await t.query(api.lib.listEvents, { emailId });

      expect(recovered).toBe(1);
      expect(status).toMatchObject({
        status: "failed",
        lastError: expect.stringContaining(
          "will not retry stale processing sends without an idempotencyKey",
        ),
      });
      expect(events.map((event) => event.type)).toContain("failed");
    } finally {
      Date.now = originalNow;
    }
  });

  test("cleanupAfterDays removes expired email history", async () => {
    const t = createTest();
    const originalNow = Date.now;
    const createdAt = 1_000;

    Date.now = () => createdAt;

    try {
      await t.mutation(api.lib.setConfig, {
        config: { cleanupAfterDays: 1 },
      });

      const emailId = await t.mutation(api.lib.enqueue, {
        sender: SENDER,
        ...message,
        adapters: [{ kind: "memory" }],
        adapter: "memory",
        maxAttempts: 1,
      });

      await flushScheduled(t);

      Date.now = () => createdAt + 2 * 24 * 60 * 60 * 1_000;
      const deleted = await t.mutation(api.lib.cleanupExpiredEmails, { limit: 25 });
      const status = await t.query(api.lib.status, { emailId });
      const events = await t.query(api.lib.listEvents, { emailId });

      expect(deleted).toBe(1);
      expect(status).toBeNull();
      expect(events).toEqual([]);
    } finally {
      Date.now = originalNow;
    }
  });

  test("cleanupAfterDays keeps the parent until all its history has been pruned", async () => {
    const t = createTest();
    const { emailId, providerMessageId } = await sendToSent(t);

    await t.mutation(api.lib.setConfig, { config: { cleanupAfterDays: 1 } });
    await t.run(async (ctx) => {
      const id = ctx.db.normalizeId("emails", emailId);

      if (!id) throw new Error("Expected an email id.");

      await ctx.db.patch(id, { terminalAt: 1_000 });

      for (let i = 0; i < 1_001; i += 1) {
        await ctx.db.insert("emailEvents", { emailId: id, type: "webhook", createdAt: 1_000 });
        await ctx.db.insert("webhookDeliveries", {
          emailId: id,
          provider: "resend",
          providerMessageId,
          deliveryId: String(i),
          event: "opened",
          receivedAt: 1_000,
          status: "processed",
        });
      }
    });

    expect(await t.mutation(api.lib.cleanupExpiredEmails, {})).toBe(0);
    expect(await t.query(api.lib.status, { emailId })).not.toBeNull();
    expect(await t.mutation(api.lib.cleanupExpiredEmails, {})).toBe(1);
    expect(await t.query(api.lib.status, { emailId })).toBeNull();
    expect(await t.run((ctx) => ctx.db.query("emailEvents").collect())).toEqual([]);
    expect(await t.run((ctx) => ctx.db.query("webhookDeliveries").collect())).toEqual([]);
  });

  test("cleanupAfterDays keeps non-terminal emails", async () => {
    const t = createTest();
    const originalNow = Date.now;
    const createdAt = 1_000;

    Date.now = () => createdAt;

    try {
      await t.mutation(api.lib.setConfig, {
        config: { cleanupAfterDays: 1 },
      });

      const emailId = await t.mutation(api.lib.enqueue, {
        sender: SENDER,
        ...message,
        adapters: [{ kind: "memory" }],
        adapter: "memory",
        maxAttempts: 1,
      });

      Date.now = () => createdAt + 2 * 24 * 60 * 60 * 1_000;
      const deleted = await t.mutation(api.lib.cleanupExpiredEmails, { limit: 25 });
      const status = await t.query(api.lib.status, { emailId });

      expect(deleted).toBe(0);
      expect(status?.status).toBe("queued");
    } finally {
      Date.now = originalNow;
    }
  });

  test("cleanupAfterDays reaches expired terminal emails when active emails fill the batch", async () => {
    const t = createTest();
    const originalNow = Date.now;
    const createdAt = 1_000;

    Date.now = () => createdAt;

    try {
      await t.mutation(api.lib.setConfig, {
        config: { cleanupAfterDays: 1 },
      });

      const terminalEmailId = await t.mutation(api.lib.enqueue, {
        sender: SENDER,
        ...message,
        adapters: [{ kind: "memory" }],
        adapter: "memory",
        maxAttempts: 1,
      });

      await flushScheduled(t);

      for (let index = 0; index < 60; index += 1) {
        await t.mutation(api.lib.enqueue, {
          sender: SENDER,
          ...message,
          to: `active-${index}@example.com`,
          adapters: [{ kind: "memory" }],
          adapter: "memory",
          maxAttempts: 1,
        });
      }

      Date.now = () => createdAt + 2 * 24 * 60 * 60 * 1_000;
      const deleted = await t.mutation(api.lib.cleanupExpiredEmails, { limit: 25 });
      const terminalStatus = await t.query(api.lib.status, { emailId: terminalEmailId });

      expect(deleted).toBe(1);
      expect(terminalStatus).toBeNull();
    } finally {
      Date.now = originalNow;
    }
  });

  test("normalizes blank and whitespace idempotencyKey at enqueue, stored message, recovery, and send", async () => {
    const t = createTest();

    const firstId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      idempotencyKey: "   ",
      adapters: [{ kind: "memory" }],
      adapter: "memory",
      maxAttempts: 1,
    });

    const secondId = await t.mutation(api.lib.enqueue, {
      sender: SENDER,
      ...message,
      idempotencyKey: "",
      adapters: [{ kind: "memory" }],
      adapter: "memory",
      maxAttempts: 1,
    });

    expect(secondId).not.toBe(firstId);

    const firstStatus = await t.query(api.lib.status, { emailId: firstId });
    const secondStatus = await t.query(api.lib.status, { emailId: secondId });

    expect(firstStatus?.idempotencyKey).toBeUndefined();
    expect(firstStatus?.message.idempotencyKey).toBeUndefined();
    expect(secondStatus?.idempotencyKey).toBeUndefined();
    expect(secondStatus?.message.idempotencyKey).toBeUndefined();

    await flushScheduled(t);

    const sentFirst = await t.query(api.lib.status, { emailId: firstId });
    const sentSecond = await t.query(api.lib.status, { emailId: secondId });

    expect(sentFirst?.status).toBe("sent");
    expect(sentSecond?.status).toBe("sent");
  });
});
