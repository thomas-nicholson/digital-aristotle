import { Queue, Worker } from "bullmq";
import net from "node:net";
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

const canReachRedis = async (urlString: string, timeoutMs = 1200): Promise<boolean> => {
  try {
    const parsed = new URL(urlString);
    const host = parsed.hostname || "localhost";
    const port = parsed.port ? Number(parsed.port) : 6379;

    return await new Promise<boolean>((resolve) => {
      const socket = net.createConnection({ host, port });
      let settled = false;

      const finish = (ok: boolean): void => {
        if (settled) {
          return;
        }
        settled = true;
        socket.destroy();
        resolve(ok);
      };

      socket.setTimeout(timeoutMs);
      socket.once("connect", () => finish(true));
      socket.once("timeout", () => finish(false));
      socket.once("error", () => finish(false));
    });
  } catch {
    return false;
  }
};

const start = async (): Promise<void> => {
  const gateway = createGateway();
  const connection = { url: redisUrl };
  const redisAvailable = await canReachRedis(redisUrl);

  if (!redisAvailable) {
    console.warn(
      `Redis unavailable at ${redisUrl}. Worker is running in no-op mode. Start Redis to enable background jobs.`
    );
    return;
  }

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
    tutorWorker.on("error", (error) => {
      console.error(`Tutor worker error: ${error.message}`);
    });

    analyticsWorker.on("completed", (job) => {
      console.log(`Analytics job completed: ${job.id}`);
    });
    analyticsWorker.on("error", (error) => {
      console.error(`Analytics worker error: ${error.message}`);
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
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Worker failed to initialize Redis queues: ${message}`);
  }
};

void start();
