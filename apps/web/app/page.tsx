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

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export default function HomePage() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [userId, setUserId] = useState<string>("");
  const [token, setToken] = useState<string>("");
  const [targetSkillId, setTargetSkillId] = useState<string>("hs-alg-2");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answer, setAnswer] = useState<string>("");
  const [feedback, setFeedback] = useState<string>("");
  const [leaderboard, setLeaderboard] = useState<Array<{ displayName: string; points: number }>>([]);

  const firstQuestion = questions[0];

  useEffect(() => {
    void fetch(`${apiUrl}/skills`)
      .then((res) => res.json())
      .then((data) => {
        setSkills(data.skills ?? []);
      });
  }, []);

  const statusLabel = useMemo(() => {
    if (!userId) return "Not signed in";
    return `Signed in as ${userId.slice(0, 8)}...`;
  }, [userId]);

  const signup = async () => {
    const email = `student+${Date.now()}@example.com`;
    const response = await fetch(`${apiUrl}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password: "password123",
        displayName: "MVP Learner",
        role: "student",
        ageBand: "13-17"
      })
    });

    const data = await response.json();
    setUserId(data.user.id);
    setToken(data.token);
    setFeedback(`Created learner ${data.user.displayName}`);
  };

  const startSession = async () => {
    if (!userId) {
      setFeedback("Create account first");
      return;
    }

    const response = await fetch(`${apiUrl}/session/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, targetSkillId, totalItems: 10 })
    });

    const data = await response.json();
    setQuestions(data.questions ?? []);
    setFeedback(`Loaded ${data.questions?.length ?? 0} questions`);
  };

  const submitAttempt = async () => {
    if (!userId || !firstQuestion) {
      return;
    }

    const response = await fetch(`${apiUrl}/attempts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId,
        questionId: firstQuestion.id,
        answer,
        confidence: 4,
        responseTimeMs: 18000
      })
    });

    const data = await response.json();
    await fetch(`${apiUrl}/streak/checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId })
    });

    setFeedback(
      `Attempt ${data.correct ? "correct" : "incorrect"}. Mastery: ${Number(data.mastery?.score ?? 0).toFixed(2)}`
    );
  };

  const loadLeaderboard = async () => {
    const response = await fetch(`${apiUrl}/leaderboard`);
    const data = await response.json();
    setLeaderboard((data.entries ?? []).slice(0, 10));
  };

  return (
    <main>
      <h1>Digital Aristotle MVP</h1>
      <small>{statusLabel}</small>

      <section className="panel grid two">
        <div className="grid">
          <h2>1) Create learner</h2>
          <button onClick={signup}>Create demo learner</button>
          <small>Token present: {token ? "yes" : "no"}</small>
        </div>
        <div className="grid">
          <h2>2) Start practice session</h2>
          <select value={targetSkillId} onChange={(event) => setTargetSkillId(event.target.value)}>
            {skills.map((skill) => (
              <option key={skill.id} value={skill.id}>
                {skill.code} - {skill.title}
              </option>
            ))}
          </select>
          <button className="secondary" onClick={startSession}>
            Start interleaved session
          </button>
        </div>
      </section>

      <section className="panel grid">
        <h2>3) First question</h2>
        <div>{firstQuestion ? firstQuestion.prompt : "No session started"}</div>
        <textarea
          rows={3}
          placeholder="Enter answer"
          value={answer}
          onChange={(event) => setAnswer(event.target.value)}
        />
        <button onClick={submitAttempt} disabled={!firstQuestion}>
          Submit attempt + check-in streak
        </button>
      </section>

      <section className="panel grid">
        <h2>4) Leaderboard</h2>
        <button className="secondary" onClick={loadLeaderboard}>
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
        <strong>Status:</strong> {feedback || "Ready"}
      </section>

      <section className="panel">
        <small>
          API endpoint: <code>{apiUrl}</code>
        </small>
      </section>
    </main>
  );
}
