import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("API MVP flow", () => {
  it("supports placement, skill-tree progression, gated sessions, billing, and leaderboard", async () => {
    const { app } = createApp({
      config: {
        NODE_ENV: "test",
        PORT: 4000,
        WEB_URL: "http://localhost:3000",
        JWT_SECRET: "test-secret-value",
        OPENAI_MODEL: "gpt-4o-mini"
      }
    });

    const signup = await app.inject({
      method: "POST",
      url: "/auth/signup",
      payload: {
        email: "student@example.com",
        password: "password123",
        displayName: "Student One",
        role: "student",
        ageBand: "13-17"
      }
    });

    expect(signup.statusCode).toBe(200);
    const userId = signup.json().user.id as string;

    const skills = await app.inject({ method: "GET", url: "/skills" });
    expect(skills.statusCode).toBe(200);

    const lockedSession = await app.inject({
      method: "POST",
      url: "/session/start",
      payload: {
        userId,
        targetSkillId: "hs-alg-2",
        totalItems: 10
      }
    });
    expect(lockedSession.statusCode).toBe(403);

    const starterSession = await app.inject({
      method: "POST",
      url: "/session/start",
      payload: {
        userId,
        targetSkillId: "hs-alg-1",
        totalItems: 10
      }
    });
    expect(starterSession.statusCode).toBe(200);

    for (let i = 0; i < 6; i += 1) {
      const attempt = await app.inject({
        method: "POST",
        url: "/attempts",
        payload: {
          userId,
          questionId: "q-1",
          answer: "x + 3 = 11",
          confidence: 5,
          responseTimeMs: 12000
        }
      });

      expect(attempt.statusCode).toBe(200);
    }

    const unlockedSession = await app.inject({
      method: "POST",
      url: "/session/start",
      payload: {
        userId,
        targetSkillId: "hs-alg-2",
        totalItems: 10
      }
    });
    expect(unlockedSession.statusCode).toBe(200);

    const placementStart = await app.inject({
      method: "POST",
      url: "/placement/start",
      payload: { userId, questionCount: 6 }
    });
    expect(placementStart.statusCode).toBe(200);
    const placementId = placementStart.json().placementTestId as string;
    const placementQuestions = placementStart.json().questions as Array<{ id: string }>;

    const placementSubmit = await app.inject({
      method: "POST",
      url: `/placement/${placementId}/submit`,
      payload: {
        userId,
        attempts: placementQuestions.map((question) => ({
          questionId: question.id,
          answer: "",
          confidence: 3,
          responseTimeMs: 20000
        }))
      }
    });
    expect(placementSubmit.statusCode).toBe(200);
    expect(placementSubmit.json().progression.nodes.length).toBeGreaterThan(0);

    const progression = await app.inject({
      method: "GET",
      url: `/progression/tree?userId=${encodeURIComponent(userId)}`
    });
    expect(progression.statusCode).toBe(200);
    expect(progression.json().nodes.length).toBeGreaterThan(0);

    await app.inject({
      method: "POST",
      url: "/streak/checkin",
      payload: { userId }
    });

    const plans = await app.inject({ method: "GET", url: "/billing/plans" });
    expect(plans.statusCode).toBe(200);

    const subscribe = await app.inject({
      method: "POST",
      url: "/billing/subscribe",
      payload: { userId, plan: "pro" }
    });
    expect(subscribe.statusCode).toBe(200);

    const leaderboard = await app.inject({ method: "GET", url: "/leaderboard" });
    expect(leaderboard.statusCode).toBe(200);
    expect(leaderboard.json().entries.length).toBeGreaterThan(0);

    await app.close();
  });
});
