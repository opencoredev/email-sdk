import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { z } from "zod";

const packReportSchema = z.object({
  filename: z.string(),
  files: z.array(z.object({ path: z.string(), mode: z.number() })),
});

type PackReport = z.infer<typeof packReportSchema>;

const root = resolve(import.meta.dir, "..");

const scratchBase = process.env.JCODE_SCRATCH_DIR ?? tmpdir();

await mkdir(scratchBase, { recursive: true });

const scratch = await mkdtemp(join(scratchBase, "email-sdk-pack-check-"));

try {
  const packed = join(scratch, "packed");
  await mkdir(packed);

  console.log("Packing public packages and Convex component...");
  const core = await pack(join(root, "packages/email-sdk"), packed);
  await pack(join(root, "packages/convex-email"), packed);

  assertCoreTarball(core);

  const coreTarball = join(packed, core.filename);
  const install = join(scratch, "install");
  await mkdir(install);
  await writeFile(
    join(install, "package.json"),
    `${JSON.stringify({ private: true, type: "module" }, null, 2)}\n`,
  );

  console.log("Installing packed public packages in a clean project...");
  await run(
    [
      "npm",
      "install",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      coreTarball,
      "ai@^7.0.0",
      "@react-email/render@^2.1.0",
      "react@^19.0.0",
      "react-dom@^19.0.0",
      "typescript-min@npm:typescript@5.8.3",
      "typescript@6.0.3",
      "@types/node@^20.0.0",
      "@types/react@^19.0.0",
    ],
    install,
  );

  const smoke = join(install, "smoke.mjs");
  await writeFile(smoke, smokeProgram());
  const commonJsSmoke = join(install, "smoke.cjs");
  await writeFile(commonJsSmoke, commonJsSmokeProgram());
  const commonJsRenderSmoke = join(install, "render-smoke.cjs");
  await writeFile(commonJsRenderSmoke, commonJsRenderSmokeProgram());

  const commonJsTypes = join(install, "consumer.cts");
  await writeFile(commonJsTypes, commonJsTypeProgram());
  // Module augmentation is global to a compilation, so the metadata consumer compiles alone.
  const metadataTypes = join(install, "metadata-register.mts");
  await writeFile(metadataTypes, metadataRegisterTypeProgram());
  console.log("Compiling installed-package typed consumers...");

  for (const [compiler, module] of [
    ["typescript-min", "nodenext"],
    ["typescript", "nodenext"],
    ["typescript", "node20"],
  ]) {
    await run(
      [
        "node",
        join(install, "node_modules", compiler, "bin/tsc"),
        "--noEmit",
        "--strict",
        "--skipLibCheck",
        "--target",
        "es2022",
        "--module",
        module,
        commonJsTypes,
      ],
      install,
    );
    await run(
      [
        "node",
        join(install, "node_modules", compiler, "bin/tsc"),
        "--noEmit",
        "--strict",
        "--skipLibCheck",
        "--target",
        "es2022",
        "--module",
        module,
        metadataTypes,
      ],
      install,
    );
  }

  console.log("Running installed-package smoke tests under Node...");
  await run(["node", smoke], install);
  await run(["node", commonJsSmoke], install);
  // React picks its JSX runtime build from NODE_ENV when it is required, so the CommonJS render
  // runs in its own process with NODE_ENV=production and renders a real component through the
  // dynamically imported @react-email/render.
  await run(["node", commonJsRenderSmoke], install, { ...process.env, NODE_ENV: "production" });
  console.log("Running installed-package smoke tests under Bun...");
  await run(["bun", smoke], install);
  await run(["bun", commonJsSmoke], install);
  await run(["bun", commonJsRenderSmoke], install, { ...process.env, NODE_ENV: "production" });
  console.log("Installed package smoke tests passed.");
} finally {
  await rm(scratch, { recursive: true, force: true });
}

async function pack(packageDir: string, destination: string): Promise<PackReport> {
  const output = await run(
    ["npm", "pack", "--json", "--silent", "--pack-destination", destination],
    packageDir,
  );

  const jsonStart = output.lastIndexOf("\n[");

  const report = z
    .array(packReportSchema)
    .parse(JSON.parse(output.slice(jsonStart >= 0 ? jsonStart + 1 : output.indexOf("["))));

  if (report.length !== 1) {
    throw new Error(`npm pack did not return one package for ${basename(packageDir)}.`);
  }

  return report[0];
}

function assertCoreTarball(report: PackReport) {
  const paths = new Set(report.files.map((file) => file.path));

  for (const required of [
    "README.md",
    "package.json",
    "dist/cli.js",
    "dist/react.d.ts",
    "dist/react.js",
    "dist/react-shadcn.d.ts",
    "dist/react-shadcn.js",
    "src/index.ts",
    "src/react.ts",
    "src/react-shadcn.tsx",
  ]) {
    if (!paths.has(required)) {
      throw new Error(`Email SDK tarball is missing ${required}.`);
    }
  }

  if ([...paths].some((path) => path.endsWith(".test.ts") || path.startsWith("type-tests/"))) {
    throw new Error("Email SDK tarball contains test-only source files.");
  }

  if (report.files.find((file) => file.path === "dist/cli.js")?.mode !== 0o755) {
    throw new Error("Email SDK CLI is not executable in the tarball.");
  }
}

