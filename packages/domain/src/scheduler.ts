import type { ReviewSchedule } from "./types.js";

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export const defaultReviewSchedule = (skillId: string, now = new Date()): ReviewSchedule => ({
  skillId,
  easeFactor: 2.5,
  intervalDays: 1,
  repetitions: 0,
  dueAt: now.toISOString(),
  updatedAt: now.toISOString()
});

export const qualityFromAttempt = (correct: boolean, confidence: 1 | 2 | 3 | 4 | 5): number => {
  if (!correct) {
    return Math.max(0, confidence - 2);
  }
  return Math.min(5, confidence + 1);
};

export const updateReviewSchedule = (
  schedule: ReviewSchedule,
  quality: number,
  now = new Date()
): ReviewSchedule => {
  const q = clamp(Math.round(quality), 0, 5);

  let repetitions = schedule.repetitions;
  let interval = schedule.intervalDays;
  let easeFactor = schedule.easeFactor;

  if (q < 3) {
    repetitions = 0;
    interval = 1;
  } else {
    repetitions += 1;
    if (repetitions === 1) {
      interval = 1;
    } else if (repetitions === 2) {
      interval = 6;
    } else {
      interval = Math.max(1, Math.round(interval * easeFactor));
    }
  }

  easeFactor += 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02);
  easeFactor = clamp(easeFactor, 1.3, 2.8);

  const dueAt = new Date(now.getTime() + interval * 24 * 60 * 60 * 1000);

  return {
    ...schedule,
    easeFactor,
    intervalDays: interval,
    repetitions,
    dueAt: dueAt.toISOString(),
    updatedAt: now.toISOString()
  };
};

export const isDue = (schedule: ReviewSchedule, now = new Date()): boolean =>
  new Date(schedule.dueAt).getTime() <= now.getTime();
