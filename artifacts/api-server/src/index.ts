import app from "./app";
import { logger } from "./lib/logger";
import { startScheduler } from "./scheduler";

// ─── Required environment variable validation ─────────────────────────────────
const REQUIRED_ENV: string[] = ["DATABASE_URL", "GEMINI_API_KEY", "OPENWEATHERMAP_API_KEY"];
const missing = REQUIRED_ENV.filter((k) => !process.env[k]);
if (missing.length > 0) {
  logger.error({ missing }, "Missing required environment variables — server cannot start");
  process.exit(1);
}

// TELEGRAM_BOT_TOKEN is optional at startup (UI shows amber warning when absent)
if (!process.env.TELEGRAM_BOT_TOKEN) {
  logger.warn("TELEGRAM_BOT_TOKEN is not set — Telegram dispatch will be unavailable");
}

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
  startScheduler();
});
