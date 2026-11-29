import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { z } from "zod";

const packageRoot = new URL("..", import.meta.url).pathname;

// One doctor run takes about 40 ms; the ceilings leave room for a loaded machine.
const childTimeoutMs = 10_000;

const doctorRuns = 6;

const adapterListSchema = z.array(z.object({ name: z.string(), env: z.array(z.string()) }));

const doctorResultSchema = z.object({
  ok: z.boolean(),
  adapter: z.string(),
  checks: z.object({ configuration: z.object({ status: z.string() }) }),
});

async function runCli(args: readonly string[], env: Record<string, string>) {
  const proc = Bun.spawn({
    cmd: ["bun", "--no-env-file", "src/cli.ts", ...args],
    cwd: packageRoot,
    env: { ...env, EMAIL_SDK_TELEMETRY: "0" },
    timeout: childTimeoutMs,
    stderr: "pipe",
    stdout: "pipe",
  });

  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);

  // A killed, timed-out, or silent CLI is an infrastructure failure, never the
  // doctor contract, so it throws a plain Error instead of failing an expect().
  if (proc.exitCode === null || proc.signalCode !== null) {
    throw new Error("email-sdk " + args.join(" ") + " did not exit normally (" + String(proc.signalCode) + ")");
  }

  if (stdout.trim() === "") {
    throw new Error("email-sdk " + args.join(" ") + " printed nothing: " + stderr.slice(0, 500));
  }

  return { stdout, exitCode: proc.exitCode };
}

const adapters = adapterListSchema.parse(
  JSON.parse((await runCli(["adapters", "--json"], { PATH: process.env.PATH ?? "" })).stdout),
);

const providerEnvironmentNames = new Set(adapters.flatMap((adapter) => adapter.env));

// Every provider variable removed, so a configured result can only come from flags.
const environmentWithoutProviders = Object.fromEntries(
  Object.entries(process.env).flatMap(([name, value]) =>
    value === undefined || providerEnvironmentNames.has(name) ? [] : [[name, value]],
  ),
);

// The credential flags "email-sdk help" documents for doctor.
function documentedFlag(environmentName: string) {
  if (environmentName.endsWith("_API_KEY")) return "api-key";

  if (environmentName.endsWith("_API_TOKEN")) return "api-token";

  return new Map([
    ["CLOUDFLARE_ACCOUNT_ID", "account-id"],
    ["ITERABLE_CAMPAIGN_ID", "campaign-id"],
    ["SMTP_HOST", "host"],
  ]).get(environmentName);
}

const flagConfigurableAdapters = adapters.flatMap((adapter) => {
  const flags = adapter.env.map((name) => documentedFlag(name));

  return flags.every((flag) => flag !== undefined) ? [{ name: adapter.name, flags }] : [];
});

const flagValue = fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9_.:@]{0,23}$/);

describe("fix 2640992 (#31): doctor accepts provider credentials from flags", () => {
  test("an adapter configured only through its flags passes the configuration check", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...flagConfigurableAdapters).chain((adapter) =>
          fc.tuple(
            fc.constant(adapter),
            fc.array(flagValue, { minLength: adapter.flags.length, maxLength: adapter.flags.length }),
          ),
        ),
        async ([adapter, values]) => {
          const flagArgs = adapter.flags.flatMap((flag, index) => ["--" + flag, values[index] ?? ""]);

          const { stdout, exitCode } = await runCli(
            ["doctor", "--adapter", adapter.name, ...flagArgs, "--json"],
            environmentWithoutProviders,
          );

          const result = doctorResultSchema.parse(JSON.parse(stdout));

          expect({
            exitCode,
            ok: result.ok,
            adapter: result.adapter,
            configuration: result.checks.configuration.status,
          }).toEqual({ exitCode: 0, ok: true, adapter: adapter.name, configuration: "passed" });
        },
      ),
      // Every reverted case fails, so stop at the first counterexample instead of
      // spawning a CLI per shrink step.
      { numRuns: doctorRuns, endOnFailure: true },
    );
  }, doctorRuns * childTimeoutMs + 5_000);
});
