import { createApp } from "./app.js";
import { loadConfig } from "./config.js";

const config = loadConfig();
const { app } = createApp({ config });

const start = async (): Promise<void> => {
  try {
    await app.listen({ port: config.PORT, host: "0.0.0.0" });
    app.log.info(`API listening on port ${config.PORT}`);
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
};

void start();
