import * as cron from "node-cron";
import { logger } from "./lib/logger";
import { db, settingsTable, recipientsTable, dispatchLogsTable } from "@workspace/db";
import { GoogleGenAI } from "@google/genai";
import { eq } from "drizzle-orm";
import { fetchWeatherData, type WeatherApiData } from "./lib/weather-utils";
import { buildPrompt, ensureThreeLines, type Tone } from "./lib/message-utils";

// ─── Retry helper ─────────────────────────────────────────────────────────────

async function withRetry<T>(
  fn: () => Promise<T>,
  { attempts = 3, delayMs = 1500, label = "operation" }: { attempts?: number; delayMs?: number; label?: string } = {}
): Promise<T> {
  let lastErr: unknown;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < attempts) {
        logger.warn({ attempt: i, label }, "Retrying after error");
        await new Promise((r) => setTimeout(r, delayMs * i));
      }
    }
  }
  throw lastErr;
}

// ─── AI Message ───────────────────────────────────────────────────────────────

async function generateAiMessage(
  keyword: string,
  weather: WeatherApiData,
  tone?: Tone
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY not set");

  const prompt = buildPrompt(keyword, weather, undefined, tone);

  const ai = new GoogleGenAI({ apiKey });
  const res = await withRetry(
    () =>
      ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: { maxOutputTokens: 600, temperature: 0.8 },
      }),
    { attempts: 3, delayMs: 2000, label: "gemini" }
  );

  const raw = res.text?.trim();
  if (!raw) throw new Error("Empty Gemini response");
  return ensureThreeLines(raw, tone);
}

// ─── Telegram ─────────────────────────────────────────────────────────────────

async function sendTelegram(
  token: string,
  chatId: string,
  text: string
): Promise<number> {
  const res = await withRetry(
    async () => {
      const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text }),
      });
      const data = (await r.json()) as {
        ok: boolean;
        result?: { message_id: number };
        description?: string;
      };
      if (!data.ok) throw new Error(data.description ?? "Telegram send failed");
      return data.result!.message_id;
    },
    { attempts: 3, delayMs: 1000, label: "telegram" }
  );
  return res;
}

// ─── Pipeline ─────────────────────────────────────────────────────────────────

export async function runDispatchPipeline(
  triggeredBy: "scheduler" | "manual" = "scheduler"
) {
  logger.info({ triggeredBy }, "Dispatch pipeline started");

  const [settings] = await db.select().from(settingsTable).limit(1);
  if (!settings) {
    logger.warn("No settings found, skipping dispatch");
    return;
  }
  if (!settings.isActive && triggeredBy === "scheduler") {
    logger.info("Scheduler is inactive, skipping");
    return;
  }

  const city = settings.city ?? "Seoul";
  const keyword = settings.keyword ?? "응원";

  const recipients = await db
    .select()
    .from(recipientsTable)
    .where(eq(recipientsTable.isActive, true));

  if (recipients.length === 0) {
    logger.warn("No active recipients, skipping dispatch");
    await db.insert(dispatchLogsTable).values({
      status: "failed",
      failedStep: "send",
      keyword,
      city,
      messagePreview: null,
      recipientCount: 0,
      successCount: 0,
      errorMessage: "활성화된 수신자가 없습니다",
      triggeredBy,
    });
    return;
  }

  let weather: WeatherApiData | null = null;
  let message: string | null = null;
  let successCount = 0;

  // Step 1 — Weather
  try {
    weather = await withRetry(() => fetchWeatherData(city), {
      attempts: 2,
      delayMs: 1500,
      label: "weather",
    });
    logger.info({ city, temp: weather.currentTemp }, "Weather fetched");
  } catch (err) {
    logger.error({ err }, "Weather fetch failed");
    await db.insert(dispatchLogsTable).values({
      status: "failed",
      failedStep: "weather",
      keyword,
      city,
      recipientCount: recipients.length,
      successCount: 0,
      errorMessage: err instanceof Error ? err.message : "날씨 조회 실패",
      triggeredBy,
    });
    return;
  }

  // Step 2 — AI message
  try {
    message = await generateAiMessage(keyword, weather);
    logger.info({ messageLength: message.length }, "AI message generated");
  } catch (err) {
    logger.error({ err }, "Message generation failed");
    await db.insert(dispatchLogsTable).values({
      status: "failed",
      failedStep: "message",
      keyword,
      city,
      messagePreview: null,
      recipientCount: recipients.length,
      successCount: 0,
      errorMessage: err instanceof Error ? err.message : "메시지 생성 실패",
      triggeredBy,
    });
    return;
  }

  // Step 3 — Telegram send
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    logger.error("TELEGRAM_BOT_TOKEN not set");
    await db.insert(dispatchLogsTable).values({
      status: "failed",
      failedStep: "send",
      keyword,
      city,
      messagePreview: message.slice(0, 80),
      recipientCount: recipients.length,
      successCount: 0,
      errorMessage: "TELEGRAM_BOT_TOKEN not set",
      triggeredBy,
    });
    return;
  }

  let lastError: string | null = null;
  for (const r of recipients) {
    try {
      await sendTelegram(token, r.telegramChatId, message);
      successCount++;
      logger.info({ recipientName: r.name, chatId: r.telegramChatId }, "Telegram sent");
    } catch (err) {
      logger.error({ err, recipientName: r.name }, "Telegram send failed");
      lastError = err instanceof Error ? err.message : "발송 실패";
    }
  }

  const status =
    successCount === recipients.length
      ? "success"
      : successCount > 0
      ? "partial"
      : "failed";

  await db.insert(dispatchLogsTable).values({
    status,
    failedStep: status === "failed" ? "send" : null,
    keyword,
    city,
    messagePreview: message.slice(0, 80),
    recipientCount: recipients.length,
    successCount,
    errorMessage: lastError,
    triggeredBy,
  });

  logger.info(
    { status, successCount, total: recipients.length },
    "Dispatch pipeline complete"
  );
}

// ─── Cron Scheduler ───────────────────────────────────────────────────────────

let scheduledTask: cron.ScheduledTask | null = null;
let currentCronExpr = "";

export function startScheduler() {
  cron.schedule("* * * * *", async () => {
    try {
      const [settings] = await db.select().from(settingsTable).limit(1);
      if (!settings?.isActive) {
        if (scheduledTask) {
          scheduledTask.stop();
          scheduledTask = null;
          currentCronExpr = "";
          logger.info("Scheduler deactivated");
        }
        return;
      }

      const cronExpr = `${settings.sendMinute} ${settings.sendHour} * * *`;
      if (cronExpr === currentCronExpr && scheduledTask) return;

      if (scheduledTask) scheduledTask.stop();

      const tz = settings.timezone ?? "Asia/Seoul";
      scheduledTask = cron.schedule(
        cronExpr,
        async () => {
          try {
            await runDispatchPipeline("scheduler");
          } catch (err) {
            logger.error({ err }, "Scheduler pipeline error");
          }
        },
        { timezone: tz }
      );

      currentCronExpr = cronExpr;
      logger.info({ cronExpr, tz }, "Scheduler (re)scheduled");
    } catch (err) {
      logger.error({ err }, "Scheduler meta-cron error");
    }
  });

  logger.info("Meta-cron started (checks settings every minute)");
}
