import { describe, expect, test } from "bun:test";
import net from "node:net";
import fc from "fast-check";

type TlsSetting = "secure" | "require-tls" | "allow-insecure-auth";

type FlagForm =
  | { kind: "absent" }
  | { kind: "bare" }
  | { kind: "inline"; value: string }
  | { kind: "separate"; value: string };

type SettingInput = { flag: FlagForm; env: string | undefined };

type TlsInputs = Record<TlsSetting, SettingInput>;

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

function flagArgs(setting: TlsSetting, flag: FlagForm) {
  if (flag.kind === "absent") return [];

  if (flag.kind === "bare") return [`--${setting}`];

  if (flag.kind === "inline") return [`--${setting}=${flag.value}`];

  return [`--${setting}`, flag.value];
}

/** The documented precedence: a flag wins and must be true/1 or false/0; otherwise only the env value "true" enables. */
function resolveSetting(input: SettingInput): boolean | undefined | "invalid" {
  const { flag, env } = input;

  if (flag.kind === "absent") return env === undefined ? undefined : env === "true";

  if (flag.kind === "bare") return true;

  if (flag.value === "true" || flag.value === "1") return true;

  if (flag.value === "false" || flag.value === "0") return false;

  return "invalid";
}

/** A plaintext SMTP server that offers AUTH, refuses STARTTLS, and records every command verb. */
async function plaintextAuthServer() {
  const commands: string[] = [];
  const sockets = new Set<net.Socket>();
  const closed: Promise<void>[] = [];

  const server = net.createServer((socket) => {
    sockets.add(socket);
    closed.push(new Promise((resolve) => socket.once("close", () => resolve())));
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

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  // SAFETY: a server listening on a TCP host and port reports an AddressInfo, never a pipe path.
  const { port } = server.address() as net.AddressInfo;

  return {
    commands,
    port: String(port),
    drain: () => Promise.all(closed),
    stop: async () => {
      for (const socket of sockets) socket.destroy();

      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

async function sendThroughCli(inputs: TlsInputs) {
  const server = await plaintextAuthServer();
  const settings: TlsSetting[] = ["secure", "require-tls", "allow-insecure-auth"];

  try {
    const proc = Bun.spawn({
      cmd: [
        "bun",
        "--no-env-file",
        "src/cli.ts",
        ...baseArgs,
        "--port",
        server.port,
        ...settings.flatMap((setting) => flagArgs(setting, inputs[setting].flag)),
      ],
      cwd: new URL("..", import.meta.url).pathname,
      env: {
        ...process.env,
        SMTP_HOST: undefined,
        SMTP_PORT: undefined,
        SMTP_USER: undefined,
        SMTP_PASS: undefined,
        SMTP_SECURE: inputs.secure.env,
        SMTP_REQUIRE_TLS: inputs["require-tls"].env,
        SMTP_ALLOW_INSECURE_AUTH: inputs["allow-insecure-auth"].env,
        EMAIL_SDK_TELEMETRY: "0",
      },
      timeout: 15_000,
      stdout: "pipe",
      stderr: "pipe",
    });

    const [stderr, exitCode] = await Promise.all([new Response(proc.stderr).text(), proc.exited]);
    await server.drain();

    return { stderr, exitCode, commands: [...server.commands] };
  } finally {
    await server.stop();
  }
}

const flagForms = fc.oneof(
  { withCrossShrink: true },
  fc.constant<FlagForm>({ kind: "absent" }),
  fc.constant<FlagForm>({ kind: "bare" }),
  fc
    .constantFrom("true", "false", "1", "0", "", "yes", "TRUE")
    .chain((value) =>
      fc.constantFrom<FlagForm>({ kind: "inline", value }, { kind: "separate", value }),
    ),
);

const settingInputs = fc.record({
  flag: flagForms,
  env: fc.constantFrom(undefined, "true", "false", "1", "0", "yes"),
});

const tlsInputs = fc.record({
  secure: settingInputs,
  "require-tls": settingInputs,
  "allow-insecure-auth": settingInputs,
});

describe("fix c77fd08 (#364): CLI requires TLS for SMTP auth unless explicitly allowed", () => {
  test("AUTH goes over plaintext only when insecure auth is explicitly allowed and TLS is not demanded", async () => {
    await fc.assert(
      fc.asyncProperty(tlsInputs, async (inputs) => {
        const secure = resolveSetting(inputs.secure);
        const requireTls = resolveSetting(inputs["require-tls"]);
        const allowInsecureAuth = resolveSetting(inputs["allow-insecure-auth"]);
        const { stderr, exitCode, commands } = await sendThroughCli(inputs);

        if (secure === "invalid" || requireTls === "invalid" || allowInsecureAuth === "invalid") {
          expect({ exitCode, commands, rejected: stderr.includes("must be true or false") }).toEqual({
            exitCode: 1,
            commands: [],
            rejected: true,
          });

          return;
        }

        const plaintextAuthAllowed = secure !== true && requireTls !== true && allowInsecureAuth === true;

        expect({ authenticated: commands.includes("AUTH"), exitCode }).toEqual({
          authenticated: plaintextAuthAllowed,
          exitCode: plaintextAuthAllowed ? 0 : 1,
        });
        expect(stderr).not.toContain("smtp-secret");
      }),
      { numRuns: 20 },
    );
  }, 30_000);
});
