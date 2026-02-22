import { z } from "zod";
import type { QuestionItem, Skill } from "@da/domain";
import rawData from "./data/common-core-hs-math.json" with { type: "json" };

const skillSchema = z.object({
  id: z.string(),
  code: z.string(),
  title: z.string(),
  standard: z.string(),
  objective: z.string(),
  prerequisites: z.array(z.string())
});

const questionSchema = z.object({
  id: z.string(),
  skillId: z.string(),
  prompt: z.string(),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  answer: z.string()
});

const catalogSchema = z.object({
  skills: z.array(skillSchema),
  questions: z.array(questionSchema)
});

export interface ContentCatalog {
  skills: Skill[];
  questions: QuestionItem[];
}

const parsed = catalogSchema.parse(rawData);

export const getCatalog = (): ContentCatalog => ({
  skills: parsed.skills,
  questions: parsed.questions
});

export const getSkillById = (skillId: string): Skill | undefined =>
  parsed.skills.find((skill) => skill.id === skillId);

export const getQuestionsForSkill = (skillId: string): QuestionItem[] =>
  parsed.questions.filter((question) => question.skillId === skillId);
