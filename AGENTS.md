# Email SDK Agent Instructions

These instructions are local to this repository. Keep repo-specific release guidance here instead of global agent memory or global skills.

## Project

- Published package: `@opencoredev/email-sdk`
- CLI binary: `email-sdk`
- Package directory: `packages/email-sdk`
- Convex component: `@opencoredev/convex-email` in `packages/convex-email` (see [Convex Component](#convex-component))
- Prefer `bun` and `bunx`.
- SMTP delivery runs on Nodemailer (the package's only runtime dependency). Every other adapter calls its provider's HTTP API through the SDK's own `fetch` code.

## Testing

Read the matching skill before you test or report a change as done:

- [`.agents/skills/test-email-sdk`](.agents/skills/test-email-sdk/SKILL.md): SDK, CLI, adapters, SMTP, and the Convex component. It defines the proof levels (unit, local wire, live auth, live send) and the credential-free SMTP check `bun scripts/check-smtp-local.ts`.
- [`.agents/skills/test-email-sdk-docs`](.agents/skills/test-email-sdk-docs/SKILL.md): the `apps/docs` docs site, including previews.

State the proof level each claim reached. A unit test with stubbed `fetch` doesn't prove delivery, and a missing credential is NOT CHECKED, not a pass. Several worktrees share this host's Docker and ports, so stop only the containers and processes you started.

## SDK and CLI Changes

For every user-visible SDK or CLI change, include a changeset in the same PR:

```bash
bun run changeset
```

Pick the bump honestly:

- `patch` for fixes
- `minor` for new features
- `major` for breaking changes

Changesets create random friendly filenames in `.changeset/`. The filename does not need to match the PR name. Commit the generated `.changeset/*.md` file with the code change.

Normal feature PRs do not publish. Changesets accumulate on `main`; the `Version packages` PR is the release button.

## Release Checks

Before merging release-sensitive SDK or CLI work, run:

```bash
bun run release:ci
```

That runs the anti-slop lint gate, type checks, tests, community registry + docs version validation,
build, and npm package dry-run.

Lint guidance lives in [Local Checks](#local-checks) and
[Anti-slop Lint](#anti-slop-lint-never-disable) below.

`release:ci` does not run the SMTP wire check or live gates. Run those separately when your change touches them (see the `test-email-sdk` skill).

## Local Checks

Lint the files you touched before committing:

```bash
bunx oxlint <path>
```

Do not run `bun run check` casually: it runs `oxfmt --write` across the whole
repo, which reformats roughly 170 files that have drifted from the formatter.
CI does not enforce formatting, so a repo-wide reformat only adds noise to
your diff.

## Anti-slop Lint (never disable)

Oxlint runs the vendored [anti-slop](https://github.com/dmmulroy/anti-slop)
plugin from `tools/oxlint/anti-slop/`, with every rule at `"error"`.
`bun run lint` (first step of `release:ci`, so CI fails on it) runs oxlint with
`--deny-warnings` and then `scripts/check-lint-policy.ts`, which fails when:

- a plugin rule or `oxc/no-accumulating-spread` is missing or below `"error"`
- `.oxlintrc.json` gains `overrides`, a nested oxlint config appears, or an
  ignore pattern is not on the script's allowlist
- any source file contains `oxlint-disable`, `eslint-disable`, `@ts-ignore`,
  or `@ts-nocheck`
- a vendored plugin file changes without a refreshed `checksums.json`

These rules are not negotiable, for humans or agents:

- Never disable, downgrade, ignore, or override an anti-slop rule, and never
  add a disable comment, even for one line. Fix the code.
- Never edit `check-lint-policy.ts`, the allowlists in it, or `checksums.json`
  to get a change through. Changes to the gate itself need Leo's explicit
  approval in the PR description.
- Fix findings honestly. Parse unknown input at the boundary (zod) instead of
  scattering `typeof` checks; replace open dictionaries with real types; put a
  `// SAFETY:` comment that states the actual invariant above any unavoidable
  `as` assertion. Do not launder types through `any`, `unknown`, or chained
  casts to satisfy a rule.
- `require-readable-spacing` is autofixable: `bunx oxlint --fix <path>`.
- To update the vendored plugin, follow `tools/oxlint/anti-slop/UPSTREAM.md`
  and keep `oxlint` and `@oxlint/plugins` pinned to the same exact version.

When adding or changing a provider adapter, verify it against a live account. These scripts read provider credentials from the repo-root `.env.local`, then `.env`, then your shell environment:

```bash
bun run live:resend
bun run live:sequenzy
bun run live:lettermint
bun run live:lettr
# Adapters without a script alias run directly:
bun scripts/check-jetemail-account.ts
bun scripts/check-primitive-account.ts
```

By default they only verify that the credentials authenticate; no email is sent.
Set `<PROVIDER>_LIVE_SEND=true` (plus the provider's from/to env vars, e.g.
`SEQUENZY_LIVE_SEND=true`) to send a real test message.

`adapter-verification.json` is the source of truth for live gates. Add a check
there only after its command is safe by default, emits no credentials, and can
authenticate without sending email. `bun run live:plan <base> <head>` selects
the registered checks affected by a diff; `LIVE_ADAPTERS=all bun run live:plan`
selects every live gate for a manual release rehearsal. `bun run live:run --
<adapter list>` executes the selected checks with every `*_LIVE_SEND` flag
removed from the child environment. CI sets `LIVE_ADAPTERS_EXCLUDE=graph` so
`live:plan` never selects Graph there: CI has no Microsoft Graph credentials.
Run `bun run live:graph` locally to check that adapter. The CI live job runs
only on manual `workflow_dispatch`, because CI has no provider credentials; run
live gates locally with `bun run live:run -- <adapter list>` or
`bun run live:<adapter>`.

## Telemetry

The SDK and CLI send anonymous PostHog telemetry from
`packages/email-sdk/src/telemetry.ts`.

- `bun test` never sends live telemetry: a Bun `[test] preload`
  (`packages/email-sdk/test-preload.ts`) sets `EMAIL_SDK_TELEMETRY=0` for every
  in-process run, regardless of `NODE_ENV`. Bun only reads the cwd's
  `bunfig.toml`, so the preload is wired from both the repo-root `bunfig.toml`
  and `packages/email-sdk/bunfig.toml` — keep the two entries in sync.
- Tests that need capture enabled construct clients with injected
  `env`/`fetch`/`configDir` overrides instead of relying on `process.env`.
- User-facing opt-outs: `EMAIL_SDK_TELEMETRY=0` (or `DO_NOT_TRACK=1`), or
  `createEmailClient({ telemetry: false })`.

## Convex Component

`@opencoredev/convex-email` (`packages/convex-email`) is a public Convex
Component package. User-visible component changes require a changeset, just
like Email SDK changes. The release workflow publishes it from accumulated
changesets; normal feature PRs do not publish directly.

Its `build`, `test`, and `check-types` scripts run through turbo with the rest
of the workspace, so `release:ci` covers them, and `pack:check` already
includes its `npm pack --dry-run`. Running `bun test` directly inside the
package requires `@opencoredev/email-sdk` to be built first (`bun run build`
at the repo root); turbo handles that ordering for you.

Convex rejects `"use node"` modules inside components, so everything under
`src/component/` must run in the default Convex runtime: no Node built-ins and no
`@opencoredev/email-sdk` client import (only `/webhooks`). Provider requests run in
the app's sender action, built by `emailSender()` in `src/node/`. `convex-test`
does not enforce this rule; `bun run convex:deploy-check` deploys a scratch app
to a local Convex backend and does, and CI runs it.

The Convex `_generated/` files under `src/component/_generated` are committed
generic stubs whose types derive from `src/component/schema.ts`, so schema
changes usually do not require regeneration. `bun run codegen` (in the package)
needs a configured Convex deployment, so it is effectively maintainer-only.

## Major Versions

Major versions need migration notes in the PR that introduces the breaking change. Include before/after examples for changed imports, options, CLI flags, adapter behavior, or public types.

Do not merge a `Version packages` PR for a major version unless the migration path is documented.

## Docs Site

The docs/marketing site lives in `apps/docs`, built with Blume (Astro), and
deploys to Vercel as server output. Blume needs Node 22.19 or later.

- `cd apps/docs && bun run dev`: local dev server (port 4321).
- `bun run build`: runs the prebuild checks and generators (email registry,
  adapter FAQ, compare pages, Notra posts, feeds, OG cards), `blume build`,
  then `scripts/patch-vercel-config.ts`, which adds the security headers and
  the `/?mode=agent` rewrite to `.vercel/output/config.json`.
- `bun run validate` (`blume validate --strict`) and `bun run audit`
  (`blume audit`, after a build) check links, anchors, redirects, and metadata.
- `bun run types:check`: `tsc` over `lib/`, `components/`, and `scripts/`.

Content: `content/docs` (current docs), `content/blog` (posts),
`content/compare` (generated from `lib/compare.ts` by
`bun run compare:generate`; do not edit by hand), `content/tools`, and the
project pages in `content/(project)`. Archived docs live in
`content/v<release>/docs`, listed in `lib/versions.ts`; `blume.config.ts`
registers them as Blume versions and redirects the old `/docs/v/<release>/...`
URLs to `/v<release>/docs/...`. The adapter pages end in a generated FAQ
section (`bun run adapter-faq:generate`).

Set `NOTRA_API_KEY` for the blog fetch (local: `apps/docs/.env.local`;
production: the Vercel project env). The build writes published Notra posts to
`content/blog/(notra)/` (gitignored); without the key it builds the committed
posts only. New Notra posts appear on the next build.

`.github/workflows/blog-schedule.yml` rebuilds the site by hitting a Vercel
deploy hook on the `notra-published` `repository_dispatch` event, a daily cron,
or manual `workflow_dispatch`. It needs the `VERCEL_DEPLOY_HOOK_URL` secret;
without it the job no-ops.

Page dates come from git history. `bun run lastmod:generate` regenerates the
adapter FAQs, then writes each docs, project, and tools page's `lastModified`
front matter (the date step is also the first prebuild step, where a stale FAQ
still fails `adapter-faq:check`): the newest commit that changed the page or a data file its
components render (the map lives in `lib/lastmod.ts`), skipping the Blume
migration commit and reading older history from the Fumadocs paths. Commit its
output with your content change. It also writes `lib/custom-page-dates.json`
for the homepage and the /blog index, which have no front matter; the
post-build sitemap patch reads it. Compare pages take their dates from
`lib/compare.ts` and blog posts from their own front matter. The Vercel project
needs `VERCEL_DEEP_CLONE=true` so the prebuild step sees full history; in a
shallow clone it keeps the committed dates.

`components/layout/Layout.astro` replaces Blume's JSON-LD with the site's own
graph from `lib/structured-data.ts`: FAQPage on adapter and compare pages,
BreadcrumbList everywhere below the homepage, WebApplication for tools, and
CollectionPage and Blog for the /compare and /blog indexes.

## Homebrew Formula

`Formula/email-sdk.rb` tracks the latest published npm release. To regenerate
its `url` and `sha256` from the published tarball:

```bash
bun run homebrew:update
```

Only run it once the version is live on npm. After a publish,
`.github/workflows/release.yml` runs it automatically and, if the formula
changed, opens an `automation/homebrew-formula-<version>` PR. Merge that PR to
point Homebrew at the new release.

## CI and Publishing

- CI lives in `.github/workflows/ci.yml` and runs `bun run release:ci` on Tenki runners. Pull requests from forks fall back to GitHub-hosted `ubuntu-latest`, because Tenki runners never pick up fork jobs.
- 2026-07-06: Turbo >=2.9.17 ignores `peerDependencies` when building the
  package graph (vercel/turborepo#13025), so convex-email's
  `@opencoredev/email-sdk` peer range no longer creates the
  `convex-email#test -> email-sdk#build` edge on its own. convex-email
  therefore also lists `@opencoredev/email-sdk` as a `workspace:*` dev
  dependency; keep that entry, or `turbo test` runs the convex-email tests
  against an unbuilt email-sdk and CI fails with "Cannot find module".
  Verify edges with `bunx turbo run test --dry=json`.
- `turbo test` splits email-sdk's tests in two tasks: `test:src` runs
  `src/` with no build dependency, alongside `email-sdk#build`, and `test`
  runs `examples/`, which import the built package, after the build. Put
  new email-sdk test files under one of those folders, or turbo runs
  neither. Plain `bun test` inside the package still runs every file.
- Release publishing lives in `.github/workflows/release.yml`.
- npm publishing uses GitHub-hosted Actions for Trusted Publishing/OIDC.
- After a publish, `release.yml` posts a non-blocking PostHog release
  annotation; it needs the `POSTHOG_PERSONAL_API_KEY` secret and is skipped
  with a notice when the secret is absent.
- Do not move npm publishing to Depot unless npm supports Depot as a trusted publisher or the project intentionally switches to token-based publishing.
