import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { z } from "zod";

const root = join(import.meta.dir, "..");

const manifestPath = join(root, "scripts/fix-regressions/manifest.json");

// Merged PRs titled "fix..." whose squash commit message does not start with "fix".
const fixPullRequestCommits = new Set(["fd13171", "b1f669b", "616ecbd", "d68f040", "ea1978e"]);

const testFilePattern =
  /\.test\.ts$|\/test-support\/|\/type-tests\/|\/__fixtures__\/|^scripts\/fix-regressions\//;

const entrySchema = z.object({
  commit: z.string().regex(/^[0-9a-f]{7,40}$/),
  pr: z.number().int().positive().optional(),
  bug: z.string().min(1),
  test: z.string().min(1),
  property: z.string().min(1),
  revert: z.string().min(1),
  ported: z.array(z.object({ file: z.string().min(1), reason: z.string().min(1) })).default([]),
});

const manifestSchema = z.array(entrySchema);

const reportSchema = z.object({
  failed: z.boolean(),
  interrupted: z.boolean(),
  error: z.object({ name: z.string(), message: z.string() }).nullable(),
});

type Entry = z.infer<typeof entrySchema>;

type Report = z.infer<typeof reportSchema>;

type Run = { exitCode: number; output: string };

type PropertyRun = Run & { reports: Report[] };

// The preload records every fast-check run through a global reporter, so the
// scorer reads what failed instead of trusting the console text.
const preloadSource = (fastCheck: string) => `import { appendFileSync } from "node:fs";
import fc from ${JSON.stringify(fastCheck)};

fc.configureGlobal({
  seed: Number(process.env.FIX_REGRESSIONS_SEED),
  reporter(details) {
    const error = details.errorInstance;
    const record = {
      failed: details.failed,
      interrupted: details.interrupted,
      error: error ? { name: String(error.name), message: String(error.message) } : null,
    };
    appendFileSync(String(process.env.FIX_REGRESSIONS_REPORT), JSON.stringify(record) + "\\n");
    if (details.failed) throw new Error(fc.defaultReportMessage(details));
  },
});
`;

const seed =
  process.env.FIX_REGRESSIONS_SEED === undefined
    ? (crypto.getRandomValues(new Int32Array(1))[0] ?? 1)
    : z.coerce.number().int().min(-2_147_483_648).max(2_147_483_647).parse(process.env.FIX_REGRESSIONS_SEED);

function cleanEnv(extraEnv: Record<string, string>) {
  const env: Record<string, string | undefined> = {};

  for (const [key, value] of Object.entries(process.env)) if (!key.startsWith("GIT_")) env[key] = value;

  return { ...env, ...extraEnv, EMAIL_SDK_TELEMETRY: "0", FORCE_COLOR: "0", NO_COLOR: "1" };
}

function run(cmd: string[], cwd: string, extraEnv: Record<string, string> = {}, stdin?: Uint8Array): Run {
  const result = Bun.spawnSync(cmd, {
    cwd,
    stdin: stdin ?? "ignore",
    stdout: "pipe",
    stderr: "pipe",
    env: cleanEnv(extraEnv),
    timeout: 180_000,
  });

  if (result.exitedDueToTimeout || result.exitCode === null)
    throw new Error(`${cmd.join(" ")} timed out or was killed in ${cwd}`);

  const decoder = new TextDecoder();

  return {
    exitCode: result.exitCode,
    output: decoder.decode(result.stdout) + decoder.decode(result.stderr),
  };
}

