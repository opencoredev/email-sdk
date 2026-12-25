import { describe, expect, test } from "bun:test";

import { listedProviders, providers } from "./providers";

const listedKeys = (release: string) => listedProviders(release).map((provider) => provider.key);

describe("listedProviders", () => {
  test("lists every provider on current docs", () => {
    expect(listedProviders()).toEqual(providers);
  });

  test("lists what each archived release shipped", () => {
    expect(listedKeys("v0.3.0")).toContain("resend");
    expect(listedKeys("v0.3.0")).not.toContain("unosend");
    expect(listedKeys("v1.1.0")).not.toContain("lettr");
    expect(listedKeys("v1.2.0")).toContain("lettr");
    expect(listedKeys("v3.1.0")).toContain("helo");
    expect(listedKeys("v3.1.0")).toHaveLength(27);
    expect(listedKeys("v3.1.0")).not.toContain("nightmail");
  });
});
