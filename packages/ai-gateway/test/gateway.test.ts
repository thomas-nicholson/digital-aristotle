import { describe, expect, it } from "vitest";
import { AIGateway } from "../src/gateway.js";
import type { AIProvider } from "../src/types.js";

class BrokenProvider implements AIProvider {
  public readonly name = "broken";
  async generateHint(): Promise<string> {
    throw new Error("fail");
  }
  async generateStepByStepExplanation(): Promise<string> {
    throw new Error("fail");
  }
  async gradeShortResponse(): Promise<{ score: number; feedback: string }> {
    throw new Error("fail");
  }
  async generatePracticeItems(): Promise<string[]> {
    throw new Error("fail");
  }
  async safetyClassify(): Promise<{ safe: boolean; category?: string }> {
    throw new Error("fail");
  }
}

describe("AIGateway", () => {
  it("falls back when provider errors", async () => {
    const gateway = new AIGateway(new BrokenProvider());
    const response = await gateway.tutorHint({
      learnerLevel: "beginner",
      prompt: "x + 4 = 10",
      skillId: "hs-alg-1",
      recentMistakes: []
    });

    expect(response.provider).toBe("deterministic-fallback");
    expect(response.hint.length).toBeGreaterThan(0);
  });
});
