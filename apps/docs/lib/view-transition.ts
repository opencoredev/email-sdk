type Swap = {
  signal: AbortSignal;
  viewTransition: Pick<ViewTransition, "ready" | "updateCallbackDone">;
};

export async function handleTransitionReady({ signal, viewTransition }: Swap) {
  if (viewTransition.ready === viewTransition.updateCallbackDone) return;

  try {
    await viewTransition.ready;
  } catch (error) {
    if (error instanceof DOMException) {
      if (
        error.name === "InvalidStateError" &&
        error.message === "Transition was aborted because of invalid state. Document hidden"
      ) {
        return;
      }

      if (error.name === "AbortError" && signal.aborted) return;
    }

    throw error;
  }
}
