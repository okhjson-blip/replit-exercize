import * as cron from "node-cron";
import { logger } from "./lib/logger";
import { db, settingsTable, recipientsTable, dispatchLogsTable } from "@workspace/db";
import { GoogleGenAI } from "@google/genai";

// ─── Weather ──────────────────────────────────────────────────────────────────

const WEATHER_DESCRIPTIONS: Record<string, string> = {
  Thunderstorm: "천둥번개", Drizzle: "이슬비", Rain: "비", Snow: "눈",
  Mist: "안개", Smoke: "연무", Haze: "실안개", Dust: "먼지",
  Fog: "짙은 안개", Sand: "모래바람", Clear: "맑음", Clouds: "구름",
};

const SKY_STATE_MAP: Record<string, string> = {
  "clear sky": "맑은 하늘", "few clouds": "구름 조금",
  "scattered clouds": "구름 낌", "broken clouds": "구름 많음",
  "overcast clouds": "흐림", "light rain": "가벼운 비",
  "moderate rain": "보통 비", "heavy intensity rain": "강한 비",
  "light snow": "가벼운 눈", snow: "눈", "heavy snow": "폭설",
  mist: "안개", fog: "짙은 안개", haze: "실안개", drizzle: "이슬비",
};

function toKoreanSkyState(desc: string) {
  return SKY_STATE_MAP[desc.toLowerCase()] ?? desc;
}

function toKoreanWeather(main: string, desc: string) {
  if (main === "Clear") return "맑은 날씨";
  if (main === "Clouds") return desc.includes("overcast") ? "흐린 날씨" : "구름 낀 날씨";
  if (main === "Rain") return `비 올 확률 ${desc.includes("heavy") ? "높음" : "보통"}`;
  return WEATHER_DESCRIPTIONS[main] ?? toKoreanSkyState(desc);
}

interface WeatherData {
  city: string; currentTemp: string; feelsLike: string;
  weather: string; skyState: string; humidity: string; windSpeed: string;
}

async function fetchWeather(city: string): Promise<WeatherData> {
  const apiKey = process.env.OPENWEATHERMAP_API_KEY;
  if (!apiKey) throw new Error("OPENWEATHERMAP_API_KEY not set");

  const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&appid=${apiKey}&units=metric&lang=en`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Weather API error: ${res.status}`);

  const data = await res.json() as {
    name: string;
    main: { temp: number; feels_like: number; humidity: number };
    weather: Array<{ main: string; description: string }>;
    wind: { speed: number };
  };
  const w = data.weather[0];
  return {
    city: data.name,
    currentTemp: `${Math.round(data.main.temp)}°C`,
    feelsLike: `${Math.round(data.main.feels_like)}°C`,
    weather: toKoreanWeather(w.main, w.description),
    skyState: toKoreanSkyState(w.description),
    humidity: `${data.main.humidity}%`,
    windSpeed: `${data.wind.speed}m/s`,
  };
}

// ─── AI Message ───────────────────────────────────────────────────────────────

type Tone = "lover" | "children" | "parents" | "business" | "friend" | "colleague";

const TONE_STYLE: Record<Tone, { label: string; voice: string; example: string }> = {
  lover:     { label: "연인",     voice: '달달한 반말/나긋한 존댓말. "자기야,"로 시작. ~~마무리.', example: '자기야, 오늘은 맑은 하늘을 보는 여유를 가져봐요~~\n그 하늘처럼 당신 하루도 환하길 바라요.\n오늘 하루도 응원하고 있어요~~' },
  children:  { label: "자녀",     voice: '포근한 부모 반말. "애기"표현. ~~마무리.',             example: '서울은 오늘 맑은 날이야.\n우리 애기도 이 하늘 느껴보길 바래~~\n엄마(아빠)는 언제나 네 편이야!' },
  parents:   { label: "부모님",   voice: '공경 존댓말. 건강 걱정. ~~마무리.',                  example: '오늘은 아주 맑은 날이네요.\n그래도 건강 조심하세요~~\n항상 부모님 생각하고 있어요!' },
  business:  { label: "비즈니스", voice: '간결 존댓말. 업무 덕담. ~~마무리.',                  example: '화창한 날입니다.\n오늘도 매사 잘 풀리시길 바랍니다~~\n활기찬 하루 되세요!' },
  friend:    { label: "친구",     voice: '편한 반말. 짧게 시작. ~~마무리.',                    example: '맑은 아침이야!\n오늘도 화창한 하루 보내~~\n파이팅!' },
  colleague: { label: "동료",     voice: '"좋은 아침입니다!"로 시작. 날씨 비유. ~~마무리.',     example: '좋은 아침입니다!\n날씨처럼 화창한 하루 되세요~~\n오늘도 함께 멋진 하루 만들어봐요!' },
};

