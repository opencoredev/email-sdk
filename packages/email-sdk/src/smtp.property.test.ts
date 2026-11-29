import { describe, expect, test } from "bun:test";
import net from "node:net";
import fc from "fast-check";

import { context, messageWithoutProviderSpecificFields } from "../test-support/adapter-fixtures.js";
import { EmailAdapterError } from "./errors.js";
import { smtp } from "./smtp.js";

type RejectStage = "MAIL" | "RCPT" | "DATA" | "END";

type Rejection = { stage: RejectStage; code: number; text: string };

/** A plaintext SMTP server that accepts every command until the planned stage, then replies with the planned code. */
async function rejectingServer(rejection: Rejection) {
  const sockets = new Set<net.Socket>();

  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => socket.destroy());
    socket.setEncoding("utf8");
    socket.write("220 test.local\r\n");
    let buffered = "";
    let inData = false;

    const reply = (stage: RejectStage, ok: string) =>
      socket.write(
        stage === rejection.stage ? `${rejection.code} ${rejection.text}\r\n` : `${ok}\r\n`,
      );

    socket.on("data", (chunk: string) => {
      buffered += chunk;
      const lines = buffered.split("\r\n");
      buffered = lines.pop() ?? "";

      for (const line of lines) {
        if (inData) {
          if (line === ".") {
            inData = false;
            reply("END", "250 queued as TEST1");
          }

          continue;
        }

        const command = line.toUpperCase();

        if (command.startsWith("EHLO") || command.startsWith("HELO")) socket.write("250 test.local\r\n");
        else if (command.startsWith("MAIL")) reply("MAIL", "250 ok");
        else if (command.startsWith("RCPT")) reply("RCPT", "250 ok");
        else if (command === "DATA") {
          inData = rejection.stage !== "DATA";
          reply("DATA", "354 go ahead");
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
    port,
    stop: async () => {
      for (const socket of sockets) socket.destroy();

      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

async function sendRejected(rejection: Rejection): Promise<EmailAdapterError> {
  const server = await rejectingServer(rejection);

  try {
    await smtp({ host: "127.0.0.1", port: server.port, timeoutMs: 2_000 }).send(
      messageWithoutProviderSpecificFields,
      context,
    );
  } catch (error) {
    if (error instanceof EmailAdapterError) return error;
    throw error;
  } finally {
    await server.stop();
  }

  throw new Error(`SMTP send succeeded despite a ${rejection.code} reply at ${rejection.stage}.`);
}

const replyTexts = fc.oneof(
  fc.stringMatching(/^[ -~]{0,40}$/),
  fc.constantFrom(
    "4.7.0 Try again later",
    "5.1.1 Mailbox does not exist",
    "Too many connections, slow down",
    "certificate has expired",
    "TLS handshake: self signed certificate",
  ),
);

const rejections = fc.record({
  stage: fc.constantFrom<RejectStage>("MAIL", "RCPT", "DATA", "END"),
  code: fc.integer({ min: 400, max: 599 }),
  text: replyTexts,
});

describe("fix 4381362 (#227): SMTP errors are classified as retryable or not", () => {
  test("a 4xx reply is retryable, a 5xx reply is permanent, and neither delivered the message", async () => {
    await fc.assert(
      fc.asyncProperty(rejections, async (rejection) => {
        const error = await sendRejected(rejection);

        expect({ retryable: error.retryable, delivery: error.delivery }).toEqual({
          retryable: rejection.code < 500,
          delivery: "not_sent",
        });
      }),
      { numRuns: 60 },
    );
  }, 30_000);
});
