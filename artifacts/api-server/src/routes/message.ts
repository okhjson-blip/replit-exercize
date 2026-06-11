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

type Tone = "lover" | "children" | "parents" | "business" | "friend" | "colleague";

const TONE_GUIDE: Record<
  Tone,
  { label: string; opener: string; style: string; example: string }
> = {
  lover: {
    label: "연인",
    opener: `"자기야," 또는 "오늘도," 처럼 다정하게 시작`,
    style: `- "자기야" 또는 수신자 이름으로 자연스럽게 시작하세요.
- 달달하고 애정 넘치는 반말 또는 나긋한 존댓말 사용 (예: "~해요~~", "~봐요~~", "~야~~").
- 날씨와 함께 상대방을 걱정하거나 함께하고 싶은 마음을 담아요.
- 문장 끝에 "~~" 을 자연스럽게 붙여 따뜻하고 나른한 감성을 살려요.
- 이모지는 없거나 하나만 쓰세요.`,
    example: `자기야, 오늘은 맑은 하늘을 보는 여유를 가져봐요~~
그 맑은 하늘처럼 당신 마음도 가볍고 환한 하루이길 바라요.
오늘 하루도 당신 생각 하면서 보낼게요~~`,
  },
  children: {
    label: "자녀",
    opener: `도시명 또는 날씨 상황으로 시작, "애기야" / "우리 아이" 표현 활용`,
    style: `- 날씨 정보를 자연스럽게 첫 문장에 녹이세요.
- 부모가 자녀에게 보내는 포근하고 사랑스러운 반말 톤.
- "애기", "우리 아이", 또는 수신자 이름을 자연스럽게 넣어요.
- 아이도 이 날씨를 느껴보길 바라는 마음, 응원과 격려를 담아요.
- "~~" 로 마무리해 부드럽고 따뜻하게.`,
    example: `서울은 오늘 맑은 하늘을 볼 수 있는 날이야.
애기도 이 맑은 하늘을 느껴보길 바래~~
엄마(아빠)는 언제나 네 편이야, 오늘도 힘내렴!`,
  },
  parents: {
    label: "부모님",
    opener: `"오늘은 ~한 날이네요" 처럼 날씨를 자연스럽게 언급하며 시작`,
    style: `- 자녀가 부모님께 보내는 정중하고 따뜻한 존댓말.
- 날씨 변화에 맞춰 건강을 걱정하는 표현 포함.
- "그래도 건강 조심하세요~~" 처럼 걱정과 사랑이 담긴 문장.
- 따뜻하고 효심 있는 마무리.
- "~~" 로 마무리해 부드러운 감성 유지.`,
    example: `오늘은 아주 맑은 날이네요.
그래도 일교차가 있으니 건강 조심하세요~~
항상 부모님 생각하고 있어요, 오늘도 편안한 하루 되세요!`,
  },
  business: {
    label: "비즈니스",
    opener: `날씨를 언급한 짧은 첫 문장, 이어서 업무 관련 덕담`,
    style: `- 간결하고 세련된 존댓말, 너무 딱딱하지 않게.
- 날씨를 첫 문장에서 언급하고, 오늘 업무/성과에 대한 긍정적인 바람 전달.
- "오늘도 매사 잘 풀리시길 바랍니다~~" 처럼 깔끔하고 따뜻한 마무리.
- 동기부여, 생산성, 좋은 성과를 바라는 표현.
- 이모지 없거나 최소화.`,
    example: `화창한 날입니다.
오늘도 매사 잘 풀리시길 바랍니다~~
활기차고 성과 가득한 하루 되세요!`,
  },
  friend: {
    label: "친구",
    opener: `"맑은 아침이야," 처럼 짧고 툭 던지는 친근한 시작`,
    style: `- 편하고 직접적인 반말.
- 날씨를 첫 문장에 짧게 언급하고, 바로 친구를 응원하는 말로 이어가요.
- "오늘도 화창한 하루 보내~~" 처럼 가볍고 따뜻하게 마무리.
- 재치 있거나 장난기 살짝 포함해도 좋아요.
- "~~" 로 마무리.`,
    example: `맑은 아침이야!
오늘도 이 날씨처럼 화창한 하루 보내~~
넌 늘 잘 해낼 거라 믿어, 파이팅!`,
  },
  colleague: {
    label: "동료",
    opener: `"좋은 아침입니다." 처럼 인사로 시작`,
    style: `- "좋은 아침입니다." 로 시작해 날씨를 비유로 활용.
- 날씨처럼 화창한 하루가 되길 바라는 따뜻한 덕담.
- 프로페셔널하면서도 유쾌하고 따뜻한 존댓말.
- "날씨처럼 화창한 하루 보내세요~~" 처럼 자연스러운 비유.
- 서로 응원하는 팀워크 느낌 마무리.`,
    example: `좋은 아침입니다.
날씨처럼 화창하고 기분 좋은 하루 보내세요~~
오늘도 함께 멋진 하루 만들어봐요!`,
  },
};

