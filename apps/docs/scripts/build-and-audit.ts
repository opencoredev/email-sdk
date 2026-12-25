// Builds the site and audits it, like `bun run build && bun run audit`, for CI.
// The audit first loads its modules, the config, and every content file, none of
// which needs the build, so it does that beside the build and then waits. It
// reads no built page until the build has succeeded (see patches/blume@2.2.7.patch).
import { join } from "node:path";

const cwd = join(import.meta.dirname, "..");

// The generators have run: turbo.json lists them before this task, and
// `prebuild:audited` runs them outside turbo. This stops `prebuild` running them again.
process.env.TURBO_HASH ??= "generated";

const audit = Bun.spawn(["bun", "run", "audit"], {
  cwd,
  env: { ...process.env, BLUME_AUDIT_WAIT: "stdin" },
  stdin: "pipe",
  stdout: "pipe",
  stderr: "pipe",
});

const auditOutput = Promise.all([new Response(audit.stdout).text(), new Response(audit.stderr).text()]);

const buildExit = await Bun.spawn(["bun", "run", "build"], {
  cwd,
  env: process.env,
  stdin: "ignore",
  stdout: "inherit",
  stderr: "inherit",
}).exited;

// An audit that is already over did not wait for this build, for example because a
// Blume upgrade dropped the patch. Its result means nothing, whatever it is.
const waited = audit.exitCode === null && audit.signalCode === null;

if (buildExit === 0 && waited) audit.stdin.write("built\n");

await audit.stdin.end();

const auditExit = await audit.exited;

if (buildExit !== 0) process.exit(buildExit);

if (!waited) {
  console.warn("[audit] the audit did not wait for the build, so it runs again now.");
  process.exit(await Bun.spawn(["bun", "run", "audit"], { cwd, env: process.env, stdout: "inherit", stderr: "inherit" }).exited);
}

const [stdout, stderr] = await auditOutput;

process.stdout.write(stdout);

process.stderr.write(stderr);

process.exit(auditExit);
