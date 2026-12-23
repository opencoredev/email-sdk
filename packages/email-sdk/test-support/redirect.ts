import { stubFetch } from "./fetch.js";

/**
 * A `fetch` that reaches a loopback origin answering every request with a redirect to a second
 * origin. `received` lists the requests that second origin got; it answers them all with a 200.
 */
export function redirectingFetch(status: number) {
  const received: string[] = [];

  const destination = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      received.push(request.method);

      return Response.json({ id: "redirected" });
    },
  });

  const origin = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: () => new Response(null, { status, headers: { location: destination.url.href } }),
  });

  return {
    received,
    fetch: stubFetch((_input, init) => fetch(origin.url, init)),
    stop() {
      origin.stop(true);
      destination.stop(true);
    },
  };
}
