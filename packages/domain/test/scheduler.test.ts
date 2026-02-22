import { describe, expect, it } from "vitest";
import { defaultReviewSchedule, qualityFromAttempt, updateReviewSchedule, isDue } from "../src/scheduler.js";

describe("scheduler", () => {
  it("promotes interval after high-quality answer", () => {
    const now = new Date("2026-02-22T00:00:00.000Z");
    const schedule = defaultReviewSchedule("hs-alg-1", now);

    const next = updateReviewSchedule(schedule, 5, now);

    expect(next.intervalDays).toBeGreaterThanOrEqual(1);
    expect(next.easeFactor).toBeGreaterThanOrEqual(1.3);
  });

  it("resets repetitions on low quality", () => {
    const now = new Date("2026-02-22T00:00:00.000Z");
    const schedule = { ...defaultReviewSchedule("hs-alg-1", now), repetitions: 3, intervalDays: 12 };

    const next = updateReviewSchedule(schedule, 1, now);

    expect(next.repetitions).toBe(0);
    expect(next.intervalDays).toBe(1);
  });

  it("marks due items correctly", () => {
    const due = { ...defaultReviewSchedule("hs-alg-1", new Date("2026-02-01T00:00:00.000Z")) };
    expect(isDue(due, new Date("2026-02-22T00:00:00.000Z"))).toBe(true);
    expect(qualityFromAttempt(true, 4)).toBe(5);
  });
});