async function run(command: string[], cwd: string, env = process.env): Promise<string> {
  const child = Bun.spawn(command, {
    cwd,
    env,
    stdout: "pipe",
    stderr: "pipe",
  });

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);

  if (exitCode !== 0) {
    throw new Error(
      `${command.join(" ")} failed in ${cwd}.\n${stdout}${stderr}`.trimEnd(),
    );
  }

  return stdout;
}

function smokeProgram(): string {
  return String.raw`
import { access, readFile, readdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = dirname(fileURLToPath(import.meta.url));
const coreDir = join(root, "node_modules/@opencoredev/email-sdk");

await importAllExports(coreDir, "@opencoredev/email-sdk");

const core = await import("@opencoredev/email-sdk");
const resend = await import("@opencoredev/email-sdk/resend");
const react = await import("@opencoredev/email-sdk/react");

if (
  typeof core.createEmailClient !== "function" ||
  typeof resend.resend !== "function" ||
  typeof react.renderEmail !== "function" ||
  typeof react.ShadcnEmail !== "function" ||
  typeof react.EmailButton !== "function"
) {
  throw new Error("Installed Email SDK exports are incomplete.");
}

// Exercise the emitted modules too. Source-only bundling misses broken
// re-exports at the boundary between the ESM and CommonJS builds.
if (globalThis.Bun) {
  const bundle = await Bun.build({
    entrypoints: [join(coreDir, "dist/cloudflare.js")],
    target: "browser",
  });
  await Bun.write(join(root, "cloudflare.mjs"), bundle.outputs[0]);
  const { cloudflare } = await import("./cloudflare.mjs");
  const adapter = cloudflare({ binding: { send: async () => ({ messageId: "test" }) } });
  const result = await adapter.send(
    { from: "a@example.com", to: "b@example.com", subject: "s", text: "t" },
    { adapter: "cloudflare", operation: "send", attempt: 1 },
  );
  if (result.id !== "test") throw new Error("Bundled Cloudflare adapter failed.");
}

await verifyDeclarationMaps(coreDir);

const coreCli = join(coreDir, "dist/cli.js");
const coreManifest = JSON.parse(await readFile(join(coreDir, "package.json"), "utf8"));
const coreVersion = spawnSync(process.execPath, [coreCli, "version"], {
  encoding: "utf8",
  env: { ...process.env, EMAIL_SDK_TELEMETRY: "0" },
});
if (
  coreVersion.status !== 0 ||
  !coreVersion.stdout.includes("@opencoredev/email-sdk") ||
  !coreVersion.stdout.includes(coreManifest.version)
) {
  throw new Error("Installed Email SDK CLI smoke test failed.");
}

async function verifyDeclarationMaps(packageDir) {
  for (const mapPath of await declarationMaps(join(packageDir, "dist"))) {
    const map = JSON.parse(await readFile(mapPath, "utf8"));
    for (const source of map.sources ?? []) {
      await access(resolve(dirname(mapPath), source));
    }
  }
}

async function importAllExports(packageDir, packageName) {
  const manifest = JSON.parse(await readFile(join(packageDir, "package.json"), "utf8"));
  for (const subpath of Object.keys(manifest.exports ?? {})) {
    await import(subpath === "." ? packageName : packageName + subpath.slice(1));
  }
}

async function declarationMaps(directory) {
  const paths = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) paths.push(...(await declarationMaps(path)));
    else if (!entry.name.startsWith("._") && entry.name.endsWith(".d.ts.map")) paths.push(path);
  }
  return paths;
}
`;
}

function commonJsTypeProgram(): string {
  return String.raw`
import sdk = require("@opencoredev/email-sdk");
import { resend } from "@opencoredev/email-sdk/resend";

const email: sdk.EmailClient = sdk.createEmailClient({
  adapters: [resend({ apiKey: "compile-only" })],
  telemetry: false,
});

void email.send({
  from: "sender@example.com",
  to: "recipient@example.com",
  subject: "Compile only",
  text: "This fixture is never executed.",
});

// @ts-expect-error Adapter options must remain typed.
resend({ apiKey: 123 });
// @ts-expect-error Client options must remain typed.
sdk.createEmailClient({ adapters: "invalid" });
`;
}

