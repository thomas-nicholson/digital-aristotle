import { describe, expect, it } from "vitest";
import { createDefaultMastery, updateMasteryState, applyMasteryDecay } from "../src/mastery.js";

describe("mastery", () => {
  it("increases score on a strong correct attempt", () => {
    const now = new Date("2026-02-22T00:00:00.000Z");
    const state = createDefaultMastery("hs-alg-1", now);

    const next = updateMasteryState(
      state,
      {
        skillId: "hs-alg-1",
        correct: true,
        difficulty: 4,
        confidence: 4,
        responseTimeMs: 20000
      },
      new Date("2026-02-22T00:01:00.000Z")
    );

    expect(next.score).toBeGreaterThan(state.score);
    expect(next.streak).toBe(1);
  });

  it("applies decay across time", () => {
    const state = {
      skillId: "hs-alg-1",
      score: 0.9,
      attempts: 12,
      streak: 5,
      updatedAt: "2026-02-01T00:00:00.000Z"
    };

    const next = applyMasteryDecay(state, new Date("2026-02-22T00:00:00.000Z"), 0.01);
    expect(next.score).toBeLessThan(state.score);
  });
});
