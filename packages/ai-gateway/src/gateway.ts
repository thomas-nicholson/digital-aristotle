import type { AIProvider } from "./types.js";
import { DeterministicFallbackProvider } from "./fallback-provider.js";

export class AIGateway {
  constructor(
    private readonly provider: AIProvider,
    private readonly fallback: AIProvider = new DeterministicFallbackProvider()
  ) {}

  async tutorHint(input: Parameters<AIProvider["generateHint"]>[0]): Promise<{ provider: string; hint: string }> {
    try {
      const hint = await this.provider.generateHint(input);
      return { provider: this.provider.name, hint };
    } catch {
      const hint = await this.fallback.generateHint(input);
      return { provider: this.fallback.name, hint };
    }
  }

  async tutorExplanation(
    input: Parameters<AIProvider["generateStepByStepExplanation"]>[0]
  ): Promise<{ provider: string; explanation: string }> {
    try {
      const explanation = await this.provider.generateStepByStepExplanation(input);
      return { provider: this.provider.name, explanation };
    } catch {
      const explanation = await this.fallback.generateStepByStepExplanation(input);
      return { provider: this.fallback.name, explanation };
    }
  }

  async grade(input: Parameters<AIProvider["gradeShortResponse"]>[0]): Promise<{ provider: string; score: number; feedback: string }> {
    try {
      const graded = await this.provider.gradeShortResponse(input);
      return { provider: this.provider.name, ...graded };
    } catch {
      const graded = await this.fallback.gradeShortResponse(input);
      return { provider: this.fallback.name, ...graded };
    }
  }

  async safety(text: string): Promise<{ provider: string; safe: boolean; category?: string }> {
    try {
      const classified = await this.provider.safetyClassify(text);
      return { provider: this.provider.name, ...classified };
    } catch {
      const classified = await this.fallback.safetyClassify(text);
      return { provider: this.fallback.name, ...classified };
    }
  }
}
