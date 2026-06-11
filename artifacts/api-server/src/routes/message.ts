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

const TONE_GUIDE: Record<Tone, { label: string; style: string; example: string }> = {
  lover: {
    label: "연인",
    style: `- 달달하고 애정이 넘치는 톤으로 쓰세요. 설레고 따뜻한 감정을 담아요.
- 반말 또는 다정한 존댓말 사용 (예: "~해요", "~지?", "~야").
- 사랑스럽고 개인적인 표현 포함 (예: "당신 생각에", "보고 싶어", "오늘도 잘 부탁해").
- 이모지를 1~2개 자연스럽게 활용해도 좋아요.`,
    example: `키워드: 응원, 날씨: 맑음\n→ 오늘 날씨만큼 당신의 하루도 눈부시게 빛날 거예요. 언제나 응원하고 있어요 ☀️`,
  },
  children: {
    label: "자녀",
    style: `- 부모가 자녀에게 보내는 따뜻하고 포근한 톤으로 쓰세요.
- 자랑스럽고 사랑스럽다는 감정을 담아요.
- 격려와 응원, 그리고 걱정 어린 따뜻함이 묻어나야 해요.
- 쉬운 표현, 진심이 느껴지는 문체 사용.`,
    example: `키워드: 응원, 날씨: 비\n→ 비 오는 날이라 길 조심해야 해. 오늘도 열심히 하는 네가 정말 자랑스러워. 힘내렴 💛`,
  },
  parents: {
    label: "부모",
    style: `- 자녀가 부모님께 보내는 공경하고 감사한 톤으로 쓰세요.
- 효심과 감사함, 걱정하는 마음을 담아요.
- 정중하지만 따뜻하고 친근한 문체.
- "건강하세요", "보고 싶어요" 같은 표현 자연스럽게 포함.`,
    example: `키워드: 감사, 날씨: 흐림\n→ 흐린 날씨에 건강은 괜찮으신가요? 항상 감사한 마음 잊지 않고 있어요. 오늘도 건강하게 지내세요 🙏`,
  },
  business: {
    label: "비즈니스",
    style: `- 전문적이고 세련된 톤이지만 너무 딱딱하지 않게 쓰세요.
- 동기부여, 생산성, 성취를 강조하는 표현.
- 간결하고 임팩트 있게, 긍정적인 에너지 전달.
- 이모지는 생략하거나 최소화.`,
    example: `키워드: 도전, 날씨: 맑음\n→ 맑은 아침처럼 오늘도 명확한 목표와 함께 시작하세요. 작은 한 걸음이 큰 결과를 만듭니다.`,
  },
  friend: {
    label: "친구",
    style: `- 편하고 친근한 친구 사이의 톤으로 쓰세요.
- 장난기 있고 재치 있지만 진심이 담겨 있어야 해요.
- 반말 사용 가능 (예: "야", "~했어?", "~해봐").
- 유머와 따뜻함을 동시에 담아요.`,
    example: `키워드: 유머, 날씨: 비\n→ 야, 비 온다고 기분까지 축 처지면 안 되지! 오늘도 우리 파이팅이야 😄`,
  },
  colleague: {
    label: "동료",
    style: `- 직장 동료 사이의 프로페셔널하면서도 유쾌한 톤으로 쓰세요.
- 서로 응원하고 협력하는 느낌.
- 너무 격식 있지도 너무 편하지도 않은 중간 톤.
- 함께 일하는 동료애를 담아요.`,
    example: `키워드: 응원, 날씨: 맑음\n→ 날씨도 좋으니 오늘 업무도 술술 풀릴 것 같아요. 오늘도 같이 잘 해봐요 💪`,
  },
};

function buildPrompt(
  keyword: string,
  weather: WeatherInput | undefined,
  recipientName?: string,
  tone?: Tone
): string {
  const toneGuide = tone ? TONE_GUIDE[tone] : null;
  const recipientLine = recipientName
    ? `수신자 이름: ${recipientName}`
    : "";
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
${toneGuide.style}

[톤앤매너 예시]
${toneGuide.example}`
    : `[톤앤매너 가이드]
- 따뜻하고 자연스러운 안부 메시지
- 누구에게나 무난하게 전달될 수 있는 보편적인 톤`;

  return `당신은 매일 아침 따뜻한 안부 메시지를 작성하는 전문가입니다.
아래 정보를 바탕으로 자연스럽고 감성적인 한국어 안부 메시지 1개를 작성하세요.

[입력 정보]
메시지 키워드: ${keyword}
${toneLine}
${recipientLine}
${weatherContext}

[공통 작성 규칙]
1. 2~4문장으로 구성하세요. 너무 길지 않게.
2. 오늘의 날씨를 자연스럽게 녹여내세요.
3. 키워드의 감성을 살리세요:
   - "응원" → 격려, 화이팅, 힘내세요
   - "유머" → 재치 있고 가볍게, 웃음 포인트 포함
   - "비즈니스" → 동기부여, 생산성
   - "감사" → 감사함, 소중함, 따뜻한 마음
   - "명상" → 평온, 마음의 여유
   - "도전" → 새로운 시작, 가능성
   - "따뜻함" → 포근함, 일상의 소중함
   - "위트" → 영리하고 날카로운 한 줄
   - 그 외 → 해당 감성에 맞게
4. "안녕하세요", "오늘도" 같은 틀에 박힌 시작 문구는 피하고 신선하게 시작하세요.
5. 메시지 본문만 출력하고, 설명이나 따옴표는 붙이지 마세요.

${toneSection}

이제 위 가이드를 정확히 따라 메시지를 작성하세요:`;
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
