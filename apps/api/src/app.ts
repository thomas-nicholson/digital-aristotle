import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import {
  buildInterleavedSessionPlan,
  createDefaultMastery,
  defaultReviewSchedule,
  masteryThreshold,
  qualityFromAttempt,
  updateMasteryState,
  updateReviewSchedule,
  isDue
} from "@da/domain";
import { AIGateway, DeterministicFallbackProvider, OpenAIProvider } from "@da/ai-gateway";
import { getCatalog, getQuestionsForSkill, getSkillById } from "@da/content-tools";
import { loadConfig, type AppConfig } from "./config.js";
import { InMemoryStore } from "./store.js";
import {
  attemptSchema,
  diagnosticStartSchema,
  diagnosticSubmitSchema,
  loginSchema,
  placementStartSchema,
  sessionStartSchema,
  signupSchema,
  streakCheckinSchema,
  subscribeSchema,
  tutorMessageSchema
} from "./schemas.js";

export interface CreateAppOptions {
  config?: AppConfig;
  store?: InMemoryStore;
}

const normalizeAnswer = (value: string): string => value.trim().toLowerCase().replace(/\s+/g, " ");

const validateUser = (store: InMemoryStore, userId: string): boolean => store.users.has(userId);

type SkillNodeStatus = "locked" | "available" | "in_progress" | "mastered";

interface SkillTreeNode {
  skillId: string;
  title: string;
  code: string;
  prerequisites: string[];
  masteryScore: number;
  status: SkillNodeStatus;
}

const inferLearnerBand = (masteryScores: number[]): "beginner" | "developing" | "proficient" | "advanced" => {
  if (masteryScores.length === 0) {
    return "beginner";
  }

  const average = masteryScores.reduce((sum, score) => sum + score, 0) / masteryScores.length;
  if (average >= 0.85) {
    return "advanced";
  }
  if (average >= 0.65) {
    return "proficient";
  }
  if (average >= 0.4) {
    return "developing";
  }
  return "beginner";
};

const prerequisiteUnlockThreshold = 0.6;

