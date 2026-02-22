export type Role = "student" | "guardian" | "teacher" | "admin";

export interface User {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  createdAt: string;
}

export interface Skill {
  id: string;
  code: string;
  title: string;
  standard: string;
  objective: string;
  prerequisites: string[];
}

export interface QuestionItem {
  id: string;
  skillId: string;
  prompt: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  answer: string;
}

export interface AttemptInput {
  skillId: string;
  correct: boolean;
  responseTimeMs: number;
  confidence: 1 | 2 | 3 | 4 | 5;
  difficulty: 1 | 2 | 3 | 4 | 5;
}

export interface MasteryState {
  skillId: string;
  score: number;
  attempts: number;
  streak: number;
  updatedAt: string;
}

export interface ReviewSchedule {
  skillId: string;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  dueAt: string;
  updatedAt: string;
}

export interface SessionPlan {
  skillId: string;
  source: "target" | "adjacent" | "mixed";
}
