import { describe, expect, jest, test } from "bun:test";
import fc from "fast-check";

import {
  fetchAttachment,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENT_REDIRECTS,
  type AttachmentTransport,
  type HostResolver,
  type ResolvedAddress,
} from "./node/attachments.js";

const publicAddresses: readonly ResolvedAddress[] = [
  { address: "93.184.216.34", family: 4 },
  { address: "151.101.1.69", family: 4 },
  { address: "2606:4700:4700::1111", family: 6 },
  { address: "2a00:1450:4001:82a::200e", family: 6 },
];

const byte = fc.integer({ min: 0, max: 255 });

const hexWord = fc.integer({ min: 0, max: 0xffff }).map((value) => value.toString(16));

const ipv4 = (first: string, rest: fc.Arbitrary<number[]>) =>
  rest.map((parts) => [first, ...parts].join("."));

/** Addresses in ranges an attachment fetch must never connect to, in every spelling a resolver can return. */
const nonPublicAddress: fc.Arbitrary<ResolvedAddress> = fc.oneof(
  ipv4("10", fc.tuple(byte, byte, byte)).map((address) => ({ address, family: 4 as const })),
  ipv4("127", fc.tuple(byte, byte, byte)).map((address) => ({ address, family: 4 as const })),
  ipv4("169.254", fc.tuple(byte, byte)).map((address) => ({ address, family: 4 as const })),
  fc
    .tuple(fc.integer({ min: 16, max: 31 }), byte, byte)
    .map(([second, third, fourth]) => ({ address: `172.${second}.${third}.${fourth}`, family: 4 as const })),
  ipv4("192.168", fc.tuple(byte, byte)).map((address) => ({ address, family: 4 as const })),
  fc
    .tuple(fc.integer({ min: 64, max: 127 }), byte, byte)
    .map(([second, third, fourth]) => ({ address: `100.${second}.${third}.${fourth}`, family: 4 as const })),
  fc.constantFrom<ResolvedAddress>({ address: "::1", family: 6 }, { address: "::", family: 6 }),
  fc.tuple(hexWord, hexWord).map(([a, b]) => ({ address: `fd00:${a}::${b}`, family: 6 as const })),
  hexWord.map((word) => ({ address: `fe80::${word}`, family: 6 as const })),
  ipv4("10", fc.tuple(byte, byte, byte)).map((address) => ({ address: `::ffff:${address}`, family: 6 as const })),
  ipv4("127", fc.tuple(byte, byte, byte)).map((address) => ({ address: `64:ff9b::${address}`, family: 6 as const })),
);

const hostname = fc
  .domain()
  .filter((host) => !/(^|\.)(localhost|local|internal)$/.test(host) && !/^[\d.]+$/.test(host));

const okTransport: AttachmentTransport = async () => new Response("attachment-bytes", { status: 200 });

