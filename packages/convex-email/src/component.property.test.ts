import { describe, expect, test } from "bun:test";
import { anyApi, createFunctionHandle, makeFunctionReference } from "convex/server";
import { convexTest } from "convex-test";
import fc from "fast-check";

import { api } from "./component/_generated/api.js";
import schema from "./component/schema.js";
import { emailSender } from "./node/index.js";
import type { ConvexEmailComponentApi } from "./shared/componentApi.js";
import { modules, RENAMED_SENDER } from "../test-support/sender.js";

const message = {
  from: "Acme <hello@example.com>",
  to: "ada@example.com",
  subject: "Welcome",
  text: "Your account is ready.",
};

const processingTimeoutMs = 10 * 60 * 1_000;

type StaleCompletion =
  | { kind: "sent"; providerMessageId: string }
  | { kind: "failed"; error: string; retryable: boolean }
  | { kind: "attempt"; adapter: string; attempt: number };

const staleCompletion: fc.Arbitrary<StaleCompletion> = fc.oneof(
  fc.record({ kind: fc.constant("sent"), providerMessageId: fc.string({ minLength: 1, maxLength: 12 }) }),
  fc.record({ kind: fc.constant("failed"), error: fc.string({ maxLength: 20 }), retryable: fc.boolean() }),
  fc.record({ kind: fc.constant("attempt"), adapter: fc.string({ minLength: 1, maxLength: 8 }), attempt: fc.integer({ min: 1, max: 5 }) }),
);

const rootComponent: ConvexEmailComponentApi = anyApi;

/** The error the throwing sender's `env` mapping raises in the current run. */
let envError = "";

const envModules = {
  ...modules,
  "./component/throwingEnvSender.ts": async () => ({
    send: emailSender(rootComponent, {
      env: () => {
        throw new Error(envError);
      },
    }),
  }),
};

const THROWING_ENV_SENDER = await convexTest(schema, envModules).run(
  async () => await createFunctionHandle(makeFunctionReference<"action", { emailId: string }, null>("throwingEnvSender:send")),
);

describe("fix 308074d (#190): stale email workers are fenced by their processing lease", () => {
  test("a worker whose lease was recovered cannot record attempts or complete the email", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 3 }),
        fc.nat(),
        fc.array(staleCompletion, { minLength: 1, maxLength: 4 }),
        async (recoveries, staleChoice, completions) => {
          const t = convexTest(schema, modules);
          const originalNow = Date.now;
          let clock = 1_000;

          Date.now = () => clock;

          try {
            const emailId = await t.mutation(api.lib.enqueue, {
              sender: RENAMED_SENDER,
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
              clock += processingTimeoutMs + 1;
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

            expect(await t.query(api.lib.status, { emailId })).toMatchObject({
              status: "sent",
              providerMessageId: "current-provider-id",
            });
          } finally {
            Date.now = originalNow;
          }
        },
      ),
      { numRuns: 40 },
    );
  });
});

describe("fix a8975b5 (#341): a throwing sender env mapping fails inside the leased attempt", () => {
  test("the email records the attempt and the env error instead of staying queued untouched", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ minLength: 1, maxLength: 40 }), fc.integer({ min: 1, max: 3 }), async (error, maxAttempts) => {
        const t = convexTest(schema, envModules);

        envError = error;

        const emailId = await t.mutation(api.lib.enqueue, {
          sender: THROWING_ENV_SENDER,
          ...message,
          adapters: [{ kind: "memory" }],
          adapter: "memory",
          maxAttempts,
          retryBaseMs: 60_000,
        });

        await new Promise((resolve) => setTimeout(resolve, 0));
        await t.finishInProgressScheduledFunctions();

        expect(await t.query(api.lib.status, { emailId })).toMatchObject({
          status: maxAttempts === 1 ? "failed" : "queued",
          attemptCount: 1,
          lastError: error,
        });
      }),
      { numRuns: 25 },
    );
  });
});
