import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

// Blume's vercel() analytics adapter renders @vercel/analytics/astro, whose
// client script defines <vercel-analytics> at module top level. After a
// production deploy, <ClientRouter /> swaps in HTML whose script URL carries a
// new ?dpl= query, so the browser evaluates that module a second time in the
// same document. This test evaluates the shipped script twice as two separate
// modules, against a registry that rejects duplicate names the way the
// browser's CustomElementRegistry does.

const blumeDir = dirname(Bun.resolveSync("blume/analytics", import.meta.dir));

const entryPath = Bun.resolveSync("@vercel/analytics/astro", blumeDir);

const componentFile = /export \{ default \} from ['"](\.\/[\w.-]+\.astro)['"]/.exec(
  await readFile(entryPath, "utf8"),
)?.[1];

if (componentFile === undefined) {
  throw new Error("@vercel/analytics/astro no longer re-exports an .astro component: " + entryPath);
}

const componentPath = join(dirname(entryPath), componentFile);

const calls: string[] = [];

const registry = new Map<string, CustomElementConstructor>();

const fakeGlobals = {
  __vercelAnalyticsTest: { calls },
  customElements: {
    define(name: string, constructor: CustomElementConstructor) {
      if (registry.has(name)) {
        throw new DOMException(
          "Failed to execute 'define' on 'CustomElementRegistry': the name \"" +
            name +
            "\" has already been used with this registry",
          "NotSupportedError",
        );
      }

      registry.set(name, constructor);
    },
    get: (name: string) => registry.get(name),
  },
  HTMLElement: class {
    dataset = { props: "{}", params: "{}", pathname: "/docs/plugins" };
  },
  window: {},
};

const stubModule = [
  "const { calls } = globalThis.__vercelAnalyticsTest;",
  'export const inject = () => calls.push("inject");',
  'export const pageview = ({ path }) => calls.push("pageview " + path);',
  "export const computeRoute = (path) => path;",
].join("\n");

const workDir = await mkdtemp(join(tmpdir(), "vercel-analytics-test-"));

const savedGlobals = new Map<string, PropertyDescriptor | undefined>();

beforeAll(async () => {
  const source = await readFile(componentPath, "utf8");
  const script = /<script>([\s\S]*?)<\/script>/.exec(source)?.[1];

  if (script === undefined) throw new Error("no <script> block in " + componentPath);

  await mkdir(join(workDir, "astro"));
  await writeFile(join(workDir, "index.mjs"), stubModule);
  await writeFile(join(workDir, "astro", "first.ts"), script);
  await writeFile(join(workDir, "astro", "second.ts"), script);

  for (const [name, value] of Object.entries(fakeGlobals)) {
    savedGlobals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
});

afterAll(async () => {
  for (const [name, descriptor] of savedGlobals) {
    if (descriptor === undefined) Reflect.deleteProperty(globalThis, name);
    else Object.defineProperty(globalThis, name, descriptor);
  }

  await rm(workDir, { recursive: true, force: true });
});

test("the Vercel Analytics script survives a second evaluation in the same document", async () => {
  await import(join(workDir, "astro", "first.ts"));
  await import(join(workDir, "astro", "second.ts"));

  const VercelAnalytics = registry.get("vercel-analytics");

  if (VercelAnalytics === undefined) throw new Error("vercel-analytics was never defined");

  new VercelAnalytics();

  expect(calls).toEqual(["inject", "pageview /docs/plugins"]);
});
