import { describe, expect, it } from "vitest";
import { buildInterleavedSessionPlan } from "../src/interleaving.js";

describe("interleaving", () => {
  it("builds a mixed session plan", () => {
    const plan = buildInterleavedSessionPlan({
      targetSkillId: "hs-alg-1",
      adjacentSkillIds: ["hs-alg-2", "hs-alg-3"],
      mixedSkillIds: ["hs-geo-1"],
      totalItems: 10
    });

    expect(plan).toHaveLength(10);
    expect(plan.some((item) => item.source === "target")).toBe(true);
    expect(plan.some((item) => item.source === "adjacent")).toBe(true);
  });
});
