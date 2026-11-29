import { describe, expect, test } from "bun:test";
import net from "node:net";
import fc from "fast-check";

type TlsSetting = "secure" | "require-tls" | "allow-insecure-auth";

type Intent = "default" | "on" | "off" | "malformed";

type Spelling = { intent: Intent; args: string[]; env: string | undefined };

type TlsSpellings = Record<TlsSetting, Spelling>;

const settings: TlsSetting[] = ["secure", "require-tls", "allow-insecure-auth"];

const baseArgs = [
  "send",
  "--adapter",
  "smtp",
  "--host",
  "127.0.0.1",
  "--user",
  "smtp-user",
  "--pass",
  "smtp-secret",
  "--from",
  "hello@example.com",
  "--to",
  "user@example.com",
  "--subject",
  "Hello",
  "--text",
  "It works",
];

const CASE_DEADLINE_MS = 8_000;

const anyEnv = fc.constantFrom(undefined, "true", "false", "1", "0", "yes", "");

/** A flag spelled inline (--name=value) or as a separate argument (--name value). */
function flagSpelling(setting: TlsSetting, values: string[]) {
  return fc
    .tuple(fc.constantFrom(...values), fc.boolean())
    .map(([value, inline]) => (inline ? [`--${setting}=${value}`] : [`--${setting}`, value]));
}

function spelled(intent: Intent, args: fc.Arbitrary<string[]>, env: fc.Arbitrary<string | undefined>) {
  return fc.tuple(args, env).map(([rendered, value]): Spelling => ({ intent, args: rendered, env: value }));
}

/**
 * Renders a valid CLI spelling for each intended setting, following the documented rules:
 * a flag wins over the env var and must be bare, true/1, or false/0; without a flag,
 * only the env value "true" turns the setting on.
 */
function validSpellings(setting: TlsSetting) {
  return fc.oneof(
    { withCrossShrink: true },
    { weight: 2, arbitrary: spelled("default", fc.constant([]), fc.constant(undefined)) },
    {
      weight: 3,
      arbitrary: fc.oneof(
        spelled("on", fc.constant([`--${setting}`]), anyEnv),
        spelled("on", flagSpelling(setting, ["true", "1"]), anyEnv),
        spelled("on", fc.constant([]), fc.constant("true")),
      ),
    },
    {
      weight: 2,
      arbitrary: fc.oneof(
        spelled("off", flagSpelling(setting, ["false", "0"]), anyEnv),
        spelled("off", fc.constant([]), fc.constantFrom("false", "0", "1", "yes", "", "TRUE")),
      ),
    },
  );
}

const validTlsSpellings = fc.record({
  secure: validSpellings("secure"),
  "require-tls": validSpellings("require-tls"),
  "allow-insecure-auth": validSpellings("allow-insecure-auth"),
});

/** Valid spellings for every setting, then one setting's flag replaced by a value that is not true/1/false/0. */
const malformedTlsSpellings = fc
  .tuple(
    validTlsSpellings,
    fc.constantFrom(...settings),
    fc.constantFrom("", "yes", "TRUE", "on"),
    fc.boolean(),
    anyEnv,
  )
  .map(([valid, setting, value, inline, env]): TlsSpellings => ({
    ...valid,
    [setting]: {
      intent: "malformed",
      args: inline ? [`--${setting}=${value}`] : [`--${setting}`, value],
      env,
    },
  }));

const allDefaults: TlsSpellings = {
  secure: { intent: "default", args: [], env: undefined },
  "require-tls": { intent: "default", args: [], env: undefined },
  "allow-insecure-auth": { intent: "default", args: [], env: undefined },
};

/**
 * A plaintext SMTP server that offers AUTH, refuses STARTTLS, and records every command verb.
 * A client hanging up mid-handshake (a TLS attempt) is part of the protocol, so socket errors only
 * close that socket; server-level errors are fixture failures and are reported separately.
 */
