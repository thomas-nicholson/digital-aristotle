import { z } from "zod";
import type { AIProvider, GeneratePracticeInput, GradingInput, TutorContext } from "./types.js";

const chatResponseSchema = z.object({
  choices: z.array(
    z.object({
      message: z.object({
        content: z.string().nullable()
      })
    })
  )
});

export interface OpenAIProviderOptions {
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export class OpenAIProvider implements AIProvider {
  public readonly name = "openai";
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;

  constructor(options: OpenAIProviderOptions) {
    this.apiKey = options.apiKey;
    this.model = options.model;
    this.baseUrl = options.baseUrl ?? "https://api.openai.com/v1";
  }

  async generateHint(context: TutorContext): Promise<string> {
    return this.complete(
      "You are a concise math tutor. Give one hint only.",
      `Skill: ${context.skillId}\nLevel: ${context.learnerLevel}\nQuestion: ${context.prompt}\nMistakes: ${context.recentMistakes.join(", ")}`
    );
  }

  async generateStepByStepExplanation(context: TutorContext): Promise<string> {
    return this.complete(
      "You are a careful math tutor. Give short, numbered steps and include one check-for-understanding question.",
      `Skill: ${context.skillId}\nLevel: ${context.learnerLevel}\nQuestion: ${context.prompt}`
    );
  }

  async gradeShortResponse(input: GradingInput): Promise<{ score: number; feedback: string }> {
    const response = await this.complete(
      "Grade this response against the rubric. Return JSON {\"score\":number,\"feedback\":string} with score from 0 to 1.",
      `Rubric: ${input.rubric}\nAnswer: ${input.answer}`
    );

    try {
      const parsed = JSON.parse(response) as { score?: number; feedback?: string };
      return {
        score: Math.max(0, Math.min(1, parsed.score ?? 0)),
        feedback: parsed.feedback ?? "No feedback provided"
      };
    } catch {
      return {
        score: 0.5,
        feedback: response
      };
    }
  }

  async generatePracticeItems(input: GeneratePracticeInput): Promise<string[]> {
    const response = await this.complete(
      "Generate math practice prompts only. Return each item on a new line.",
      `Skill: ${input.skillId}\nDifficulty: ${input.difficulty}\nCount: ${input.count}`
    );

    return response
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, input.count);
  }

  async safetyClassify(text: string): Promise<{ safe: boolean; category?: string }> {
    const lower = text.toLowerCase();
    const flagged = ["self-harm", "kill", "suicide", "hate"];
    const hit = flagged.find((term) => lower.includes(term));
    if (hit) {
      return { safe: false, category: hit };
    }
    return { safe: true };
  }

  private async complete(system: string, prompt: string): Promise<string> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: prompt }
        ],
        temperature: 0.4
      })
    });

    if (!response.ok) {
      throw new Error(`OpenAI request failed with status ${response.status}`);
    }

    const payload = chatResponseSchema.parse(await response.json());
    return payload.choices[0]?.message.content?.trim() ?? "";
  }
}
