"use client";

import { useEffect, useMemo, useState } from "react";

interface Skill {
  id: string;
  code: string;
  title: string;
  objective: string;
}

interface Question {
  id: string;
  skillId: string;
  prompt: string;
}

type SkillNodeStatus = "locked" | "available" | "in_progress" | "mastered";

interface SkillNode {
  skillId: string;
  title: string;
  code: string;
  prerequisites: string[];
  masteryScore: number;
  status: SkillNodeStatus;
}

interface ProgressionTree {
  recommendedSkillId?: string;
  learnerBand: "beginner" | "developing" | "proficient" | "advanced";
  nodes: SkillNode[];
}

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

const statusLabel: Record<SkillNodeStatus, string> = {
  locked: "Locked",
  available: "Available",
  in_progress: "In Progress",
  mastered: "Mastered"
};

export default function HomePage() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [userId, setUserId] = useState<string>("");
  const [token, setToken] = useState<string>("");
  const [feedback, setFeedback] = useState<string>("Ready");
  const [busy, setBusy] = useState<boolean>(false);

  const [placementTestId, setPlacementTestId] = useState<string>("");
  const [placementQuestions, setPlacementQuestions] = useState<Question[]>([]);
  const [placementAnswers, setPlacementAnswers] = useState<Record<string, string>>({});

  const [progression, setProgression] = useState<ProgressionTree | null>(null);
  const [selectedSkillId, setSelectedSkillId] = useState<string>("");

  const [sessionQuestions, setSessionQuestions] = useState<Question[]>([]);
  const [sessionIndex, setSessionIndex] = useState<number>(0);
  const [sessionAnswer, setSessionAnswer] = useState<string>("");

  const [leaderboard, setLeaderboard] = useState<Array<{ displayName: string; points: number }>>([]);

  const currentQuestion = sessionQuestions[sessionIndex];

  const canSubmitPlacement = placementQuestions.length > 0;

  const progressPercent = useMemo(() => {
    if (!sessionQuestions.length) {
      return 0;
    }
    return Math.round((sessionIndex / sessionQuestions.length) * 100);
  }, [sessionIndex, sessionQuestions.length]);

  const callApi = async <T,>(path: string, init?: RequestInit): Promise<T> => {
    const response = await fetch(`${apiUrl}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {})
      }
    });

    const data: unknown = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = (data as { error?: string }).error ?? `Request failed (${response.status})`;
      throw new Error(error);
    }

    return data as T;
  };

  const loadLeaderboard = async (): Promise<void> => {
    const data = await callApi<{ entries: Array<{ displayName: string; points: number }> }>("/leaderboard");
    setLeaderboard(data.entries.slice(0, 10));
  };

  const loadProgression = async (nextUserId: string): Promise<void> => {
    const data = await callApi<ProgressionTree>(`/progression/tree?userId=${encodeURIComponent(nextUserId)}`);
    setProgression(data);
    setSelectedSkillId(data.recommendedSkillId ?? data.nodes.find((node) => node.status !== "locked")?.skillId ?? "");
  };

  useEffect(() => {
    void (async () => {
      const data = await callApi<{ skills: Skill[] }>("/skills");
      setSkills(data.skills);
      await loadLeaderboard();
    })();
  }, []);

  const signup = async (): Promise<void> => {
    setBusy(true);
    try {
      const email = `student+${Date.now()}@example.com`;
      const data = await callApi<{ user: { id: string; displayName: string }; token: string }>("/auth/signup", {
        method: "POST",
        body: JSON.stringify({
          email,
          password: "password123",
          displayName: "MVP Learner",
          role: "student",
          ageBand: "13-17"
        })
      });

      setUserId(data.user.id);
      setToken(data.token);
      setFeedback(`Created learner ${data.user.displayName}. Next: take the placement test.`);
      await loadProgression(data.user.id);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Signup failed");
    } finally {
      setBusy(false);
    }
  };

  const startPlacement = async (): Promise<void> => {
    if (!userId) {
      setFeedback("Create a learner first.");
      return;
    }

    setBusy(true);
    try {
      const data = await callApi<{ placementTestId: string; questions: Question[] }>("/placement/start", {
        method: "POST",
        body: JSON.stringify({ userId, questionCount: 8 })
      });

      setPlacementTestId(data.placementTestId);
      setPlacementQuestions(data.questions);
      setPlacementAnswers({});
      setFeedback("Placement test started. Answer each question, then submit.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Unable to start placement test");
    } finally {
      setBusy(false);
    }
  };

  const submitPlacement = async (): Promise<void> => {
    if (!userId || !placementTestId) {
      setFeedback("Start a placement test first.");
      return;
    }

    setBusy(true);
    try {
      const attempts = placementQuestions.map((question) => ({
        questionId: question.id,
        answer: placementAnswers[question.id] ?? "",
        confidence: 3 as const,
        responseTimeMs: 20000
      }));

      const data = await callApi<{ recommendedSkillId?: string; learnerBand: string; progression: ProgressionTree }>(
        `/placement/${placementTestId}/submit`,
        {
          method: "POST",
          body: JSON.stringify({ userId, attempts })
        }
      );

      setProgression(data.progression);
      setSelectedSkillId(data.recommendedSkillId ?? data.progression.nodes.find((node) => node.status !== "locked")?.skillId ?? "");
      setPlacementQuestions([]);
      setPlacementTestId("");
      setFeedback(
        `Placement complete. Current band: ${data.learnerBand}. Recommended skill: ${data.recommendedSkillId ?? "none"}.`
      );
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Placement submit failed");
    } finally {
      setBusy(false);
    }
  };

  const startSession = async (): Promise<void> => {
    if (!userId || !selectedSkillId) {
      setFeedback("Choose a skill from the tree first.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`${apiUrl}/session/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, targetSkillId: selectedSkillId, totalItems: 8 })
      });

      const data: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        const payload = data as { error?: string; progression?: ProgressionTree };
        if (payload.progression) {
          setProgression(payload.progression);
        }
        throw new Error(payload.error ?? "Unable to start session");
      }

      const payload = data as { questions: Question[] };
      setSessionQuestions(payload.questions ?? []);
      setSessionIndex(0);
      setSessionAnswer("");
      setFeedback(`Session started for ${selectedSkillId}.`);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Unable to start session");
    } finally {
      setBusy(false);
    }
  };

  const submitAttempt = async (): Promise<void> => {
    if (!userId || !currentQuestion) {
      return;
    }

    setBusy(true);
    try {
      const data = await callApi<{ correct: boolean; mastery: { score: number } }>("/attempts", {
        method: "POST",
        body: JSON.stringify({
          userId,
          questionId: currentQuestion.id,
          answer: sessionAnswer,
          confidence: 4,
          responseTimeMs: 18000
        })
      });

      await callApi("/streak/checkin", {
        method: "POST",
        body: JSON.stringify({ userId })
      });

      const nextIndex = sessionIndex + 1;
      if (nextIndex < sessionQuestions.length) {
        setSessionIndex(nextIndex);
        setSessionAnswer("");
      } else {
        setSessionQuestions([]);
        setSessionIndex(0);
        setSessionAnswer("");
        await loadProgression(userId);
      }

      await loadLeaderboard();
      setFeedback(
        `Attempt ${data.correct ? "correct" : "incorrect"}. Mastery now ${Number(data.mastery.score).toFixed(2)}.`
      );
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Unable to submit answer");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main>
      <header className="hero panel">
        <h1>Digital Aristotle</h1>
        <p>Mobile-first adaptive math learning with placement and skill-tree progression.</p>
        <div className="hero-meta">
          <span>{userId ? `Learner: ${userId.slice(0, 8)}...` : "No learner yet"}</span>
          <span>{token ? "Authenticated" : "Guest"}</span>
        </div>
      </header>

      <section className="panel stack">
        <h2>Step 1: Create learner profile</h2>
        <button onClick={signup} disabled={busy}>
          {busy ? "Working..." : "Create demo learner"}
        </button>
      </section>

      <section className="panel stack">
        <h2>Step 2: Placement test</h2>
        <button className="secondary" onClick={startPlacement} disabled={busy || !userId}>
          Start placement test
        </button>

        {placementQuestions.length > 0 ? (
          <div className="stack">
            {placementQuestions.map((question, index) => (
              <label key={question.id} className="question-card">
                <strong>
                  Q{index + 1}. {question.prompt}
                </strong>
                <input
                  placeholder="Type your answer"
                  value={placementAnswers[question.id] ?? ""}
                  onChange={(event) =>
                    setPlacementAnswers((previous) => ({
                      ...previous,
                      [question.id]: event.target.value
                    }))
                  }
                />
              </label>
            ))}

            <button onClick={submitPlacement} disabled={busy || !canSubmitPlacement}>
              Submit placement test
            </button>
          </div>
        ) : null}
      </section>

      <section className="panel stack">
        <div className="row">
          <h2>Step 3: Skill tree</h2>
          <span className="pill">{progression?.learnerBand ?? "not assessed"}</span>
        </div>

        {progression ? (
          <div className="stack">
            {progression.nodes.map((node) => (
              <button
                key={node.skillId}
                className={`tree-node ${node.status} ${selectedSkillId === node.skillId ? "selected" : ""}`}
                onClick={() => setSelectedSkillId(node.skillId)}
                disabled={node.status === "locked"}
              >
                <div className="row">
                  <strong>{node.code}</strong>
                  <span className={`status ${node.status}`}>{statusLabel[node.status]}</span>
                </div>
                <span>{node.title}</span>
                <small>Mastery {Math.round(node.masteryScore * 100)}%</small>
              </button>
            ))}
          </div>
        ) : (
          <small>Take placement to populate your progression tree.</small>
        )}
      </section>

      <section className="panel stack">
        <h2>Step 4: Practice recommended skill</h2>
        <select value={selectedSkillId} onChange={(event) => setSelectedSkillId(event.target.value)}>
          <option value="">Select a skill</option>
          {skills.map((skill) => (
            <option key={skill.id} value={skill.id}>
              {skill.code} - {skill.title}
            </option>
          ))}
        </select>

        <button onClick={startSession} disabled={busy || !selectedSkillId}>
          Start guided session
        </button>

        {currentQuestion ? (
          <div className="question-card">
            <div className="row">
              <strong>
                Question {sessionIndex + 1}/{sessionQuestions.length}
              </strong>
              <small>{progressPercent}% complete</small>
            </div>
            <div className="progress-bar">
              <div style={{ width: `${progressPercent}%` }} />
            </div>
            <p>{currentQuestion.prompt}</p>
            <textarea
              rows={3}
              placeholder="Type your answer"
              value={sessionAnswer}
              onChange={(event) => setSessionAnswer(event.target.value)}
            />
            <button onClick={submitAttempt} disabled={busy || !sessionAnswer.trim()}>
              Submit and continue
            </button>
          </div>
        ) : (
          <small>No active session.</small>
        )}
      </section>

      <section className="panel stack">
        <h2>Leaderboard</h2>
        <button className="secondary" onClick={loadLeaderboard} disabled={busy}>
          Refresh leaderboard
        </button>
        <ul className="list">
          {leaderboard.map((entry, index) => (
            <li key={`${entry.displayName}-${index}`}>
              {entry.displayName}: {entry.points} pts
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <strong>Status:</strong> {feedback}
      </section>
    </main>
  );
}
