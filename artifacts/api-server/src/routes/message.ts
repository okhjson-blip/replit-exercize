import { Router } from "express";
import { GoogleGenAI } from "@google/genai";
import { GenerateMessageBody } from "@workspace/api-zod";
import { buildPrompt, ensureThreeLines, type Tone } from "../lib/message-utils";

const router = Router();

router.post("/message/generate", async (req, res) => {
  const parsed = GenerateMessageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "잘못된 요청입니다", details: parsed.error.issues });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    req.log.error("GEMINI_API_KEY is not set");
    res.status(503).json({ error: "AI 서비스 키가 설정되지 않았습니다" });
    return;
  }

  const { keyword, weather, recipientName, tone } = parsed.data;
  const prompt = buildPrompt(keyword, weather, recipientName, tone as Tone | undefined);

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { maxOutputTokens: 600, temperature: 0.8 },
    });

    const raw = response.text?.trim();
    if (!raw) {
      req.log.error("Empty response from Gemini");
      res.status(502).json({ error: "AI 메시지 생성에 실패했습니다" });
      return;
    }

    const message = ensureThreeLines(raw, tone as Tone | undefined);
    const lineCount = message.split("\n").filter((l) => l.trim().length > 0).length;
    req.log.info({ tone, lineCount }, "Message generated");

    res.json({
      message,
      keyword,
      tone: tone ?? null,
      generatedAt: new Date().toISOString(),
      weatherUsed: !!weather,
    });
  } catch (err) {
    req.log.error({ err }, "Gemini API error");
    res.status(502).json({ error: "AI 메시지 생성 중 오류가 발생했습니다" });
  }
});

export default router;
