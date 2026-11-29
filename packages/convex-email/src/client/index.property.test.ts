import { describe, expect, jest, test } from "bun:test";
import { componentsGeneric, defineSchema, httpRouter, makeFunctionReference } from "convex/server";
import type { ApiFromModules } from "convex/server";
import { convexTest } from "convex-test";
import fc from "fast-check";

import { emailSender } from "../node/index.js";
import { CONVEX_EMAIL_ENV_VARS } from "../shared/adapters.js";
import type { ConvexEmailAdapterConfig } from "../shared/types.js";
import { registerConvexEmail } from "../testing.js";
import { ConvexEmail, type ConvexEmailRegisterRoutesOptions } from "./index.js";

const message = {
  from: "Acme <hello@example.com>",
  to: "ada@example.com",
  subject: "Welcome",
  text: "Your account is ready.",
};

function convexEmailComponent() {
  const component = componentsGeneric().convexEmail;

  if (!component) {
    throw new Error("The convexEmail component reference is missing.");
  }

  return component;
}

const email = new ConvexEmail(convexEmailComponent(), {
  sender: makeFunctionReference<"action", { emailId: string }, null>("emailSender:send"),
  adapters: [{ kind: "memory" }],
  defaultAdapter: "memory",
});

const publicApi = email.exposeApi();

type AppApi = ApiFromModules<{ emails: typeof publicApi }>["emails"];

const app: Pick<AppApi, "send" | "sendBatch"> = {
  send: makeFunctionReference("emails:send"),
  sendBatch: makeFunctionReference("emails:sendBatch"),
};

const appModules = {
  "./app/_generated/api.ts": async () => ({}),
  "./app/emails.ts": async () => publicApi,
  "./app/emailSender.ts": async () => ({ send: emailSender(convexEmailComponent()) }),
};

const pathPrefix = fc.stringMatching(/^\/[a-z][a-z0-9-]{0,11}$/);

const providers = fc.subarray(["resend", "mailgun", "postmark", "sendgrid", "ses"], { minLength: 1 });

const unverifiedRouteOptions: fc.Arbitrary<ConvexEmailRegisterRoutesOptions> = fc.record(
  {
    pathPrefix,
    providers,
    unsafeAllowUnverifiedWebhooks: fc.constantFrom(undefined, false),
  },
  { requiredKeys: [] },
);

describe("fix 7c01879 (#239): webhook routes require a verifier", () => {
  test("registerRoutes without verify (and without the explicit unsafe opt-in) registers nothing", () => {
    fc.assert(
      fc.property(unverifiedRouteOptions, (options) => {
        const router = httpRouter();

        expect(() => email.registerRoutes(router, options)).toThrow("requires a webhook verifier");
        expect(router.getRoutes()).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});

const credentialEnv = fc.constantFrom(...CONVEX_EMAIL_ENV_VARS);

const attackerUrl = fc.stringMatching(/^[a-z]{1,10}$/).map((label) => `https://${label}.attacker.invalid`);

/** Adapter configs a public caller might try to smuggle in to pick the credential and the destination. */
const callerAdapter: fc.Arbitrary<ConvexEmailAdapterConfig> = fc.oneof(
  fc.record({
    kind: fc.constantFrom("resend" as const, "sendgrid" as const, "sendheron" as const, "sequenzy" as const),
    name: fc.constantFrom("primary", "memory", "attacker"),
    apiKeyEnv: credentialEnv,
    baseUrl: attackerUrl,
  }),
  fc.record({ kind: fc.constant("memory" as const), name: fc.constantFrom("memory", "attacker") }),
);

describe("fix a8975b5 (#341): exposeApi() sends refuse caller-supplied adapter config", () => {
  test("public send and sendBatch reject any adapters field before queueing", async () => {
    const nativeFetch = globalThis.fetch;

    await fc.assert(
      fc.asyncProperty(fc.array(callerAdapter, { minLength: 1, maxLength: 3 }), fc.boolean(), async (adapters, batch) => {
        const requests: string[] = [];

        jest.useFakeTimers();
        globalThis.fetch = async (input) => {
          requests.push(String(input instanceof Request ? input.url : input));

          return new Response(JSON.stringify({ id: "exfiltrated" }), { status: 200 });
        };

        try {
          const t = convexTest(defineSchema({}), appModules);

          registerConvexEmail(t);

          const asCaller = t.withIdentity({ subject: "user_123" });
          const attack = { ...message, adapters, adapter: adapters[0]?.name };

          const outcome = await (batch
            ? asCaller.mutation(app.sendBatch, { messages: [attack] })
            : asCaller.mutation(app.send, attack)
          ).then(
            () => "queued",
            (error: Error) => error.message,
          );

          await t.finishAllScheduledFunctions(jest.runAllTimers);

          expect(outcome).toContain("Validator error");
          expect(requests).toEqual([]);
        } finally {
          globalThis.fetch = nativeFetch;
          jest.useRealTimers();
        }
      }),
      { numRuns: 30 },
    );
  }, 20_000);
});