export const createApp = (options: CreateAppOptions = {}) => {
  const config = options.config ?? loadConfig();
  const store = options.store ?? new InMemoryStore();
  const catalog = getCatalog();

  store.seedSkills(catalog.skills);

  const aiGateway = config.OPENAI_API_KEY
    ? new AIGateway(new OpenAIProvider({ apiKey: config.OPENAI_API_KEY, model: config.OPENAI_MODEL }))
    : new AIGateway(new DeterministicFallbackProvider());

  const app = Fastify({ logger: true });

  app.register(cors, {
    origin: [config.WEB_URL],
    credentials: true
  });

  app.register(jwt, {
    secret: config.JWT_SECRET
  });

  const getMasteryScore = (userId: string, skillId: string): number =>
    store.getMastery(userId, skillId)?.score ?? 0;

  const isSkillMastered = (userId: string, skillId: string): boolean =>
    getMasteryScore(userId, skillId) >= masteryThreshold;

  const isSkillUnlocked = (userId: string, skillId: string): boolean => {
    const skill = getSkillById(skillId);
    if (!skill) {
      return false;
    }
    return skill.prerequisites.every((prereqId) => getMasteryScore(userId, prereqId) >= prerequisiteUnlockThreshold);
  };

  const buildProgressionTree = (userId: string): {
    recommendedSkillId?: string;
    learnerBand: "beginner" | "developing" | "proficient" | "advanced";
    nodes: SkillTreeNode[];
  } => {
    const nodes = catalog.skills
      .map((skill) => {
        const masteryScore = getMasteryScore(userId, skill.id);
        const mastered = masteryScore >= masteryThreshold;
        const unlocked = isSkillUnlocked(userId, skill.id);

        let status: SkillNodeStatus = "locked";
        if (mastered) {
          status = "mastered";
        } else if (unlocked && masteryScore > 0.25) {
          status = "in_progress";
        } else if (unlocked) {
          status = "available";
        }

        return {
          skillId: skill.id,
          title: skill.title,
          code: skill.code,
          prerequisites: skill.prerequisites,
          masteryScore,
          status
        };
      })
      .sort((a, b) => {
        if (a.prerequisites.length !== b.prerequisites.length) {
          return a.prerequisites.length - b.prerequisites.length;
        }
        return a.code.localeCompare(b.code);
      });

    const recommended =
      nodes.find((node) => node.status === "in_progress") ?? nodes.find((node) => node.status === "available");
    const masteryScores = nodes.filter((node) => node.masteryScore > 0).map((node) => node.masteryScore);

    return {
      ...(recommended ? { recommendedSkillId: recommended.skillId } : {}),
      learnerBand: inferLearnerBand(masteryScores),
      nodes
    };
  };

  const applyAttemptBatch = (
    userId: string,
    attempts: Array<{
      questionId: string;
      answer: string;
      confidence: 1 | 2 | 3 | 4 | 5;
      responseTimeMs: number;
    }>
  ): Array<{ skillId: string; score: number; mastered: boolean }> => {
    const updates: Array<{ skillId: string; score: number; mastered: boolean }> = [];

    for (const rawAttempt of attempts) {
      const question = catalog.questions.find((item) => item.id === rawAttempt.questionId);
      if (!question) {
        continue;
      }

      const correct = normalizeAnswer(rawAttempt.answer) === normalizeAnswer(question.answer);
      const attempt = store.recordAttempt({
        userId,
        question,
        submittedAnswer: rawAttempt.answer,
        confidence: rawAttempt.confidence,
        responseTimeMs: rawAttempt.responseTimeMs,
        correct
      });

      const currentMastery = store.getMastery(userId, question.skillId) ?? createDefaultMastery(question.skillId);
      const nextMastery = updateMasteryState(currentMastery, store.toAttemptInput(attempt, question.difficulty));
      store.setMastery(userId, nextMastery);

      const currentSchedule = store.getSchedule(userId, question.skillId) ?? defaultReviewSchedule(question.skillId);
      const quality = qualityFromAttempt(correct, rawAttempt.confidence);
      const nextSchedule = updateReviewSchedule(currentSchedule, quality);
      store.setSchedule(userId, nextSchedule);

      updates.push({
        skillId: question.skillId,
        score: nextMastery.score,
        mastered: nextMastery.score >= masteryThreshold
      });
    }

    return updates;
  };

  app.get("/health", async () => ({ status: "ok", timestamp: new Date().toISOString() }));

  app.get("/skills", async () => ({ skills: catalog.skills }));

  app.get<{ Params: { skillId: string } }>("/skills/:skillId", async (request, reply) => {
    const skill = getSkillById(request.params.skillId);
    if (!skill) {
      return reply.code(404).send({ error: "Skill not found" });
    }
    return { skill };
  });

  app.post("/auth/signup", async (request, reply) => {
    const parsed = signupSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const body = parsed.data;
    if (store.usersByEmail.has(body.email)) {
      return reply.code(409).send({ error: "Email already exists" });
    }

    const userId = uuidv4();
    const user = {
      id: userId,
      email: body.email,
      displayName: body.displayName,
      role: body.role,
      createdAt: new Date().toISOString()
    } as const;

    const passwordHash = await bcrypt.hash(body.password, 10);
    store.users.set(userId, user);
    store.usersByEmail.set(body.email, { userId, passwordHash });
    store.profiles.set(userId, {
      userId,
      ageBand: body.ageBand,
      ...(body.guardianEmail ? { guardianEmail: body.guardianEmail } : {}),
      consentVersion: "v1",
      consentGrantedAt: new Date().toISOString()
    });

    store.logAudit(userId, "auth.signup", { role: body.role });

    const token = app.jwt.sign({ sub: userId, role: body.role, email: body.email });
    return { user, token };
  });

  app.post("/auth/login", async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const body = parsed.data;
    const existing = store.usersByEmail.get(body.email);
    if (!existing) {
      return reply.code(401).send({ error: "Invalid credentials" });
    }

    const valid = await bcrypt.compare(body.password, existing.passwordHash);
    if (!valid) {
      return reply.code(401).send({ error: "Invalid credentials" });
    }

    const user = store.users.get(existing.userId);
    if (!user) {
      return reply.code(500).send({ error: "User record is missing" });
    }

    const token = app.jwt.sign({ sub: user.id, role: user.role, email: user.email });
    return { user, token };
  });

  app.post("/diagnostic/start", async (request, reply) => {
    const parsed = diagnosticStartSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const { userId, skillIds } = parsed.data;
    if (!validateUser(store, userId)) {
      return reply.code(404).send({ error: "User not found" });
    }

    const selectedSkillIds = skillIds?.length ? skillIds : catalog.skills.slice(0, 3).map((skill) => skill.id);
    const selectedQuestions = catalog.questions
      .filter((question) => selectedSkillIds.includes(question.skillId))
      .slice(0, 12);

    const diagnostic = store.createDiagnostic(
      userId,
      selectedQuestions.map((question) => question.id)
    );

    return { diagnosticId: diagnostic.id, questions: selectedQuestions };
  });

  app.post("/placement/start", async (request, reply) => {
    const parsed = placementStartSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const { userId, questionCount } = parsed.data;
    if (!validateUser(store, userId)) {
      return reply.code(404).send({ error: "User not found" });
    }

    const bySkill = catalog.skills.flatMap((skill) => {
      const questions = getQuestionsForSkill(skill.id);
      const first = questions.at(0);
      return first ? [first] : [];
    });

    const seen = new Set<string>();
    const selectedQuestions = [...bySkill, ...catalog.questions]
      .filter((question) => {
        if (seen.has(question.id)) {
          return false;
        }
        seen.add(question.id);
        return true;
      })
      .slice(0, questionCount);

    const diagnostic = store.createDiagnostic(
      userId,
      selectedQuestions.map((question) => question.id)
    );

    return { placementTestId: diagnostic.id, questions: selectedQuestions };
  });

  app.post<{ Params: { diagnosticId: string } }>("/diagnostic/:diagnosticId/submit", async (request, reply) => {
    const parsed = diagnosticSubmitSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const diagnostic = store.diagnostics.get(request.params.diagnosticId);
    if (!diagnostic) {
      return reply.code(404).send({ error: "Diagnostic not found" });
    }

    if (diagnostic.userId !== parsed.data.userId) {
      return reply.code(403).send({ error: "Diagnostic does not belong to this user" });
    }

    const updates = applyAttemptBatch(parsed.data.userId, parsed.data.attempts);
    const progression = buildProgressionTree(parsed.data.userId);

    return { updates, progression };
  });

  app.post<{ Params: { placementTestId: string } }>("/placement/:placementTestId/submit", async (request, reply) => {
    const parsed = diagnosticSubmitSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const diagnostic = store.diagnostics.get(request.params.placementTestId);
    if (!diagnostic) {
      return reply.code(404).send({ error: "Placement test not found" });
    }

    if (diagnostic.userId !== parsed.data.userId) {
      return reply.code(403).send({ error: "Placement test does not belong to this user" });
    }

    const updates = applyAttemptBatch(parsed.data.userId, parsed.data.attempts);
    const progression = buildProgressionTree(parsed.data.userId);

    return {
      updates,
      recommendedSkillId: progression.recommendedSkillId,
      learnerBand: progression.learnerBand,
      progression
    };
  });

  app.get<{ Querystring: { userId: string } }>("/progression/tree", async (request, reply) => {
    const userId = request.query.userId;
    if (!userId || !validateUser(store, userId)) {
      return reply.code(400).send({ error: "Valid userId query param required" });
    }

    return buildProgressionTree(userId);
  });

  app.post("/session/start", async (request, reply) => {
    const parsed = sessionStartSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const { userId, targetSkillId, totalItems } = parsed.data;
    if (!validateUser(store, userId)) {
      return reply.code(404).send({ error: "User not found" });
    }

    const targetSkill = getSkillById(targetSkillId);
    if (!targetSkill) {
      return reply.code(404).send({ error: "Target skill not found" });
    }

    const unlocked = isSkillUnlocked(userId, targetSkillId);
    if (!unlocked) {
      return reply.code(403).send({
        error: "Skill is locked. Complete prerequisites first.",
        requiredPrerequisites: targetSkill.prerequisites,
        progression: buildProgressionTree(userId)
      });
    }

    const adjacent = targetSkill.prerequisites;
    const mixed = catalog.skills.filter((skill) => skill.id !== targetSkillId).map((skill) => skill.id).slice(0, 4);

    const plan = buildInterleavedSessionPlan({
      targetSkillId,
      adjacentSkillIds: adjacent,
      mixedSkillIds: mixed,
      totalItems
    });

    const questions = plan
      .map((slot, idx) => {
        const candidates = getQuestionsForSkill(slot.skillId);
        const candidate = candidates[idx % Math.max(1, candidates.length)];

        if (!candidate) {
          return {
            id: `generated-${slot.skillId}-${idx}`,
            skillId: slot.skillId,
            prompt: `Practice item for ${slot.skillId}`,
            difficulty: 2 as const,
            answer: ""
          };
        }
        return candidate;
      })
      .slice(0, totalItems);

    return { plan, questions };
  });

  app.post("/attempts", async (request, reply) => {
    const parsed = attemptSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const payload = parsed.data;
    if (!validateUser(store, payload.userId)) {
      return reply.code(404).send({ error: "User not found" });
    }

    const question = catalog.questions.find((item) => item.id === payload.questionId);
    if (!question) {
      return reply.code(404).send({ error: "Question not found" });
    }

    const correct = normalizeAnswer(payload.answer) === normalizeAnswer(question.answer);
    const attempt = store.recordAttempt({
      userId: payload.userId,
      question,
      submittedAnswer: payload.answer,
      confidence: payload.confidence,
      responseTimeMs: payload.responseTimeMs,
      correct
    });

    const mastery = store.getMastery(payload.userId, question.skillId) ?? createDefaultMastery(question.skillId);
    const nextMastery = updateMasteryState(mastery, store.toAttemptInput(attempt, question.difficulty));
    store.setMastery(payload.userId, nextMastery);

    const schedule = store.getSchedule(payload.userId, question.skillId) ?? defaultReviewSchedule(question.skillId);
    const quality = qualityFromAttempt(correct, payload.confidence);
    const nextSchedule = updateReviewSchedule(schedule, quality);
    store.setSchedule(payload.userId, nextSchedule);

    return {
      correct,
      mastery: nextMastery,
      nextReview: nextSchedule.dueAt
    };
  });

  app.get<{ Querystring: { userId: string } }>("/review/queue", async (request, reply) => {
    const userId = request.query.userId;
    if (!userId || !validateUser(store, userId)) {
      return reply.code(400).send({ error: "Valid userId query param required" });
    }

    const due = [...store.schedules.entries()]
      .filter(([key, schedule]) => key.startsWith(`${userId}:`) && isDue(schedule))
      .map(([_, schedule]) => schedule)
      .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());

    return { due };
  });

  app.post("/tutor/message", async (request, reply) => {
    const parsed = tutorMessageSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const payload = parsed.data;
    if (!validateUser(store, payload.userId)) {
      return reply.code(404).send({ error: "User not found" });
    }

    const safety = await aiGateway.safety(payload.prompt);
    if (!safety.safe) {
      return reply.code(400).send({ error: "Prompt failed safety check", category: safety.category });
    }

    if (payload.mode === "hint") {
      const result = await aiGateway.tutorHint({
        learnerLevel: "intermediate",
        skillId: payload.skillId,
        prompt: payload.prompt,
        recentMistakes: payload.recentMistakes
      });

      return { mode: payload.mode, ...result };
    }

    const result = await aiGateway.tutorExplanation({
      learnerLevel: "intermediate",
      skillId: payload.skillId,
      prompt: payload.prompt,
      recentMistakes: payload.recentMistakes
    });

    return { mode: payload.mode, ...result };
  });

  app.post("/streak/checkin", async (request, reply) => {
    const parsed = streakCheckinSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const { userId, date } = parsed.data;
    if (!validateUser(store, userId)) {
      return reply.code(404).send({ error: "User not found" });
    }

    const checkin = store.checkinStreak(userId, date ? new Date(date) : new Date());
    const streakDays = store.getStreakDays(userId);

    return {
      userId,
      streakDays,
      checkins: [...checkin.checkins]
    };
  });

  app.get("/leaderboard", async () => ({
    entries: store.listLeaderboard()
  }));

  app.get("/billing/plans", async () => ({
    plans: [
      {
        id: "free",
        priceUsdMonthly: 0,
        limits: {
          tutorMessagesPerDay: 20,
          practiceSessionsPerDay: 3
        }
      },
      {
        id: "pro",
        priceUsdMonthly: 19,
        limits: {
          tutorMessagesPerDay: -1,
          practiceSessionsPerDay: -1
        }
      }
    ]
  }));

  app.post("/billing/subscribe", async (request, reply) => {
    const parsed = subscribeSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const { userId, plan } = parsed.data;
    if (!validateUser(store, userId)) {
      return reply.code(404).send({ error: "User not found" });
    }

    const subscription = store.setSubscription(userId, plan, "active");
    store.logAudit(userId, "billing.subscribe", { plan });
    return { subscription };
  });

  app.get<{ Querystring: { userId: string } }>("/billing/subscription", async (request, reply) => {
    const userId = request.query.userId;
    if (!userId || !validateUser(store, userId)) {
      return reply.code(400).send({ error: "Valid userId query param required" });
    }

    const subscription = store.getSubscription(userId) ?? store.setSubscription(userId, "free", "active");
    return { subscription };
  });

  app.get<{ Querystring: { userId: string } }>("/activity/friends", async (request, reply) => {
    const userId = request.query.userId;
    if (!userId || !validateUser(store, userId)) {
      return reply.code(400).send({ error: "Valid userId query param required" });
    }

    const friends = store.getFriends(userId).map((friendId) => {
      const friend = store.users.get(friendId);
      return {
        userId: friendId,
        displayName: friend?.displayName ?? "Unknown",
        streakDays: store.getStreakDays(friendId)
      };
    });

    return { friends };
  });

  return { app, store };
};
