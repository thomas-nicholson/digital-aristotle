import type { AIProvider, GeneratePracticeInput, GradingInput, TutorContext } from "./types.js";

export class DeterministicFallbackProvider implements AIProvider {
  public readonly name = "deterministic-fallback";

  async generateHint(context: TutorContext): Promise<string> {
    return `Break the problem into known and unknown values for ${context.skillId}, then solve one small step first.`;
  }

  async generateStepByStepExplanation(context: TutorContext): Promise<string> {
    return [
      `1. Restate the question in your own words for ${context.skillId}.`,
      "2. Identify the formula or rule that applies.",
      "3. Substitute values and simplify carefully.",
      "4. Check the result by plugging it back in.",
      "What step felt least clear?"
    ].join("\n");
  }

  async gradeShortResponse(input: GradingInput): Promise<{ score: number; feedback: string }> {
    const tokenCount = input.answer.trim().split(/\s+/).length;
    const score = Math.max(0.1, Math.min(0.9, tokenCount / 50));
    return {
      score,
      feedback: "Answer reviewed using fallback grader. Expand reasoning and show intermediate steps."
    };
  }

  async generatePracticeItems(input: GeneratePracticeInput): Promise<string[]> {
    return Array.from({ length: input.count }).map(
      (_, idx) => `${input.skillId} practice #${idx + 1} (difficulty ${input.difficulty})`
    );
  }

  async safetyClassify(text: string): Promise<{ safe: boolean; category?: string }> {
    const lowered = text.toLowerCase();
    if (lowered.includes("harm") || lowered.includes("suicide")) {
      return { safe: false, category: "self-harm" };
    }
    return { safe: true };
  }
}
