import { Router } from "express";
import { GoogleGenAI } from "@google/genai";
import { GenerateMessageBody } from "@workspace/api-zod";

const router = Router();

type WeatherInput = {
  city: string;
  currentTemp: string;
  feelsLike: string;
  weather: string;
  skyState: string;
  humidity: string;
  windSpeed: string;
};

function buildPrompt(keyword: string, weather: WeatherInput | undefined, recipientName?: string): string {
  const recipient = recipientName ? `수신자 이름: ${recipientName}` : "";

  const weatherContext = weather
    ? `오늘의 날씨 정보:
- 도시: ${weather.city}
- 현재 기온: ${weather.currentTemp} (체감 ${weather.feelsLike})
- 날씨 상태: ${weather.weather}
- 하늘 상태: ${weather.skyState}
- 습도: ${weather.humidity}
- 바람: ${weather.windSpeed}`
    : "날씨 정보 없음";

  return `당신은 매일 아침 따뜻한 안부 메시지를 작성하는 전문가입니다.
아래 정보를 바탕으로 자연스럽고 감성적인 한국어 안부 메시지 1개를 작성하세요.

[입력 정보]
메시지 키워드: ${keyword}
${weatherContext}
${recipient}

[작성 규칙]
1. 2~4문장으로 구성하세요. 너무 길지 않게.
2. 오늘의 날씨를 자연스럽게 녹여내세요. 날씨가 좋으면 기분 좋게, 비/흐림이면 따뜻하게, 더우면 시원하게.
3. 키워드의 감성을 살리세요:
   - "응원" → 격려, 화이팅, 힘내세요
   - "유머" → 재치 있고 가볍게, 웃음 포인트 포함
   - "비즈니스" → 동기부여, 생산성, 오늘도 멋진 하루
   - "감사" → 감사함, 소중함, 따뜻한 마음
   - "명상" → 평온, 마음의 여유, 호흡
   - "도전" → 새로운 시작, 가능성, 도전
   - "따뜻함" → 포근함, 일상의 소중함
   - "위트" → 영리하고 날카로운 한 줄, 센스 있게
   - 그 외 키워드 → 해당 감성에 맞게
4. ${recipientName ? `${recipientName}에게 보내는 메시지처럼` : "누군가에게 보내는 메시지처럼"} 개인적이고 진심이 느껴지게 쓰세요.
5. 이모지는 1~2개 이내로 자연스럽게 사용하거나 생략하세요.
6. "안녕하세요", "오늘도" 같은 틀에 박힌 시작 문구는 피하고 신선하게 시작하세요.
7. 메시지 본문만 출력하고, 설명이나 따옴표는 붙이지 마세요.

[예시]
키워드: 응원, 날씨: 비
→ 비가 와서 출근길이 축축하지만, 마음만은 뽀송한 하루 되세요! 오늘도 당신이라면 충분히 해낼 수 있어요. 화이팅! ☀️

키워드: 유머, 날씨: 맑음
→ 날씨가 이렇게 좋은데 기분까지 좋으면 회사에서 의심받을 수 있어요. 적당히 찡그린 척하며 즐거운 하루 보내세요 😄

이제 작성하세요:`;
}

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

  const { keyword, weather, recipientName } = parsed.data;
  const prompt = buildPrompt(keyword, weather, recipientName);

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { maxOutputTokens: 512, temperature: 0.9 },
    });

    const message = response.text?.trim();
    if (!message) {
      req.log.error("Empty response from Gemini");
      res.status(502).json({ error: "AI 메시지 생성에 실패했습니다" });
      return;
    }

    res.json({
      message,
      keyword,
      generatedAt: new Date().toISOString(),
      weatherUsed: !!weather,
    });
  } catch (err) {
    req.log.error({ err }, "Gemini API error");
    res.status(502).json({ error: "AI 메시지 생성 중 오류가 발생했습니다" });
  }
});

export default router;
