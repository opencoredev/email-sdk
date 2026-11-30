import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import fc from "fast-check";

import { type ParsedRoute, patchVercelRoutes } from "./vercel-config-patch";
import { securityHeaders } from "./vercel-headers";
import { type ArchivedDocsVersion, archivedDocsVersions, archivedVersionContentPath } from "./versions";

type Outcome = {
  headers: Map<string, string>;
  status?: number;
  location?: string;
  dest?: string;
};

// Walks the routes ahead of the filesystem handler the way Vercel's Build
// Output API does: matching routes add their headers, a route with a status
// or a dest ends the walk, and so does a match without "continue".
function resolveRequest(
  routes: readonly ParsedRoute[],
  path: string,
  query: URLSearchParams,
): Outcome {
  const headers = new Map<string, string>();

  for (const route of routes) {
    if (route.handle === "filesystem") return { headers };

    if (route.src === undefined) continue;

    const match = new RegExp(route.src).exec(path);

    if (!match) continue;

    const conditionsHold = (route.has ?? []).every(
      (condition) => condition.type === "query" && query.get(condition.key) === condition.value,
    );

    if (!conditionsHold) continue;

    for (const [name, value] of Object.entries(route.headers ?? {})) {
      headers.set(
        name.toLowerCase(),
        value.replaceAll(/\$(\d)/g, (_, group: string) => match[Number(group)] ?? ""),
      );
    }

    if (route.status !== undefined) {
      return { headers, status: route.status, location: headers.get("location") };
    }

    if (route.dest !== undefined) return { headers, dest: route.dest };

    if (route.continue !== true) return { headers };
  }

  return { headers };
}

function patchedRoutes(routes: readonly ParsedRoute[]) {
  const patch = patchVercelRoutes({ routes });

  return patch.kind === "changed" ? patch.routes : [...routes];
}