describe("fix 7c01879 (#239): attachment fetches only connect to public addresses", () => {
  test("a host that resolves to any non-public address is refused before the transport runs", async () => {
    await fc.assert(
      fc.asyncProperty(
        hostname,
        fc.subarray([...publicAddresses]),
        fc.array(nonPublicAddress, { maxLength: 3 }),
        fc.nat(),
        async (host, safe, unsafe, insertAt) => {
          const answer = [...safe];

          for (const entry of unsafe) answer.splice(insertAt % (answer.length + 1), 0, entry);

          if (answer.length === 0) answer.push(...publicAddresses);

          const dialed: (readonly ResolvedAddress[])[] = [];
          const resolveHost: HostResolver = async () => answer;

          const transport: AttachmentTransport = async (request) => {
            dialed.push(request.addresses);

            return await okTransport(request);
          };

          const outcome = await fetchAttachment(`https://${host}/report.pdf`, "report.pdf", { resolveHost, transport }).then(
            () => "fetched",
            (error: Error) => error.message,
          );

          if (unsafe.length > 0) {
            expect(outcome).toContain("non-public address");
            expect(dialed).toEqual([]);
          } else {
            expect(outcome).toBe("fetched");
            expect(dialed).toEqual([answer]);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

/** Redirect targets that `safeAttachmentUrl` must refuse, each with the reason it is unsafe. */
const unsafeRedirectTarget = fc.oneof(
  hostname.map((host) => `http://${host}/file`),
  fc.tuple(fc.stringMatching(/^[a-z]{1,8}$/), hostname).map(([user, host]) => `https://${user}:pw@${host}/file`),
  fc.constantFrom("localhost", "metadata.google.internal", "printer.local", "api.localhost").map((host) => `https://${host}/file`),
  fc.tuple(byte, byte, byte, byte).map((parts) => `https://${parts.join(".")}/file`),
  fc.tuple(hexWord, hexWord).map(([a, b]) => `https://[${a}::${b}]/file`),
);

const resolveAllPublic: HostResolver = async () => publicAddresses;

function streamOf(chunk: Uint8Array, count: number) {
  let sent = 0;

  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent === count) {
        controller.close();

        return;
      }

      sent += 1;
      controller.enqueue(chunk);
    },
  });
}

const mebibyte = new Uint8Array(1024 * 1024);

/** Lets every already-queued promise continuation run, without waiting on any timer. */
async function settleMicrotasks() {
  for (let turn = 0; turn < 50; turn += 1) await Promise.resolve();
}

describe("fix bcf0306 (#191): remote attachment fetches are hardened", () => {
  test("every redirect hop is revalidated, so a redirect cannot reach an unsafe URL", async () => {
    await fc.assert(
      fc.asyncProperty(
        hostname,
        fc.array(hostname, { maxLength: MAX_ATTACHMENT_REDIRECTS - 1 }),
        unsafeRedirectTarget,
        fc.constantFrom(301, 302, 303, 307, 308),
        async (start, safeHops, unsafe, status) => {
          const chain = [...safeHops.map((host) => `https://${host}/hop`), unsafe];
          const requested: string[] = [];

          const transport: AttachmentTransport = async ({ url }) => {
            requested.push(url.toString());
            const location = chain[requested.length - 1];

            return location === undefined
              ? new Response("attachment-bytes", { status: 200 })
              : new Response(null, { status, headers: { location } });
          };

          const outcome = await fetchAttachment(`https://${start}/file`, "file.bin", {
            resolveHost: resolveAllPublic,
            transport,
          }).then(
            () => "fetched",
            (error: Error) => error.message,
          );

          expect(outcome).not.toBe("fetched");
          expect(requested).toHaveLength(chain.length);
        },
      ),
      { numRuns: 100 },
    );
  });

  test("a body over the size limit is refused, with or without a content-length header", async () => {
    const limitMiB = MAX_ATTACHMENT_BYTES / mebibyte.byteLength;

    await fc.assert(
      fc.asyncProperty(fc.integer({ min: limitMiB + 1, max: limitMiB + 3 }), fc.boolean(), async (chunks, declareLength) => {
        const headers = declareLength ? { "content-length": String(chunks * mebibyte.byteLength) } : undefined;
        const transport: AttachmentTransport = async () => new Response(streamOf(mebibyte, chunks), { status: 200, headers });

        const outcome = await fetchAttachment("https://files.example.com/big.bin", "big.bin", {
          resolveHost: resolveAllPublic,
          transport,
        }).then(
          (content) => `fetched ${content.byteLength} bytes`,
          (error: Error) => error.message,
        );

        expect(outcome).toContain("size limit");
      }),
      { numRuns: 12 },
    );
  });

  test("a stalled resolver or server is aborted by the fetch timeout", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 30_000 }), fc.boolean(), async (timeoutMs, stallResolver) => {
        jest.useFakeTimers();

        try {
          const stalled = (signal: AbortSignal) =>
            new Promise<never>((_resolve, reject) => {
              signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
            });

          const resolveHost: HostResolver = stallResolver
            ? async () => await new Promise<never>(() => {})
            : resolveAllPublic;

          const transport: AttachmentTransport = async ({ signal }) => await stalled(signal);
          let outcome = "still pending";

          const settled = fetchAttachment("https://slow.example.com/file", "file.bin", {
            resolveHost,
            transport,
            timeoutMs,
          }).then(
            () => {
              outcome = "fetched";
            },
            (error: Error) => {
              outcome = error.message;
            },
          );

          await settleMicrotasks();
          jest.advanceTimersByTime(timeoutMs);
          await settleMicrotasks();

          expect(outcome).toContain("timed out");
          await settled;
        } finally {
          jest.useRealTimers();
        }
      }),
      { numRuns: 20 },
    );
  });
});