function buildPrompt(
  keyword: string,
  weather: WeatherInput | undefined,
  recipientName?: string,
  tone?: Tone
): string {
  const toneGuide = tone ? TONE_GUIDE[tone] : null;
  const recipientLine = recipientName ? `수신자 이름: ${recipientName}` : "";
  const toneLine = toneGuide
    ? `관계/톤앤매너: ${toneGuide.label}`
    : "관계/톤앤매너: 일반 (따뜻하고 자연스러운 안부)";

  const weatherContext = weather
    ? `오늘의 날씨 정보:
- 도시: ${weather.city}
- 현재 기온: ${weather.currentTemp} (체감 ${weather.feelsLike})
- 날씨 상태: ${weather.weather}
- 하늘 상태: ${weather.skyState}
- 습도: ${weather.humidity}
- 바람: ${weather.windSpeed}`
    : "날씨 정보 없음";

  const toneSection = toneGuide
    ? `[톤앤매너 가이드 - ${toneGuide.label}]
첫 문장 시작 방식: ${toneGuide.opener}

작성 규칙:
${toneGuide.style}

참고 예시 (이 스타일을 따르되, 오늘의 날씨와 키워드를 반영해 새롭게 작성):
---
${toneGuide.example}
---`
    : `[톤앤매너 가이드 - 일반]
- 따뜻하고 자연스러운 안부 메시지
- 누구에게나 무난하게 전달될 수 있는 보편적인 톤
- 정중하면서도 친근한 존댓말`;

  return `당신은 매일 아침 따뜻한 안부 메시지를 작성하는 전문 카피라이터입니다.
아래 정보를 바탕으로 자연스러운 한국어 안부 메시지를 작성하세요.

[입력 정보]
메시지 키워드: ${keyword}
${toneLine}
${recipientLine}
${weatherContext}

[공통 작성 규칙]
1. 반드시 최소 3줄(3문장 이상)로 작성하세요. 너무 짧으면 안 됩니다.
2. 오늘의 날씨를 첫 문장이나 두 번째 문장에 자연스럽게 녹여내세요.
3. 키워드의 감성을 살리세요:
   - "응원" → 격려, 화이팅, 힘내요
   - "유머" → 재치 있고 가볍게, 웃음 포인트
   - "감사" → 감사함, 소중함, 따뜻한 마음
   - "명상" → 평온, 마음의 여유
   - "도전" → 새로운 시작, 가능성
   - "따뜻함" → 포근함, 일상의 소중함
   - 그 외 → 해당 감성에 맞게
4. "안녕하세요", "오늘도 좋은 하루" 같은 너무 뻔한 표현은 피하세요.
5. 문장마다 줄바꿈(\n)으로 구분하세요.
6. 메시지 본문만 출력하고, 설명·제목·따옴표는 붙이지 마세요.

${toneSection}

이제 위 가이드를 정확히 따라 최소 3줄짜리 메시지를 작성하세요:`;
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

  const { keyword, weather, recipientName, tone } = parsed.data;
  const prompt = buildPrompt(keyword, weather, recipientName, tone as Tone | undefined);

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { maxOutputTokens: 512, temperature: 0.85 },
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
