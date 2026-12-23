import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const packageDir = resolve(fileURLToPath(new URL("..", import.meta.url)), "packages/email-sdk");

const sourceDir = resolve(packageDir, "src");

const distDir = resolve(packageDir, "dist");

const packageJson = JSON.parse(await readFile(resolve(packageDir, "package.json"), "utf8"));

const entrypoints = Object.values(packageJson.exports)
  .map((entry) => entry.import)
  .filter(Boolean)
  .map((target) => target.replace(/^\.\/dist\//, "").replace(/\.js$/, ""));

// Every source module becomes its own dist/<path>.cjs, the same layout tsc gives the ESM build, and
// keeps its relative imports as require() calls of the sibling .cjs files. CommonJS entrypoints then
// share one copy of each module, like the ESM build: an error class has one identity across
// entrypoints (core's `instanceof EmailAdapterError` holds for an error a separately required adapter
// throws), and no entrypoint inlines its own copy of core or of the package's dependencies.
//
// transpileModule has no package.json to read, so NodeNext emits CommonJS for every file and keeps
// dynamic import() as a real import, which an ESM-only optional peer like @react-email/render needs.
const compilerOptions = {
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  target: ts.ScriptTarget.ESNext,
  jsx: ts.JsxEmit.ReactJSX,
  esModuleInterop: true,
  removeComments: true,
};

const localRequire = /\brequire\("(\.\.?\/[^"]+)\.js"\)/g;

const pending = [];

const built = new Set();

for (const entrypoint of new Set(["errors", ...entrypoints])) {
  pending.push(await sourceFile(resolve(sourceDir, entrypoint)));
}

while (pending.length > 0) {
  const source = pending.pop();

  if (built.has(source)) continue;

  built.add(source);
  await buildModule(source);
}

// Both loaders must see the same error constructors and validator identities.
// Node 20 can import CommonJS from ESM even on versions that cannot require ESM.
// Name the exports explicitly so browser bundlers can resolve them statically.
const load = createRequire(import.meta.url);

for (const entry of ["errors", "internal/validators"]) {
  const names = Object.keys(load(resolve(distDir, `${entry}.cjs`)));

  await writeFile(
    resolve(distDir, `${entry}.js`),
    `export { ${names.join(", ")} } from "./${basename(entry)}.cjs";\n`,
  );
}

async function buildModule(source) {
  const { outputText } = ts.transpileModule(await readFile(source, "utf8"), {
    fileName: source,
    compilerOptions,
  });

  // A relative import() would load the ESM sibling from CommonJS and split module state, and the
  // graph walk only follows require(), so it fails the build instead.
  if (/\bimport\(\s*["'`]\.\.?\//.test(outputText)) {
    throw new Error(`${relative(packageDir, source)} has a relative dynamic import, which the CommonJS build cannot follow`);
  }

  for (const [, specifier] of outputText.matchAll(localRequire)) {
    pending.push(await sourceFile(resolve(dirname(source), specifier)));
  }

  const output = resolve(distDir, relative(sourceDir, source).replace(/\.tsx?$/, ".cjs"));

  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, outputText.replace(localRequire, 'require("$1.cjs")'));
}

async function sourceFile(pathWithoutExtension) {
  for (const extension of [".ts", ".tsx"]) {
    const candidate = `${pathWithoutExtension}${extension}`;

    if (await Bun.file(candidate).exists()) return candidate;
  }

  throw new Error(`Cannot find CommonJS module source for ${relative(packageDir, pathWithoutExtension)}`);
}
