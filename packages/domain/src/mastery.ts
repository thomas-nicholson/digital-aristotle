import type { AttemptInput, MasteryState } from "./types.js";

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export const masteryThreshold = 0.8;

export const createDefaultMastery = (skillId: string, now = new Date()): MasteryState => ({
  skillId,
  score: 0.25,
  attempts: 0,
  streak: 0,
  updatedAt: now.toISOString()
});

export const applyMasteryDecay = (
  state: MasteryState,
  now = new Date(),
  decayPerDay = 0.005
): MasteryState => {
  const last = new Date(state.updatedAt).getTime();
  const deltaMs = Math.max(0, now.getTime() - last);
  const days = deltaMs / (1000 * 60 * 60 * 24);
  const decayed = clamp(state.score - days * decayPerDay, 0, 1);

  return {
    ...state,
    score: decayed,
    updatedAt: now.toISOString()
  };
};

export const updateMasteryState = (
  state: MasteryState,
  attempt: AttemptInput,
  now = new Date()
): MasteryState => {
  const baseDelta = attempt.correct ? 0.08 : -0.1;
  const difficultyWeight = 1 + (attempt.difficulty - 3) * 0.08;
  const confidenceWeight = 1 + (attempt.confidence - 3) * 0.05;
  const speedWeight = attempt.responseTimeMs < 45000 ? 1.05 : 0.95;
  const delta = baseDelta * difficultyWeight * confidenceWeight * speedWeight;

  const nextScore = clamp(state.score + delta, 0, 1);
  const nextStreak = attempt.correct ? state.streak + 1 : 0;

  return {
    ...state,
    score: nextScore,
    attempts: state.attempts + 1,
    streak: nextStreak,
    updatedAt: now.toISOString()
  };
};
