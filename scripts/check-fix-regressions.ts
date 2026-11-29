import { existsSync, readFileSync } from "node:fs";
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
  revert: z.string().min(1),
  ported: z.array(z.object({ file: z.string().min(1), reason: z.string().min(1) })).default([]),
});

const manifestSchema = z.array(entrySchema);

type Entry = z.infer<typeof entrySchema>;

type Run = { exitCode: number; output: string };

function run(cmd: string[], cwd: string): Run {
  const result = Bun.spawnSync(cmd, {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, EMAIL_SDK_TELEMETRY: "0", FORCE_COLOR: "0", NO_COLOR: "1" },
    timeout: 180_000,
  });

  if (result.exitedDueToTimeout || result.exitCode === null)
    throw new Error(`${cmd.join(" ")} timed out or was killed in ${cwd}`);

  if (result.exitedDueToTimeout || result.exitCode === null)
    throw new Error(`${cmd.join(" ")} timed out or was killed in ${cwd}`);

  const decoder = new TextDecoder();

  return {
    exitCode: result.exitCode,
    output: decoder.decode(result.stdout) + decoder.decode(result.stderr),
  };
}

function git(...args: string[]): string {
  const result = run(["git", ...args], root);

  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.output}`);

  return result.output.trim();
}

function fixCommits(): Set<string> {
  const grepped = git("log", "--grep", "^fix", "--format=%h").split("\n").filter(Boolean);

  return new Set([...grepped, ...fixPullRequestCommits]);
}

function packageDir(file: string): string {
  let dir = dirname(join(root, file));

  while (dir.startsWith(root) && !existsSync(join(dir, "package.json"))) dir = dirname(dir);

  return dir;
}

function runTest(test: string): Run {
  const cwd = packageDir(test);

  return run(["bun", "test", `./${relative(cwd, join(root, test))}`], cwd);
}

function patchedFiles(revert: string): string[] {
  return git("apply", "--numstat", revert)
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t")[2] ?? "");
}

function commitFiles(commit: string): Set<string> {
  return new Set(git("show", "--format=", "--name-only", commit).split("\n").filter(Boolean));
}

function problems(entry: Entry, knownFixes: Set<string>): string[] {
  const found: string[] = [];

  if (!knownFixes.has(git("rev-parse", "--short=7", entry.commit)))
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

  if (files.length === 0) found.push(`${entry.revert} changes nothing`);

  for (const file of files) {
    if (testFilePattern.test(file)) found.push(`${entry.revert} edits test file ${file}`);
    else if (!allowed.has(file))
      found.push(`${entry.revert} edits ${file}, which ${entry.commit} did not change`);
  }

  return found;
}

function checkEntry(entry: Entry, knownFixes: Set<string>, cleanRuns: Map<string, Run>): string {
  const found = problems(entry, knownFixes);

  if (found.length > 0) return `invalid: ${found.join("; ")}`;

  const clean = cleanRuns.get(entry.test) ?? runTest(entry.test);
  cleanRuns.set(entry.test, clean);

  if (clean.exitCode !== 0) return `test fails on the fixed code:\n${clean.output.slice(-2000)}`;

  const revert = join(root, entry.revert);

  if (run(["git", "apply", "--check", revert], root).exitCode !== 0)
    return "revert patch does not apply";
  git("apply", revert);

  try {
    const reverted = runTest(entry.test);

    if (reverted.exitCode === 0) return "test still passes with the fix reverted";

    if (!reverted.output.includes("Counterexample"))
      return `test fails with the fix reverted, but not through a property counterexample:\n${reverted.output.slice(-2000)}`;

    return "covered";
  } finally {
    git("apply", "-R", revert);
  }
}

const manifest = manifestSchema.parse(JSON.parse(readFileSync(manifestPath, "utf8")));

const knownFixes = fixCommits();

const cleanRuns = new Map<string, Run>();

const covered = new Set<string>();

for (const entry of manifest) {
  const verdict = checkEntry(entry, knownFixes, cleanRuns);
  console.log(`${entry.commit} ${verdict === "covered" ? "COVERED" : "NOT COVERED"} ${entry.bug}`);

  if (verdict === "covered") covered.add(git("rev-parse", "--short=7", entry.commit));
  else console.log(`  ${verdict.replaceAll("\n", "\n  ")}`);
}

console.log(`fix commits: ${knownFixes.size}`);

console.log(`covered=${covered.size}`);
