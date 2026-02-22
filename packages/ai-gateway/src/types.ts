export interface TutorContext {
  learnerLevel: "beginner" | "intermediate" | "advanced";
  skillId: string;
  prompt: string;
  recentMistakes: string[];
}

export interface GradingInput {
  rubric: string;
  answer: string;
}

export interface GeneratePracticeInput {
  skillId: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  count: number;
}

export interface AIProvider {
  name: string;
  generateHint(context: TutorContext): Promise<string>;
  generateStepByStepExplanation(context: TutorContext): Promise<string>;
  gradeShortResponse(input: GradingInput): Promise<{ score: number; feedback: string }>;
  generatePracticeItems(input: GeneratePracticeInput): Promise<string[]>;
  safetyClassify(text: string): Promise<{ safe: boolean; category?: string }>;
}
