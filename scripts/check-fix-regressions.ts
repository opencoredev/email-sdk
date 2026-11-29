import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync } from "node:fs";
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

type Entry = z.infer<typeof entrySchema>;

type Run = { exitCode: number; output: string };

function run(cmd: string[], cwd: string, extraEnv: Record<string, string> = {}): Run {
  const result = Bun.spawnSync(cmd, {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, ...extraEnv, EMAIL_SDK_TELEMETRY: "0", FORCE_COLOR: "0", NO_COLOR: "1" },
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

function runProperty(tree: string, entry: Entry): Run {
  const cwd = packageDir(tree, entry.test);

  return run(
    ["bun", "test", `./${relative(cwd, join(tree, entry.test))}`, "-t", escapeRegExp(entry.property)],
    cwd,
  );
}

function reportedAs(output: string, status: "pass" | "fail", property: string): boolean {
  return output.split("\n").some((line) => line.startsWith(`(${status}) `) && line.includes(property));
}

function patchedFiles(revert: string): string[] {
  return git(root, "apply", "--numstat", revert)
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t")[2] ?? "");
}

function commitFiles(commit: string): Set<string> {
  return new Set(git(root, "show", "--format=", "--name-only", "--first-parent", commit).split("\n").filter(Boolean));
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

  if (files.length === 0) found.push(`${entry.revert} changes nothing`);

  for (const file of files) {
    if (testFilePattern.test(file)) found.push(`${entry.revert} edits test file ${file}`);
    else if (!allowed.has(file))
      found.push(`${entry.revert} edits ${file}, which ${entry.commit} did not change`);
  }

  return found;
}

function checkEntry(tree: string, entry: Entry, knownFixes: Set<string>): string {
  const found = problems(entry, knownFixes);

  if (found.length > 0) return `invalid: ${found.join("; ")}`;

  const clean = runProperty(tree, entry);

  if (clean.exitCode !== 0 || !reportedAs(clean.output, "pass", entry.property))
    return `property "${entry.property}" does not pass on the fixed code:\n${clean.output.slice(-2000)}`;

  const revert = join(root, entry.revert);

  if (run(["git", "apply", "--check", revert], tree).exitCode !== 0) return "revert patch does not apply";

  git(tree, "apply", revert);

  const reverted = runProperty(tree, entry);

  git(tree, "checkout", "--", ".");

  if (reverted.exitCode === 0) return "property still passes with the fix reverted";

  if (reverted.output.includes("Unhandled error"))
    return `the reverted run hit an unhandled error outside the property:\n${reverted.output.slice(-2000)}`;

  if (!reportedAs(reverted.output, "fail", entry.property) || !reverted.output.includes("Counterexample"))
    return `property "${entry.property}" did not fail through a fast-check counterexample:\n${reverted.output.slice(-2000)}`;

  return "covered";
}

function snapshotTree(scratch: string): string {
  const index = join(scratch, "index");
  const env = { GIT_INDEX_FILE: index };

  for (const args of [["read-tree", "HEAD"], ["add", "-A"]]) {
    const result = run(["git", ...args], root, env);

    if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.output}`);
  }

  const tree = run(["git", "write-tree"], root, env);

  if (tree.exitCode !== 0) throw new Error(`git write-tree failed: ${tree.output}`);

  const commit = git(root, "commit-tree", tree.output.trim(), "-p", "HEAD", "-m", "fix-regressions snapshot");
  const checkout = join(scratch, "tree");

  git(root, "worktree", "add", "--detach", checkout, commit);

  for (const parent of ["", "packages", "apps"]) {
    const dirs = parent === "" ? [""] : readdirSync(join(root, parent)).map((name) => join(parent, name));

    for (const dir of dirs) {
      for (const linked of ["node_modules", "dist"]) {
        const source = join(root, dir, linked);

        if (existsSync(source) && existsSync(join(checkout, dir))) symlinkSync(source, join(checkout, dir, linked));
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

try {
  const tree = snapshotTree(scratch);

  for (const entry of manifest) {
    const verdict = checkEntry(tree, entry, knownFixes);

    console.log(`${entry.commit} ${verdict === "covered" ? "COVERED" : "NOT COVERED"} ${entry.bug}`);

    if (verdict === "covered") covered.add(git(root, "rev-parse", "--short=7", entry.commit));
    else {
      failures += 1;
      console.log(`  ${verdict.replaceAll("\n", "\n  ")}`);
    }
  }
} finally {
  run(["git", "worktree", "remove", "--force", join(scratch, "tree")], root);
  rmSync(scratch, { recursive: true, force: true });
  run(["git", "worktree", "prune"], root);
}

console.log(`fix commits: ${knownFixes.size}`);

console.log(`covered=${covered.size}`);

if (failures > 0) {
  console.error(`${failures} manifest entries are not covered`);
  process.exit(1);
}
