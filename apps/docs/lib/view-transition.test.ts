import { expect, test } from "bun:test";

import { handleTransitionReady } from "./view-transition";

const hidden = "Transition was aborted because of invalid state. Document hidden";

function swap(error: Error, signal = new AbortController().signal) {
  return handleTransitionReady({
    signal,
    viewTransition: { ready: Promise.reject(error), updateCallbackDone: Promise.resolve() },
  });
}

test("a hidden document can skip the animation without failing navigation", async () => {
  await expect(swap(new DOMException(hidden, "InvalidStateError"))).resolves.toBeUndefined();
});

test("a superseded navigation keeps Astro's handled skip", async () => {
  await expect(swap(new DOMException("Skipped", "AbortError"), AbortSignal.abort())).resolves.toBeUndefined();
});

test("other animation failures still surface", async () => {
  for (const error of [
    new DOMException("Duplicate view transition name", "InvalidStateError"),
    new DOMException("Unexpected abort", "AbortError"),
    new Error(hidden),
  ]) {
    await expect(swap(error)).rejects.toBe(error);
  }
});
