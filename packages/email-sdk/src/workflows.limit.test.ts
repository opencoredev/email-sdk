import { expect, test } from "bun:test";

import { createManualClock, createMemoryWorkflowStore, createWorkflowEngine, defineWorkflow } from "./workflows.js";

test.each([1, 2])("resumeDue stays within a fractional limit with concurrency %i", async (concurrency) => {
  const clock = createManualClock();
  const workflow = defineWorkflow({ name: "delay", run: async (ctx) => await ctx.sleep("wait", "1d") });

  const engine = createWorkflowEngine({
    clock,
    store: createMemoryWorkflowStore(),
    workflows: [workflow],
    email: {
      async send(): Promise<never> {
        throw new Error("Unexpected email");
      },
    },
  });

  await engine.start(workflow, null, { id: "first" });
  await engine.start(workflow, null, { id: "second" });
  clock.advance("1d");

  expect(await engine.resumeDue({ limit: 1.5, concurrency })).toBe(1);
  expect((await engine.get("first"))?.status).toBe("completed");
  expect((await engine.get("second"))?.status).toBe("waiting");
});