function escapeRegExp(value: string) {
  return value.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const segment = fc
  .stringMatching(/^[a-z0-9][a-z0-9-]{0,11}$/)
  .filter((value) => value !== "index");

const sitePath = fc
  .array(segment, { minLength: 1, maxLength: 3 })
  .map((segments) => "/" + segments.join("/"));

const homeLink = { Link: '</llms.txt>; rel="llms-txt"' };

// Routes "blume build" might write: header routes, redirects, and render
// rewrites, with the filesystem handler somewhere among them. Their header
// names stay clear of the security headers, as Blume's do.
const generatedRoute = fc.oneof(
  fc.record({
    src: sitePath.map((path) => "^" + escapeRegExp(path) + "(?:/.*)?$"),
    headers: fc.constantFrom({ "x-powered-by": "Blume" }, homeLink, { "x-markdown-tokens": "1024" }),
    continue: fc.constant(true),
  }),
  fc.record({
    src: sitePath.map((path) => "^" + escapeRegExp(path) + "$"),
    status: fc.constant(308),
    headers: sitePath.map((location) => ({ Location: location })),
  }),
  fc.record({
    src: sitePath.map((path) => "^" + escapeRegExp(path) + "$"),
    dest: fc.constant("_render"),
  }),
  fc.constant({ src: "^/$", headers: homeLink, continue: true }),
);

const generatedConfig = fc
  .tuple(fc.array(generatedRoute, { maxLength: 8 }), fc.array(generatedRoute, { maxLength: 4 }))
  .map(([beforeFilesystem, afterFilesystem]): ParsedRoute[] => [
    ...beforeFilesystem,
    { handle: "filesystem" },
    ...afterFilesystem,
  ]);

const requestPath = fc.webPath().map((path) => (path.startsWith("/") ? path : "/" + path));

const unrelatedQuery = fc.array(
  fc.tuple(
    fc.stringMatching(/^[a-z]{1,8}$/).filter((key) => key !== "mode"),
    fc.stringMatching(/^[a-z0-9]{0,8}$/),
  ),
  { maxLength: 3 },
);

describe("fix 98b12ed (#321): security headers and the agent rewrite ship in the Build Output config", () => {
  test("every path gets the security headers, whatever routes blume build wrote", () => {
    fc.assert(
      fc.property(generatedConfig, requestPath, (routes, path) => {
        const outcome = resolveRequest(patchedRoutes(routes), path, new URLSearchParams());

        const served = Object.keys(securityHeaders).map((name) => [
          name,
          outcome.headers.get(name.toLowerCase()),
        ]);

        expect(Object.fromEntries(served)).toEqual(securityHeaders);
      }),
      { numRuns: 200 },
    );
  });

  test("/?mode=agent serves the agent guide, whatever other query parameters come with it", () => {
    fc.assert(
      fc.property(generatedConfig, unrelatedQuery, (routes, extra) => {
        const query = new URLSearchParams([...extra, ["mode", "agent"]]);

        expect(resolveRequest(patchedRoutes(routes), "/", query).dest).toBe("/agents.md");
      }),
      { numRuns: 200 },
    );
  });
});

const docsAppRoot = join(import.meta.dir, "..");

function archivedPageExists(version: ArchivedDocsVersion, slug: string) {
  const contentRoot = join(docsAppRoot, archivedVersionContentPath(version));

  return existsSync(join(contentRoot, slug + ".mdx")) || existsSync(join(contentRoot, slug, "index.mdx"));
}

// Every page below an archive's docs root, read from the versioned content:
// "adapters/index.mdx" is the page "adapters", "adapters/resend.mdx" the page
// "adapters/resend". The docs root itself is a blume.config.ts redirect.
const archivedPages = archivedDocsVersions.flatMap((version) =>
  readdirSync(join(docsAppRoot, archivedVersionContentPath(version)), {
    recursive: true,
    encoding: "utf8",
  }).flatMap((file) => {
    if (!file.endsWith(".mdx")) return [];

    const slug = file.replace(/\.mdx$/, "").replace(/(?:^|\/)index$/, "");

    return slug === "" ? [] : [{ version, slug }];
  }),
);

describe("fix e6ae7d2 (#49): a nested index.md resolves to its archived page", () => {
  const archivedVersion = fc.constantFrom(...archivedDocsVersions);

  const nestedSlug = fc
    .array(segment, { minLength: 1, maxLength: 4 })
    .map((slugs) => slugs.join("/"));

  test("a nested index.md under a real archived page redirects to that page's Markdown", () => {
    fc.assert(
      fc.property(
        generatedConfig,
        fc.constantFrom(...archivedPages),
        fc.boolean(),
        (routes, page, legacyUrl) => {
          const prefix = legacyUrl
            ? "/docs/v/" + page.version.release
            : "/" + page.version.id + "/docs";

          const outcome = resolveRequest(
            patchedRoutes(routes),
            prefix + "/" + page.slug + "/index.md",
            new URLSearchParams(),
          );

          const target = "/" + page.version.id + "/docs/" + page.slug + ".md";

          expect({ status: outcome.status, location: outcome.location }).toEqual({
            status: 308,
            location: target,
          });

          expect(archivedPageExists(page.version, page.slug)).toBe(true);
        },
      ),
      { numRuns: 200 },
    );
  });

  test("legacy /docs/v/<release>/<slug>/index.md redirects to /<id>/docs/<slug>.md", () => {
    fc.assert(
      fc.property(generatedConfig, archivedVersion, nestedSlug, (routes, version, slug) => {
        const outcome = resolveRequest(
          patchedRoutes(routes),
          "/docs/v/" + version.release + "/" + slug + "/index.md",
          new URLSearchParams(),
        );

        expect({ status: outcome.status, location: outcome.location }).toEqual({
          status: 308,
          location: "/" + version.id + "/docs/" + slug + ".md",
        });
      }),
      { numRuns: 200 },
    );
  });

  test("/<id>/docs/<slug>/index.md redirects to /<id>/docs/<slug>.md", () => {
    fc.assert(
      fc.property(generatedConfig, archivedVersion, nestedSlug, (routes, version, slug) => {
        const outcome = resolveRequest(
          patchedRoutes(routes),
          "/" + version.id + "/docs/" + slug + "/index.md",
          new URLSearchParams(),
        );

        expect({ status: outcome.status, location: outcome.location }).toEqual({
          status: 308,
          location: "/" + version.id + "/docs/" + slug + ".md",
        });
      }),
      { numRuns: 200 },
    );
  });
});
