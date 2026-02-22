import { v4 as uuidv4 } from "uuid";
import type { AttemptInput, MasteryState, QuestionItem, ReviewSchedule, Skill, User } from "@da/domain";

export interface LearnerProfile {
  userId: string;
  ageBand: "u13" | "13-17" | "18+";
  guardianEmail?: string;
  consentVersion: string;
  consentGrantedAt: string;
}

export interface DiagnosticSession {
  id: string;
  userId: string;
  questionIds: string[];
  createdAt: string;
}

export interface AttemptRecord {
  id: string;
  userId: string;
  questionId: string;
  skillId: string;
  correct: boolean;
  submittedAnswer: string;
  confidence: 1 | 2 | 3 | 4 | 5;
  responseTimeMs: number;
  createdAt: string;
}

export interface StreakRecord {
  userId: string;
  checkins: Set<string>;
}

export interface AuditEvent {
  id: string;
  actorUserId: string;
  action: string;
  metadata: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface SubscriptionRecord {
  userId: string;
  plan: "free" | "pro";
  status: "active" | "cancelled";
  updatedAt: string;
}

export class InMemoryStore {
  users = new Map<string, User>();
  usersByEmail = new Map<string, { userId: string; passwordHash: string }>();
  profiles = new Map<string, LearnerProfile>();
  diagnostics = new Map<string, DiagnosticSession>();
  attempts: AttemptRecord[] = [];
  masteries = new Map<string, MasteryState>();
  schedules = new Map<string, ReviewSchedule>();
  streaks = new Map<string, StreakRecord>();
  friendGraph = new Map<string, Set<string>>();
  auditLog: AuditEvent[] = [];
  subscriptions = new Map<string, SubscriptionRecord>();

  key(userId: string, skillId: string): string {
    return `${userId}:${skillId}`;
  }

  getMastery(userId: string, skillId: string): MasteryState | undefined {
    return this.masteries.get(this.key(userId, skillId));
  }

  setMastery(userId: string, state: MasteryState): void {
    this.masteries.set(this.key(userId, state.skillId), state);
  }

  getSchedule(userId: string, skillId: string): ReviewSchedule | undefined {
    return this.schedules.get(this.key(userId, skillId));
  }

  setSchedule(userId: string, schedule: ReviewSchedule): void {
    this.schedules.set(this.key(userId, schedule.skillId), schedule);
  }

  createDiagnostic(userId: string, questionIds: string[]): DiagnosticSession {
    const diagnostic: DiagnosticSession = {
      id: uuidv4(),
      userId,
      questionIds,
      createdAt: new Date().toISOString()
    };
    this.diagnostics.set(diagnostic.id, diagnostic);
    return diagnostic;
  }

  recordAttempt(input: {
    userId: string;
    question: QuestionItem;
    submittedAnswer: string;
    confidence: 1 | 2 | 3 | 4 | 5;
    responseTimeMs: number;
    correct: boolean;
  }): AttemptRecord {
    const attempt: AttemptRecord = {
      id: uuidv4(),
      userId: input.userId,
      questionId: input.question.id,
      skillId: input.question.skillId,
      submittedAnswer: input.submittedAnswer,
      confidence: input.confidence,
      responseTimeMs: input.responseTimeMs,
      correct: input.correct,
      createdAt: new Date().toISOString()
    };
    this.attempts.push(attempt);
    return attempt;
  }

  checkinStreak(userId: string, date = new Date()): StreakRecord {
    const key = date.toISOString().slice(0, 10);
    const existing = this.streaks.get(userId) ?? { userId, checkins: new Set<string>() };
    existing.checkins.add(key);
    this.streaks.set(userId, existing);
    return existing;
  }

  getStreakDays(userId: string): number {
    const streak = this.streaks.get(userId);
    if (!streak) {
      return 0;
    }

    const days = [...streak.checkins].sort().reverse();
    let chain = 0;
    let cursor = new Date();

    for (const day of days) {
      const expected = cursor.toISOString().slice(0, 10);
      if (day === expected) {
        chain += 1;
        cursor = new Date(cursor.getTime() - 24 * 60 * 60 * 1000);
      } else if (day < expected) {
        break;
      }
    }

    return chain;
  }

  listLeaderboard(): Array<{ userId: string; displayName: string; attemptsWeek: number; streakDays: number; points: number }> {
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const attemptsByUser = new Map<string, number>();

    for (const attempt of this.attempts) {
      if (new Date(attempt.createdAt).getTime() >= weekAgo) {
        attemptsByUser.set(attempt.userId, (attemptsByUser.get(attempt.userId) ?? 0) + 1);
      }
    }

    return [...this.users.values()]
      .map((user) => {
        const attemptsWeek = attemptsByUser.get(user.id) ?? 0;
        const streakDays = this.getStreakDays(user.id);
        const points = attemptsWeek * 2 + streakDays * 5;
        return {
          userId: user.id,
          displayName: user.displayName,
          attemptsWeek,
          streakDays,
          points
        };
      })
      .sort((a, b) => b.points - a.points)
      .slice(0, 50);
  }

  logAudit(actorUserId: string, action: string, metadata: Record<string, string | number | boolean>): void {
    this.auditLog.push({
      id: uuidv4(),
      actorUserId,
      action,
      metadata,
      createdAt: new Date().toISOString()
    });
  }

  setSubscription(userId: string, plan: "free" | "pro", status: "active" | "cancelled"): SubscriptionRecord {
    const record: SubscriptionRecord = {
      userId,
      plan,
      status,
      updatedAt: new Date().toISOString()
    };
    this.subscriptions.set(userId, record);
    return record;
  }

  getSubscription(userId: string): SubscriptionRecord | undefined {
    return this.subscriptions.get(userId);
  }

  getFriends(userId: string): string[] {
    return [...(this.friendGraph.get(userId) ?? new Set<string>())];
  }

  addFriend(userId: string, friendId: string): void {
    if (!this.friendGraph.has(userId)) {
      this.friendGraph.set(userId, new Set<string>());
    }
    this.friendGraph.get(userId)?.add(friendId);
  }

  toAttemptInput(attempt: AttemptRecord, difficulty: 1 | 2 | 3 | 4 | 5): AttemptInput {
    return {
      skillId: attempt.skillId,
      correct: attempt.correct,
      responseTimeMs: attempt.responseTimeMs,
      confidence: attempt.confidence,
      difficulty
    };
  }

  seedSkills(_skills: Skill[]): void {
    // Placeholder for future Postgres-backed seed operation.
  }
}
