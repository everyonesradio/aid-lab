import { describe, expect, it } from "vitest";

import { drawNetwork } from "./ascii";

describe("drawNetwork", () => {
  it("draws the core alone when there is nothing yet", () => {
    const out = drawNetwork([], []);
    expect(out).toContain("[ AID ]");
    expect(out).not.toContain("●");
  });

  it("places every node and draws relations", () => {
    const nodes = ["C-001", "C-002", "C-003"].map((ref, i) => ({ ref, weight: 3 - i }));
    const out = drawNetwork(nodes, [{ source: "C-001", target: "C-002" }]);
    for (const n of nodes) expect(out).toContain(n.ref);
    expect(out).toMatch(/[─│╱╲]/);
    expect(out.split("\n").length).toBeLessThanOrEqual(21);
  });
});
