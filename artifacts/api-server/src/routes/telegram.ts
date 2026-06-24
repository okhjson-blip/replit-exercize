import { Router } from "express";
import { SendTelegramMessageBody } from "@workspace/api-zod";

const router = Router();
const TELEGRAM_API = "https://api.telegram.org";

async function callTelegramApi(token: string, method: string, body?: object) {
  const url = `${TELEGRAM_API}/bot${token}/${method}`;
  const res = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json()) as { ok: boolean; result?: unknown; description?: string; error_code?: number };
  if (!data.ok) {
    const err = new Error(data.description ?? "Telegram API error");
    (err as NodeJS.ErrnoException).code = String(data.error_code ?? "UNKNOWN");
    throw err;
  }
  return data.result;
}

router.get("/telegram/lookup", async (req, res) => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    res.status(503).json({ error: "텔레그램 봇 토큰이 설정되지 않았습니다" });
    return;
  }

  try {
    const [me, updatesRaw] = await Promise.all([
      callTelegramApi(token, "getMe") as Promise<{ first_name: string; username: string }>,
      callTelegramApi(token, "getUpdates?limit=100&allowed_updates=[\"message\"]") as Promise<
        Array<{
          message?: {
            from?: {
              id: number;
              first_name: string;
              last_name?: string;
              username?: string;
              is_bot?: boolean;
            };
            chat: { id: number };
          };
        }>
      >,
    ]);

    // Deduplicate by chatId, keep newest occurrence
    const seen = new Map<string, { chatId: string; firstName: string; lastName: string | null; username: string | null }>();
    for (const update of updatesRaw) {
      const from = update.message?.from;
      const chat = update.message?.chat;
      if (!from || !chat || from.is_bot) continue;
      const chatId = String(chat.id);
      seen.set(chatId, {
        chatId,
        firstName: from.first_name,
        lastName: from.last_name ?? null,
        username: from.username ?? null,
      });
    }

    req.log.info({ count: seen.size }, "Telegram lookup completed");
    res.json({
      chats: Array.from(seen.values()),
      botUsername: (me as { username?: string }).username ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "Telegram lookup failed");
    res.status(502).json({ error: "텔레그램 업데이트 조회 실패" });
  }
});

router.get("/telegram/status", async (req, res) => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    res.json({ configured: false, botName: null, botUsername: null });
    return;
  }
  try {
    const me = (await callTelegramApi(token, "getMe")) as { first_name: string; username: string };
    res.json({ configured: true, botName: me.first_name, botUsername: me.username });
  } catch (err) {
    req.log.error({ err }, "Telegram getMe failed");
    res.json({ configured: false, botName: null, botUsername: null });
  }
});

router.post("/telegram/send", async (req, res) => {
  const parsed = SendTelegramMessageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "잘못된 요청입니다", details: parsed.error.issues });
    return;
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    req.log.error("TELEGRAM_BOT_TOKEN is not set");
    res.status(503).json({ error: "텔레그램 봇 토큰이 설정되지 않았습니다", code: "TOKEN_NOT_SET" });
    return;
  }

  const { message, chatId, recipientName } = parsed.data;

  try {
    const result = (await callTelegramApi(token, "sendMessage", {
      chat_id: chatId,
      text: message,
      parse_mode: "HTML",
    })) as { message_id: number };

    req.log.info({ chatId, recipientName, messageId: result.message_id }, "Telegram message sent");
    res.json({
      success: true,
      messageId: result.message_id,
      sentAt: new Date().toISOString(),
      chatId,
      recipientName: recipientName ?? null,
    });
  } catch (err) {
    req.log.error({ err, chatId }, "Telegram send failed");
    const message_err = err instanceof Error ? err.message : "발송 실패";
    res.status(502).json({ error: `텔레그램 발송 실패: ${message_err}`, code: "SEND_FAILED" });
  }
});

export default router;