const TONE_FALLBACKS: Record<Tone, [string, string, string]> = {
  lover:     ["자기야, 오늘도 좋은 하루 보내요~~", "당신 생각하며 하루를 시작해요.", "오늘도 사랑해요~~"],
  children:  ["오늘도 맑고 예쁜 날이야!", "우리 애기 오늘도 잘 해낼 거야~~", "엄마(아빠)는 늘 응원해!"],
  parents:   ["오늘도 좋은 날이네요.", "항상 건강 조심하세요~~", "부모님 생각 항상 하고 있어요!"],
  business:  ["좋은 아침입니다.", "오늘도 매사 잘 풀리시길 바랍니다~~", "활기찬 하루 되세요!"],
  friend:    ["좋은 아침이야!", "오늘도 화이팅~~", "넌 잘 해낼 거야!"],
  colleague: ["좋은 아침입니다!", "오늘도 즐거운 하루 되세요~~", "함께 멋진 하루 만들어봐요!"],
};

function ensureThreeLines(raw: string, tone?: Tone): string {
  const lines = raw.split("\n").map(l => l.replace(/^[\d]+[.)]\s*/, "").trim()).filter(Boolean);
  if (lines.length >= 3) return lines.join("\n");

  const sentenceMatches = lines.join(" ").match(/[^~!?。.]+(?:~~|!!|[!?。.])+/g) ?? [];
  const sentences = sentenceMatches.map(s => s.trim()).filter(Boolean);
  if (sentences.length >= 3) return sentences.join("\n");

  const fallbacks: [string, string, string] = tone ? TONE_FALLBACKS[tone] : ["오늘도 좋은 하루 되세요.", "행복하세요~~", "화이팅!"];
  const result = sentences.length > 0 ? [...sentences] : [...lines];
  const existing = new Set(result);
  let fi = 0;
  while (result.length < 3 && fi < fallbacks.length) {
    if (!existing.has(fallbacks[fi])) { result.push(fallbacks[fi]); existing.add(fallbacks[fi]); }
    fi++;
  }
  while (result.length < 3) result.push(fallbacks[result.length % 3]);
  return result.join("\n");
}

async function generateAiMessage(keyword: string, weather: WeatherData, tone?: Tone): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY not set");

  const toneInfo = tone ? TONE_STYLE[tone] : null;
  const weatherCtx = `날씨: ${weather.city}, ${weather.currentTemp}(체감 ${weather.feelsLike}), ${weather.weather}, 습도 ${weather.humidity}, 바람 ${weather.windSpeed}`;

  const prompt = toneInfo
    ? `[입력] 키워드: ${keyword} | 톤: ${toneInfo.label} | ${weatherCtx}\n\n[${toneInfo.label} 톤] 문체: ${toneInfo.voice}\n\n[참고 예시]\n${toneInfo.example}\n\n[지시] 위 예시와 동일한 형식으로 오늘의 날씨와 키워드를 반영해 정확히 3줄로 작성하세요. 줄 번호 없이 본문만:\n`
    : `[입력] 키워드: ${keyword} | ${weatherCtx}\n\n[지시] 따뜻한 한국어 안부 메시지를 정확히 3줄로 작성하세요. 각 줄 새 줄로 구분. 줄 번호 없이 본문만:\n`;

  const ai = new GoogleGenAI({ apiKey });
  const res = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: { maxOutputTokens: 600, temperature: 0.8 },
  });

  const raw = res.text?.trim();
  if (!raw) throw new Error("Empty Gemini response");
  return ensureThreeLines(raw, tone);
}