function git(cwd: string, ...args: string[]): string {
  const result = run(["git", ...args], cwd);

  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.output}`);

  return result.output.trim();
}

function fixCommits(): Set<string> {
  const grepped = git(root, "log", "--grep", "^fix", "--format=%h").split("\n").filter(Boolean);

  return new Set([...grepped, ...fixPullRequestCommits]);
}

function packageDir(tree: string, file: string): string {
  let dir = dirname(join(tree, file));

  while (dir.startsWith(tree) && !existsSync(join(dir, "package.json"))) dir = dirname(dir);

  return dir;
}

function escapeRegExp(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function runProperty(scratch: string, tree: string, entry: Entry): PropertyRun {
  const cwd = packageDir(tree, entry.test);
  const preload = join(scratch, `preload-${relative(tree, cwd).replaceAll("/", "-") || "root"}.ts`);
  const report = join(scratch, "report.jsonl");

  if (!existsSync(preload)) writeFileSync(preload, preloadSource(Bun.resolveSync("fast-check", cwd)));

  writeFileSync(report, "");

  const result = run(
    [
      "bun",
      "test",
      "--preload",
      preload,
      `./${relative(cwd, join(tree, entry.test))}`,
      "-t",
      escapeRegExp(entry.property),
    ],
    cwd,
    { FIX_REGRESSIONS_SEED: String(seed), FIX_REGRESSIONS_REPORT: report },
  );

  const reports = readFileSync(report, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => reportSchema.parse(JSON.parse(line)));

  return { ...result, reports };
}

function statusLines(output: string): string[] {
  return output.split("\n").filter((line) => line.startsWith("(pass) ") || line.startsWith("(fail) "));
}

function ranOnly(output: string, status: "pass" | "fail", property: string): boolean {
  const lines = statusLines(output);

  return lines.length === 1 && (lines[0] ?? "").startsWith(`(${status}) `) && (lines[0] ?? "").includes(property);
}

function contractFailure(report: Report): boolean {
  const message = report.error?.message ?? "";

  return (
    report.failed &&
    !report.interrupted &&
    (message === "Property failed by returning false" || message.startsWith("expect("))
  );
}

function patchedFiles(revert: string): string[] {
  return git(root, "apply", "--numstat", revert)
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t")[2] ?? "");
}

function commitFiles(commit: string): Set<string> {
  return new Set(
    git(root, "show", "--format=", "--name-only", "--first-parent", commit).split("\n").filter(Boolean),
  );
}

function problems(entry: Entry, knownFixes: Set<string>): string[] {
  const found: string[] = [];

  if (!knownFixes.has(git(root, "rev-parse", "--short=7", entry.commit)))
    found.push(`${entry.commit} is not a fix commit`);

  if (!existsSync(join(root, entry.test))) found.push(`missing test ${entry.test}`);
  else if (!entry.test.endsWith(".property.test.ts"))
    found.push(`${entry.test} is not a *.property.test.ts file`);
  else if (!readFileSync(join(root, entry.test), "utf8").includes('from "fast-check"'))
    found.push(`${entry.test} does not use fast-check`);

  if (!existsSync(join(root, entry.revert))) return [...found, `missing revert ${entry.revert}`];

  const allowed = commitFiles(entry.commit);

  for (const port of entry.ported) allowed.add(port.file);

  const files = patchedFiles(join(root, entry.revert));

  if (/^\s*(rename|copy|mode change) /m.test(git(root, "apply", "--summary", join(root, entry.revert))))
    found.push(`${entry.revert} renames, copies or changes the mode of a file`);

  if (files.length === 0) found.push(`${entry.revert} changes nothing`);

  for (const file of files) {
    if (testFilePattern.test(file)) found.push(`${entry.revert} edits test file ${file}`);
    else if (!allowed.has(file))
      found.push(`${entry.revert} edits ${file}, which ${entry.commit} did not change`);
  }

  return found;
}

function treeDiff(tree: string): string {
  const diff = run(["git", "diff", "HEAD", "--binary"], tree);

  if (diff.exitCode !== 0) throw new Error(`git diff failed in ${tree}: ${diff.output}`);

  return diff.output;
}

function checkEntry(scratch: string, tree: string, entry: Entry, knownFixes: Set<string>): string {
  const found = problems(entry, knownFixes);

  if (found.length > 0) return `invalid: ${found.join("; ")}`;

  const clean = runProperty(scratch, tree, entry);

  if (
    clean.exitCode !== 0 ||
    !ranOnly(clean.output, "pass", entry.property) ||
    clean.reports.length === 0 ||
    clean.reports.some((report) => report.failed || report.interrupted)
  )
    return `property "${entry.property}" does not pass alone on the fixed code:\n${clean.output.slice(-2000)}`;

  const revert = join(root, entry.revert);

  if (run(["git", "apply", "--check", revert], tree).exitCode !== 0) return "revert patch does not apply";

  const snapshot = treeDiff(tree);

  git(tree, "apply", revert);

  const reverted = runProperty(scratch, tree, entry);

  git(tree, "apply", "-R", revert);

  if (treeDiff(tree) !== snapshot) throw new Error(`scratch checkout ${tree} did not return to the snapshot`);

  if (reverted.exitCode === 0) return "property still passes with the fix reverted";

  if (reverted.output.includes("Unhandled error"))
    return `the reverted run hit an unhandled error outside the property:\n${reverted.output.slice(-2000)}`;

  if (!ranOnly(reverted.output, "fail", entry.property))
    return `property "${entry.property}" is not the one test that failed:\n${reverted.output.slice(-2000)}`;

  const failure = reverted.reports.find((report) => report.failed);

  if (failure === undefined || !contractFailure(failure))
    return `property "${entry.property}" failed without a contract counterexample (${failure?.error?.name ?? "no fast-check failure"}: ${(failure?.error?.message ?? "").slice(0, 300)})`;

  return "covered";
}

function snapshotTree(scratch: string): string {
  const checkout = join(scratch, "tree");

  git(root, "worktree", "add", "--detach", checkout, "HEAD");

  if (realpathSync(git(checkout, "rev-parse", "--show-toplevel")) !== realpathSync(checkout))
    throw new Error(`git resolves ${checkout} to another repository`);

  const diff = run(["git", "diff", "HEAD", "--binary"], root);

  if (diff.exitCode !== 0) throw new Error(`git diff failed: ${diff.output}`);

  if (diff.output.trim() !== "") {
    const applied = run(["git", "apply", "--binary"], checkout, {}, new TextEncoder().encode(diff.output));

    if (applied.exitCode !== 0) throw new Error(`could not copy uncommitted changes: ${applied.output}`);
  }

  for (const file of git(root, "ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean))
    cpSync(join(root, file), join(checkout, file));

  for (const parent of ["", "packages", "apps"]) {
    const dirs = parent === "" ? [""] : readdirSync(join(root, parent)).map((name) => join(parent, name));

    for (const dir of dirs) {
      for (const linked of ["node_modules", "dist"]) {
        const source = join(root, dir, linked);

        if (existsSync(source) && existsSync(join(checkout, dir)))
          symlinkSync(source, join(checkout, dir, linked));
      }
    }
  }

  return checkout;
}

const manifest = manifestSchema.parse(JSON.parse(readFileSync(manifestPath, "utf8")));

const knownFixes = fixCommits();

const covered = new Set<string>();

const scratch = mkdtempSync(join(tmpdir(), "fix-regressions-"));

let failures = 0;

console.log(`fast-check seed: ${seed} (replay with FIX_REGRESSIONS_SEED=${seed})`);

try {
  const tree = snapshotTree(scratch);

  for (const entry of manifest) {
    const verdict = checkEntry(scratch, tree, entry, knownFixes);

    console.log(`${entry.commit} ${verdict === "covered" ? "COVERED" : "NOT COVERED"} ${entry.bug}`);

    if (verdict === "covered") covered.add(git(root, "rev-parse", "--short=7", entry.commit));
    else {
      failures += 1;
      console.log(`  ${verdict.replaceAll("\n", "\n  ")}`);
    }
  }
} finally {
  const removed = run(["git", "worktree", "remove", "--force", join(scratch, "tree")], root);

  if (removed.exitCode !== 0) console.error(`could not remove scratch worktree: ${removed.output}`);

  rmSync(scratch, { recursive: true, force: true });
}

console.log(`fix commits: ${knownFixes.size}`);

console.log(`covered=${covered.size}`);

if (failures > 0) {
  console.error(`${failures} manifest entries are not covered`);
  process.exit(1);
}
