import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("API MVP flow", () => {
  it("supports signup, skills, session start, attempts, billing, and leaderboard", async () => {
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

    const session = await app.inject({
      method: "POST",
      url: "/session/start",
      payload: {
        userId,
        targetSkillId: "hs-alg-2",
        totalItems: 10
      }
    });

    expect(session.statusCode).toBe(200);
    const firstQuestionId = session.json().questions[0].id as string;

    const attempt = await app.inject({
      method: "POST",
      url: "/attempts",
      payload: {
        userId,
        questionId: firstQuestionId,
        answer: "x = 8",
        confidence: 4,
        responseTimeMs: 15000
      }
    });

    expect(attempt.statusCode).toBe(200);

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