// ─── Telegram ─────────────────────────────────────────────────────────────────

async function sendTelegram(token: string, chatId: string, text: string): Promise<number> {
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
  const data = await res.json() as { ok: boolean; result?: { message_id: number }; description?: string };
  if (!data.ok) throw new Error(data.description ?? "Telegram send failed");
  return data.result!.message_id;
}

// ─── Pipeline ─────────────────────────────────────────────────────────────────

export async function runDispatchPipeline(triggeredBy: "scheduler" | "manual" = "scheduler") {
  logger.info({ triggeredBy }, "Dispatch pipeline started");

  // 1. Load settings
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

  // 2. Load recipients
  const recipients = await db.select().from(recipientsTable).where(
    // only active recipients
    (await import("drizzle-orm")).eq(recipientsTable.isActive, true)
  );

  if (recipients.length === 0) {
    logger.warn("No active recipients, skipping dispatch");
    await db.insert(dispatchLogsTable).values({
      status: "failed", failedStep: "send", keyword, city,
      messagePreview: null, recipientCount: 0, successCount: 0,
      errorMessage: "활성화된 수신자가 없습니다", triggeredBy,
    });
    return;
  }

  let weather: WeatherData | null = null;
  let message: string | null = null;
  let successCount = 0;

  // 3. Fetch weather
  try {
    weather = await fetchWeather(city);
    logger.info({ city, temp: weather.currentTemp }, "Weather fetched");
  } catch (err) {
    logger.error({ err }, "Weather fetch failed");
    await db.insert(dispatchLogsTable).values({
      status: "failed", failedStep: "weather", keyword, city,
      recipientCount: recipients.length, successCount: 0,
      errorMessage: err instanceof Error ? err.message : "날씨 조회 실패", triggeredBy,
    });
    return;
  }

  // 4. Generate message
  try {
    message = await generateAiMessage(keyword, weather);
    logger.info({ messageLength: message.length }, "AI message generated");
  } catch (err) {
    logger.error({ err }, "Message generation failed");
    await db.insert(dispatchLogsTable).values({
      status: "failed", failedStep: "message", keyword, city,
      messagePreview: null, recipientCount: recipients.length, successCount: 0,
      errorMessage: err instanceof Error ? err.message : "메시지 생성 실패", triggeredBy,
    });
    return;
  }

  // 5. Send Telegram messages
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    logger.error("TELEGRAM_BOT_TOKEN not set");
    await db.insert(dispatchLogsTable).values({
      status: "failed", failedStep: "send", keyword, city,
      messagePreview: message.slice(0, 80), recipientCount: recipients.length, successCount: 0,
      errorMessage: "TELEGRAM_BOT_TOKEN not set", triggeredBy,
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

  const status = successCount === recipients.length ? "success" : successCount > 0 ? "partial" : "failed";
  await db.insert(dispatchLogsTable).values({
    status, failedStep: status === "failed" ? "send" : null,
    keyword, city,
    messagePreview: message.slice(0, 80),
    recipientCount: recipients.length, successCount,
    errorMessage: lastError, triggeredBy,
  });

  logger.info({ status, successCount, total: recipients.length }, "Dispatch pipeline complete");
}

// ─── Cron Scheduler ───────────────────────────────────────────────────────────

let scheduledTask: cron.ScheduledTask | null = null;
let currentCronExpr = "";

export function startScheduler() {
  // Check and reload settings every minute, reschedule if changed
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
      if (cronExpr === currentCronExpr && scheduledTask) return; // no change

      if (scheduledTask) scheduledTask.stop();

      const tz = settings.timezone ?? "Asia/Seoul";
      scheduledTask = cron.schedule(cronExpr, async () => {
        try {
          await runDispatchPipeline("scheduler");
        } catch (err) {
          logger.error({ err }, "Scheduler pipeline error");
        }
      }, { timezone: tz });

      currentCronExpr = cronExpr;
      logger.info({ cronExpr, tz }, "Scheduler (re)scheduled");
    } catch (err) {
      logger.error({ err }, "Scheduler meta-cron error");
    }
  });

  logger.info("Meta-cron started (checks settings every minute)");
}
