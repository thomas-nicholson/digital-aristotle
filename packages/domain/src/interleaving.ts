import type { SessionPlan } from "./types.js";

export interface InterleavingInput {
  targetSkillId: string;
  adjacentSkillIds: string[];
  mixedSkillIds: string[];
  totalItems: number;
  ratios?: {
    target: number;
    adjacent: number;
    mixed: number;
  };
}

const sampleRoundRobin = (items: string[], count: number): string[] => {
  if (items.length === 0 || count <= 0) {
    return [];
  }

  const result: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const next = items[i % items.length];
    if (next) {
      result.push(next);
    }
  }
  return result;
};

export const buildInterleavedSessionPlan = (input: InterleavingInput): SessionPlan[] => {
  const total = Math.max(1, input.totalItems);
  const ratios = input.ratios ?? { target: 0.6, adjacent: 0.3, mixed: 0.1 };

  const targetCount = Math.max(1, Math.round(total * ratios.target));
  const adjacentCount = Math.max(0, Math.round(total * ratios.adjacent));
  const mixedCount = Math.max(0, total - targetCount - adjacentCount);

  const bucket: SessionPlan[] = [];

  for (const skillId of sampleRoundRobin([input.targetSkillId], targetCount)) {
    bucket.push({ skillId, source: "target" });
  }

  for (const skillId of sampleRoundRobin(input.adjacentSkillIds, adjacentCount)) {
    bucket.push({ skillId, source: "adjacent" });
  }

  for (const skillId of sampleRoundRobin(input.mixedSkillIds, mixedCount)) {
    bucket.push({ skillId, source: "mixed" });
  }

  return bucket.sort(() => Math.random() - 0.5);
};
