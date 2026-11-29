import { describe, expect, jest, test } from "bun:test";
import { anyApi, createFunctionHandle, internalActionGeneric, makeFunctionReference } from "convex/server";
import { v } from "convex/values";
import { convexTest } from "convex-test";
import fc from "fast-check";

import { api } from "./component/_generated/api.js";
import schema from "./component/schema.js";
import { emailSender } from "./node/index.js";
import type { ConvexEmailComponentApi } from "./shared/componentApi.js";
import { modules } from "./testing.js";

const message = {
  from: "Acme <hello@example.com>",
  to: "ada@example.com",
  subject: "Welcome",
  text: "Your account is ready.",
};

const processingTimeoutMs = 10 * 60 * 1_000;

const rootComponent: ConvexEmailComponentApi = anyApi;

type StaleCompletion =
  | { kind: "sent"; providerMessageId: string }
  | { kind: "failed"; error: string; retryable: boolean }
  | { kind: "attempt"; adapter: string; attempt: number };

const staleCompletion: fc.Arbitrary<StaleCompletion> = fc.oneof(
  fc.record({ kind: fc.constant("sent"), providerMessageId: fc.string({ minLength: 1, maxLength: 12 }) }),
  fc.record({ kind: fc.constant("failed"), error: fc.string({ maxLength: 20 }), retryable: fc.boolean() }),
  fc.record({
    kind: fc.constant("attempt"),
    adapter: fc.string({ minLength: 1, maxLength: 8 }),
    attempt: fc.integer({ min: 1, max: 5 }),
  }),
);

/** A convex-test instance whose only sender records each scheduled send in `dispatched` and does nothing else. */
async function recordingSenderTest(dispatched: string[]) {
  const t = convexTest(schema, {
    ...modules,
    "./component/recordingSender.ts": async () => ({
      send: internalActionGeneric({
        args: { emailId: v.string() },
        returns: v.null(),
        handler: async (_ctx, args) => {
          dispatched.push(args.emailId);

          return null;
        },
      }),
    }),
  });

  const sender = await t.run(
    async () =>
      await createFunctionHandle(makeFunctionReference<"action", { emailId: string }, null>("recordingSender:send")),
  );

  return { t, sender };
}

/** A convex-test instance whose sender's `env` mapping throws `error` on every send. */
async function throwingEnvSenderTest(error: string) {
  const t = convexTest(schema, {
    ...modules,
    "./component/throwingEnvSender.ts": async () => ({
      send: emailSender(rootComponent, {
        env: () => {
          throw new Error(error);
        },
      }),
    }),
  });

  const sender = await t.run(
    async () =>
      await createFunctionHandle(makeFunctionReference<"action", { emailId: string }, null>("throwingEnvSender:send")),
  );

  return { t, sender };
}

describe("fix 308074d (#190): stale email workers are fenced by their processing lease", () => {
  test("a worker whose lease was recovered cannot record attempts or complete the email", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 3 }),
        fc.nat(),
        fc.array(staleCompletion, { minLength: 1, maxLength: 4 }),
        async (recoveries, staleChoice, completions) => {
          jest.useFakeTimers();
          jest.setSystemTime(1_000);

          try {
            const dispatched: string[] = [];
            const { t, sender } = await recordingSenderTest(dispatched);

            const emailId = await t.mutation(api.lib.enqueue, {
              sender,
              ...message,
              idempotencyKey: "stale-lease:ada@example.com",
              adapters: [{ kind: "memory" }],
              adapter: "memory",
              maxAttempts: recoveries + 2,
            });

            const staleLeases: number[] = [];

            for (let index = 0; index < recoveries; index += 1) {
              const worker = await t.mutation(api.lib.markProcessing, { emailId });

              staleLeases.push(worker?.processingLease ?? -1);
              jest.setSystemTime(Date.now() + processingTimeoutMs + 1);
              await t.mutation(api.lib.processDueEmails, { limit: 25 });
            }

            const current = await t.mutation(api.lib.markProcessing, { emailId });
            const staleLease = staleLeases[staleChoice % staleLeases.length] ?? -1;
            const before = await t.query(api.lib.status, { emailId });
            const eventsBefore = await t.query(api.lib.listEvents, { emailId });

            expect(current?.processingLease).toBe(recoveries + 1);

            for (const completion of completions) {
              const accepted =
                completion.kind === "sent"
                  ? await t.mutation(api.lib.markSent, {
                      emailId,
                      processingLease: staleLease,
                      response: { id: completion.providerMessageId, adapter: "memory" },
                    })
                  : completion.kind === "failed"
                    ? await t.mutation(api.lib.markFailedOrRetry, {
                        emailId,
                        processingLease: staleLease,
                        error: completion.error,
                        retryable: completion.retryable,
                      })
                    : await t.mutation(api.lib.recordProviderAttempt, {
                        emailId,
                        processingLease: staleLease,
                        adapter: completion.adapter,
                        attempt: completion.attempt,
                      });

              expect(accepted).toBe(false);
            }

            expect(await t.query(api.lib.status, { emailId })).toEqual(before);
            expect(await t.query(api.lib.listEvents, { emailId })).toEqual(eventsBefore);

            expect(
              await t.mutation(api.lib.markSent, {
                emailId,
                processingLease: current?.processingLease ?? -1,
                response: { id: "current-provider-id", adapter: "memory" },
              }),
            ).toBe(true);

            await t.finishAllScheduledFunctions(jest.runAllTimers);

            expect(dispatched).toEqual(Array.from({ length: recoveries + 1 }, () => emailId));
            expect(await t.query(api.lib.status, { emailId })).toMatchObject({
              status: "sent",
              providerMessageId: "current-provider-id",
            });
          } finally {
            jest.useRealTimers();
          }
        },
      ),
      { numRuns: 40 },
    );
  }, 20_000);
});

describe("fix a8975b5 (#341): a throwing sender env mapping fails inside the leased attempt", () => {
  test("a throwing env mapping fails each leased attempt until the email is failed", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1, maxLength: 40 }),
        fc.integer({ min: 1, max: 3 }),
        fc.integer({ min: 1, max: 60_000 }),
        async (error, maxAttempts, retryBaseMs) => {
          jest.useFakeTimers();
          jest.setSystemTime(1_000);

          try {
            const { t, sender } = await throwingEnvSenderTest(error);

            const emailId = await t.mutation(api.lib.enqueue, {
              sender,
              ...message,
              adapters: [{ kind: "memory" }],
              adapter: "memory",
              maxAttempts,
              retryBaseMs,
            });

            await t.finishAllScheduledFunctions(jest.runAllTimers);

            const events = await t.query(api.lib.listEvents, { emailId });

            expect(await t.query(api.lib.status, { emailId })).toMatchObject({
              status: "failed",
              attemptCount: maxAttempts,
              lastError: error,
            });
            expect(events.filter((event) => event.type === "processing")).toHaveLength(maxAttempts);
          } finally {
            jest.useRealTimers();
          }
        },
      ),
      { numRuns: 25 },
    );
  }, 20_000);
});
