import { Queue, Worker } from "bullmq";
import { AIGateway, DeterministicFallbackProvider, OpenAIProvider } from "@da/ai-gateway";

const redisUrl = process.env.REDIS_URL ?? "redis://localhost:6379";
const apiKey = process.env.OPENAI_API_KEY;
const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

const createGateway = (): AIGateway => {
  if (apiKey) {
    return new AIGateway(new OpenAIProvider({ apiKey, model }));
  }
  return new AIGateway(new DeterministicFallbackProvider());
};

const start = async (): Promise<void> => {
  const gateway = createGateway();
  const connection = { url: redisUrl };
  try {
    const tutorQueue = new Queue("tutor-jobs", { connection });
    const analyticsQueue = new Queue("analytics-jobs", { connection });

    const tutorWorker = new Worker(
      "tutor-jobs",
      async (job) => {
        const payload = job.data as { skillId: string; prompt: string; mode: "hint" | "explain" };
        if (payload.mode === "explain") {
          return gateway.tutorExplanation({
            learnerLevel: "intermediate",
            skillId: payload.skillId,
            prompt: payload.prompt,
            recentMistakes: []
          });
        }
        return gateway.tutorHint({
          learnerLevel: "intermediate",
          skillId: payload.skillId,
          prompt: payload.prompt,
          recentMistakes: []
        });
      },
      { connection }
    );

    const analyticsWorker = new Worker(
      "analytics-jobs",
      async (job) => {
        const payload = job.data as { event: string; userId: string; timestamp: string };
        return {
          event: payload.event,
          userId: payload.userId,
          rolledUpAt: new Date().toISOString()
        };
      },
      { connection }
    );

    tutorWorker.on("completed", (job) => {
      console.log(`Tutor job completed: ${job.id}`);
    });

    analyticsWorker.on("completed", (job) => {
      console.log(`Analytics job completed: ${job.id}`);
    });

    await tutorQueue.add("warmup", {
      skillId: "hs-alg-2",
      prompt: "2x - 6 = 10",
      mode: "hint"
    });

    await analyticsQueue.add("session_event", {
      event: "worker_start",
      userId: "system",
      timestamp: new Date().toISOString()
    });

    console.log("Worker online and listening for jobs.");
  } catch (error) {
    console.error("Worker started without Redis connection. Background jobs disabled.", error);
  }
};

void start();