async function plaintextAuthServer() {
  const commands: string[] = [];
  const sockets = new Set<net.Socket>();
  const closed: Promise<void>[] = [];
  const failures: Error[] = [];

  const server = net.createServer((socket) => {
    sockets.add(socket);
    closed.push(new Promise((resolve) => socket.once("close", () => resolve())));
    socket.on("error", () => socket.destroy());
    socket.setEncoding("utf8");
    socket.write("220 test.local\r\n");
    let buffered = "";
    let inData = false;

    socket.on("data", (chunk: string) => {
      buffered += chunk;
      const lines = buffered.split("\r\n");
      buffered = lines.pop() ?? "";

      for (const line of lines) {
        if (inData) {
          if (line === ".") {
            inData = false;
            socket.write("250 queued as TEST1\r\n");
          }

          continue;
        }

        const command = line.toUpperCase();
        commands.push(command.split(" ")[0] ?? command);

        if (command.startsWith("EHLO")) socket.write("250-test.local\r\n250 AUTH PLAIN LOGIN\r\n");
        else if (command === "STARTTLS") socket.write("502 5.5.1 STARTTLS not supported\r\n");
        else if (command.startsWith("AUTH")) socket.write("235 authenticated\r\n");
        else if (command === "DATA") {
          inData = true;
          socket.write("354 go ahead\r\n");
        } else if (command === "QUIT") {
          socket.write("221 bye\r\n");
          socket.end();
        } else socket.write("250 ok\r\n");
      }
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  server.on("error", (error) => failures.push(error));
  // SAFETY: a server listening on a TCP host and port reports an AddressInfo, never a pipe path.
  const { port } = server.address() as net.AddressInfo;

  return {
    commands,
    failures,
    connections: () => sockets.size,
    port: String(port),
    /** Waits, at most until the deadline, for the CLI's connections to close so every command is recorded. */
    drain: async (deadlineMs: number) => {
      let timer: ReturnType<typeof setTimeout> | undefined;

      await Promise.race([
        Promise.all(closed),
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, deadlineMs);
        }),
      ]);
      clearTimeout(timer);
    },
    stop: async () => {
      for (const socket of sockets) socket.destroy();

      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

function spawnCli(spelled: TlsSpellings, port: string) {
  return Bun.spawn({
    cmd: [
      "bun",
      "--no-env-file",
      "src/cli.ts",
      ...baseArgs,
      "--port",
      port,
      ...settings.flatMap((setting) => spelled[setting].args),
    ],
    cwd: new URL("..", import.meta.url).pathname,
    env: {
      ...process.env,
      SMTP_HOST: undefined,
      SMTP_PORT: undefined,
      SMTP_USER: undefined,
      SMTP_PASS: undefined,
      SMTP_SECURE: spelled.secure.env,
      SMTP_REQUIRE_TLS: spelled["require-tls"].env,
      SMTP_ALLOW_INSECURE_AUTH: spelled["allow-insecure-auth"].env,
      EMAIL_SDK_TELEMETRY: "0",
    },
    timeout: CASE_DEADLINE_MS,
    killSignal: "SIGKILL",
    stdin: "ignore",
    stdout: "ignore",
    stderr: "pipe",
  });
}

/** Runs one CLI send against the fixture; infrastructure failures throw plain errors, never expect() failures. */
async function sendThroughCli(spelled: TlsSpellings) {
  const server = await plaintextAuthServer();
  let proc: ReturnType<typeof spawnCli> | undefined;

  try {
    proc = spawnCli(spelled, server.port);
    const [stderr, exitCode] = await Promise.all([new Response(proc.stderr).text(), proc.exited]);
    await server.drain(1_000);

    if (proc.signalCode !== null) {
      throw new Error(`CLI child was killed by ${proc.signalCode} before it finished.`);
    }

    const [failure] = server.failures;

    if (failure) throw new Error(`SMTP fixture failed: ${failure.message}`);

    return { stderr, exitCode, commands: [...server.commands], connections: server.connections() };
  } finally {
    proc?.kill("SIGKILL");
    await server.stop();
  }
}

describe("fix c77fd08 (#364): CLI requires TLS for SMTP auth unless explicitly allowed", () => {
  test(
    "AUTH goes over plaintext only when insecure auth is explicitly allowed and TLS is not demanded",
    async () => {
      await fc.assert(
        fc.asyncProperty(validTlsSpellings, async (spelled) => {
          const { stderr, exitCode, commands, connections } = await sendThroughCli(spelled);

          if (connections === 0) throw new Error(`CLI never reached the SMTP fixture: ${stderr}`);

          const plaintextAuthAllowed =
            spelled["allow-insecure-auth"].intent === "on" &&
            spelled.secure.intent !== "on" &&
            spelled["require-tls"].intent !== "on";

          expect({ authenticated: commands.includes("AUTH"), exitCode }).toEqual({
            authenticated: plaintextAuthAllowed,
            exitCode: plaintextAuthAllowed ? 0 : 1,
          });
          expect(stderr).not.toContain("smtp-secret");
        }),
        { numRuns: 8, examples: [[allDefaults]] },
      );
    },
    90_000,
  );

  test(
    "a malformed SMTP TLS flag value is rejected before the CLI connects",
    async () => {
      await fc.assert(
        fc.asyncProperty(malformedTlsSpellings, async (spelled) => {
          const { stderr, exitCode, connections } = await sendThroughCli(spelled);

          expect({ exitCode, connections, rejected: stderr.includes("must be true or false") }).toEqual({
            exitCode: 1,
            connections: 0,
            rejected: true,
          });
        }),
        { numRuns: 4 },
      );
    },
    90_000,
  );
});
