import { describe, expect, test } from "bun:test";
import fc from "fast-check";
import { createEmailClient } from "../core.js";
import { EmailValidationError } from "../errors.js";
import { memoryAdapter } from "../testing.js";
import type { EmailNativeObject, EmailNativeValue } from "../types.js";
import { message } from "../../test-support/core-fixtures.js";
import { rejectionOf } from "../../test-support/assertions.js";

const MAX_NATIVE_NODES = 1_000_000;

const MAX_NATIVE_TEXT_LENGTH = 32 * 1024 * 1024;

const key = fc.string({ minLength: 1, maxLength: 8 });

// Where the oversized or cyclic value sits inside the adapter's native entry.
const nesting = fc.array(key, { maxLength: 4 });

function nestedUnder(path: readonly string[], value: EmailNativeValue): EmailNativeObject {
  return path.reduceRight<EmailNativeObject>((inner, name) => ({ [name]: inner }), { value });
}

function sendNative(entry: EmailNativeObject) {
  const adapter = memoryAdapter("primary");
  const client = createEmailClient({ adapters: [adapter] });

  return { sending: client.send(message, { native: { primary: entry } }), sent: adapter.raw.sent };
}

// One string shared by enough slots that its copies pass the text budget.
const sharedText = fc.record({
  length: fc.integer({ min: 512 * 1024, max: 4 * 1024 * 1024 }),
  extra: fc.integer({ min: 1, max: 4 }),
  path: nesting,
});

// One row shared by enough slots, or a chain of arrays that each repeat the level below, so the
// expanded copy passes the node budget while the graph itself stays small.
const sharedNodes = fc.oneof(
  fc.record({
    kind: fc.constant("rows"),
    width: fc.integer({ min: 2, max: 2000 }),
    extra: fc.integer({ min: 1, max: 50 }),
    path: nesting,
  }),
  fc.record({
    kind: fc.constant("fanout"),
    width: fc.integer({ min: 2, max: 4 }),
    extra: fc.integer({ min: 0, max: 1 }),
    path: nesting,
  }),
);

function expandedGraph(kind: string, width: number, extra: number): EmailNativeValue {
  if (kind === "rows") {
    const row = Array.from({ length: Math.ceil(MAX_NATIVE_NODES / width) + extra }, (_, index) => index);

    return Array.from({ length: width }, () => row);
  }

  let level: EmailNativeValue = "x";
  let expanded = 1;

  while (expanded <= MAX_NATIVE_NODES * width ** extra) {
    const below = level;
    level = Array.from({ length: width }, () => below);
    expanded *= width;
  }

  return level;
}

// The entry plus a chain of nested objects and arrays; the deepest points back at one of them.
const cycle = fc
  .array(fc.constantFrom("object", "array"), { maxLength: 20 })
  .chain((children) =>
    fc.record({ children: fc.constant(children), target: fc.nat({ max: children.length }) }),
  );

function cyclicEntry(children: readonly string[], target: number): EmailNativeObject {
  const entry: Record<string, EmailNativeValue> = {};
  const containers: (Record<string, EmailNativeValue> | EmailNativeValue[])[] = [entry];

  for (const kind of children) {
    const child: Record<string, EmailNativeValue> | EmailNativeValue[] = kind === "array" ? [] : {};
    const parent = containers.at(-1) ?? entry;

    if (Array.isArray(parent)) parent.push(child);
    else parent[`k${containers.length}`] = child;

    containers.push(child);
  }

  const deepest = containers.at(-1) ?? entry;
  const ancestor = containers[target] ?? entry;

  if (Array.isArray(deepest)) deepest.push(ancestor);
  else deepest.loop = ancestor;

  return entry;
}

const sharedButSmall = fc
  .tuple(fc.jsonValue({ maxDepth: 3 }), fc.integer({ min: 1, max: 8 }), nesting)
  .map(([shared, copies, path]) => nestedUnder(path, Array.from({ length: copies }, () => shared)));

describe("fix 6b56f95 (#366): native option snapshots are bounded and reject cycles", () => {
  test("a shared string whose copies pass the text budget is rejected before any send", async () => {
    await fc.assert(
      fc.asyncProperty(sharedText, async ({ length, extra, path }) => {
        const chunk = "x".repeat(length);
        const slots = Math.floor(MAX_NATIVE_TEXT_LENGTH / length) + extra;
        const { sending, sent } = sendNative(nestedUnder(path, Array.from({ length: slots }, () => chunk)));

        const error = await rejectionOf(sending, EmailValidationError);

        expect(error.message).toBe("Native options are too large.");
        expect(sent).toHaveLength(0);
      }),
      { numRuns: 20 },
    );
  });

  test("shared containers that expand past the node budget are rejected before any send", async () => {
    await fc.assert(
      fc.asyncProperty(sharedNodes, async ({ kind, width, extra, path }) => {
        const { sending, sent } = sendNative(nestedUnder(path, expandedGraph(kind, width, extra)));

        const error = await rejectionOf(sending, EmailValidationError);

        expect(error.message).toBe("Native options are too large.");
        expect(sent).toHaveLength(0);
      }),
      { numRuns: 8 },
    );
  }, 30_000);

  test("a native entry that refers back to any ancestor is rejected as a cycle", async () => {
    await fc.assert(
      fc.asyncProperty(cycle, async ({ children, target }) => {
        const { sending, sent } = sendNative(cyclicEntry(children, target));

        const error = await rejectionOf(sending, EmailValidationError);

        expect(error.message).toBe("Native options must not contain cycles.");
        expect(sent).toHaveLength(0);
      }),
      { numRuns: 200 },
    );
  });

  test("small acyclic entries with shared references are still sent", async () => {
    await fc.assert(
      fc.asyncProperty(sharedButSmall, async (entry) => {
        const { sending, sent } = sendNative(entry);

        await sending;

        expect(sent).toHaveLength(1);
      }),
      { numRuns: 100 },
    );
  });
});