function metadataRegisterTypeProgram(): string {
  return String.raw`
import { createEmailClient, type EmailSendMetadata } from "@opencoredev/email-sdk";
import { resend } from "@opencoredev/email-sdk/resend";

declare module "@opencoredev/email-sdk" {
  interface EmailMetadataRegister {
    metadata: { tenantId: string };
  }
}

const email = createEmailClient({
  adapters: [resend({ apiKey: "compile-only" })],
  telemetry: false,
  hooks: {
    beforeSend(event) {
      const tenantId: string | undefined = event.metadata?.tenantId;
      void tenantId;
    },
  },
});

const message = {
  from: "sender@example.com",
  to: "recipient@example.com",
  subject: "Compile only",
  text: "This fixture is never executed.",
};

void email.send(message, { metadata: { tenantId: "t_1" } });
// @ts-expect-error Registered metadata must keep its declared shape.
void email.send(message, { metadata: { tenantId: 1 } });

const registered: EmailSendMetadata = { tenantId: "t_2" };
void registered;
`;
}

function commonJsRenderSmokeProgram(): string {
  return String.raw`
const { createElement } = require("react");
const { renderEmail, ShadcnEmail, EmailButton } = require("@opencoredev/email-sdk/react");

(async () => {
  if (process.env.NODE_ENV !== "production") throw new Error("CommonJS render smoke must run with NODE_ENV=production.");

  const { html, text } = await renderEmail(
    createElement(
      ShadcnEmail,
      { preview: "Smoke preview" },
      createElement(EmailButton, { href: "https://example.com/confirm" }, "Confirm email"),
    ),
  );

  if (
    !html.includes('lang="en"') ||
    !html.includes('href="https://example.com/confirm"') ||
    !html.includes("Confirm email") ||
    !html.includes("Smoke preview") ||
    !text.includes("Confirm email")
  ) {
    throw new Error("CommonJS renderEmail(ShadcnEmail) did not render the expected HTML and text.");
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
`;
}

function commonJsSmokeProgram(): string {
  return String.raw`
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const coreDir = join(__dirname, "node_modules/@opencoredev/email-sdk");
const manifest = JSON.parse(readFileSync(join(coreDir, "package.json"), "utf8"));

for (const subpath of Object.keys(manifest.exports ?? {})) {
  require(subpath === "." ? manifest.name : manifest.name + subpath.slice(1));
}

// Each CommonJS entry point is required on its own. Telemetry tells built-in
// adapters from caller adapters by a registered symbol on their capabilities,
// so adapters required from a subpath must carry it too.
const builtInMark = Symbol.for("@opencoredev/email-sdk/built-in-adapter");
const adapters = [
  require(manifest.name + "/resend").resend({ apiKey: "re_test" }),
  require(manifest.name + "/smtp").smtp({ host: "localhost", port: 25, name: "relay" }),
];

for (const adapter of adapters) {
  if (!Object.hasOwn(adapter.capabilities, builtInMark)) {
    throw new Error("CommonJS adapter " + adapter.name + " is missing the built-in mark.");
  }
}

// Core reads an adapter's delivery classification through instanceof, so an
// error thrown by a subpath adapter must be the root package's error class.
// A definite 401 from Resend then falls back to the next adapter.
const assert = require("node:assert/strict");
const { memoryAdapter } = require(manifest.name + "/testing");
const rejecting = async () =>
  new Response(JSON.stringify({ message: "invalid key" }), {
    status: 401,
    headers: { "content-type": "application/json" },
  });

async function checkFallback(sdk, resend) {
  const message = { from: "a@example.com", to: "b@example.com", subject: "s", text: "t" };
  const resendAdapter = resend({ apiKey: "re_test", fetch: rejecting });
  await assert.rejects(
    resendAdapter.send(message, { adapter: "resend", operation: "send", attempt: 1 }),
    (error) => error instanceof sdk.EmailAdapterError && error.delivery === "not_sent" && error.status === 401,
  );

  const backup = memoryAdapter("backup");
  const client = sdk.createEmailClient({
    adapters: [resendAdapter, backup],
    fallback: { adapters: ["backup"] },
    telemetry: false,
  });
  const result = await client.send(message);

  assert.equal(result.adapter, "backup");
  assert.equal(backup.raw.sent.length, 1);

  // A third-party error copying SDK fields does not establish delivery.
  const lookalike = Object.assign(new Error("external"), {
    name: "EmailAdapterError", code: "adapter_error", status: 401, delivery: "not_sent",
  });
  resendAdapter.send = async () => { throw lookalike; };
  await assert.rejects(client.send(message), (error) =>
    error instanceof sdk.EmailRouteError && error.failures[0].delivery === "unknown",
  );
  assert.equal(backup.raw.sent.length, 1);
}

(async () => {
  const cjs = require(manifest.name);
  const esm = await import(manifest.name);
  const cjsResend = require(manifest.name + "/resend").resend;
  const esmResend = (await import(manifest.name + "/resend")).resend;

  for (const sdk of [cjs, esm]) {
    for (const resend of [cjsResend, esmResend]) await checkFallback(sdk, resend);
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
`;
}
