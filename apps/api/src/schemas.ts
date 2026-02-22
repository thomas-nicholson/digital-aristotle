import { z } from "zod";

export const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  displayName: z.string().min(2),
  role: z.enum(["student", "guardian", "teacher", "admin"]).default("student"),
  ageBand: z.enum(["u13", "13-17", "18+"]).default("13-17"),
  guardianEmail: z.string().email().optional()
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8)
});

export const diagnosticStartSchema = z.object({
  userId: z.string(),
  skillIds: z.array(z.string()).optional()
});

export const placementStartSchema = z.object({
  userId: z.string(),
  questionCount: z.number().int().min(4).max(20).default(8)
});

export const diagnosticSubmitSchema = z.object({
  userId: z.string(),
  attempts: z.array(
    z.object({
      questionId: z.string(),
      answer: z.string(),
      confidence: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
      responseTimeMs: z.number().int().min(1)
    })
  )
});

export const sessionStartSchema = z.object({
  userId: z.string(),
  targetSkillId: z.string(),
  totalItems: z.number().int().min(5).max(30).default(10)
});

export const attemptSchema = z.object({
  userId: z.string(),
  questionId: z.string(),
  answer: z.string(),
  confidence: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  responseTimeMs: z.number().int().min(1)
});

export const tutorMessageSchema = z.object({
  userId: z.string(),
  skillId: z.string(),
  prompt: z.string().min(3),
  recentMistakes: z.array(z.string()).default([]),
  mode: z.enum(["hint", "explain"]).default("hint")
});

export const streakCheckinSchema = z.object({
  userId: z.string(),
  date: z.string().optional()
});

export const subscribeSchema = z.object({
  userId: z.string(),
  plan: z.enum(["free", "pro"])
});
