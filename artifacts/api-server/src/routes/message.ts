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

// Each tone has 3 dedicated fallback lines (used only when AI returns fewer than 3)
const TONE_FALLBACKS: Record<Tone, [string, string, string]> = {
  lover: [
    "자기야, 오늘은 맑은 하늘을 보는 여유를 가져봐요~~",
    "이런 날씨에 당신 손 잡고 산책하고 싶어요~~",
    "오늘 하루도 사랑하고 있어요~~",
  ],
  children: [
    "오늘은 정말 맑고 예쁜 날이야!",
    "우리 애기도 이 맑은 하늘 느껴보길 바래~~",
    "엄마(아빠)는 언제나 네 편이야, 오늘도 힘내렴!",
  ],
  parents: [
    "오늘은 맑고 따뜻한 날이네요.",
    "그래도 일교차가 있으니 건강 조심하세요~~",
    "항상 부모님 생각하고 있어요, 오늘도 편안한 하루 되세요!",
  ],
  business: [
    "화창한 아침입니다.",
    "오늘도 매사 잘 풀리시길 바랍니다~~",
    "활기차고 성과 가득한 하루 되세요!",
  ],
  friend: [
    "맑은 아침이야!",
    "오늘도 이 날씨처럼 화창한 하루 보내~~",
    "넌 늘 잘 해낼 거야, 파이팅!",
  ],
  colleague: [
    "좋은 아침입니다!",
    "날씨처럼 화창하고 기분 좋은 하루 되세요~~",
    "오늘도 함께 멋진 하루 만들어봐요!",
  ],
};

const GENERIC_FALLBACKS: [string, string, string] = [
  "오늘 날씨가 참 좋네요.",
  "이런 날씨처럼 기분 좋은 하루 보내세요~~",
  "오늘도 좋은 하루 되세요!",
];

const TONE_STYLE: Record<Tone, { label: string; voice: string; example: string }> = {
  lover: {
    label: "연인",
    voice: `달달하고 애정 넘치는 반말/나긋한 존댓말. "자기야,"로 시작. 문장 끝에 ~~ 사용.`,
    example: `자기야, 오늘은 맑은 하늘을 보는 여유를 가져봐요~~
그 맑은 하늘처럼 당신 마음도 가볍고 환한 하루이길 바라요.
오늘 하루도 당신 생각 하면서 보낼게요~~`,
  },
  children: {
    label: "자녀",
    voice: `포근한 부모의 반말. "[도시]는 오늘 ~한 날이야,"로 시작. "애기"/"아이" 표현. ~~ 사용.`,
    example: `서울은 오늘 맑은 하늘을 볼 수 있는 날이야.
우리 애기도 이 맑은 하늘을 느껴보길 바래~~
엄마(아빠)는 언제나 네 편이야, 오늘도 힘내렴!`,
  },
  parents: {
    label: "부모님",
    voice: `공경하는 존댓말. "오늘은 ~한 날이네요,"로 시작. 건강 걱정 포함. ~~ 사용.`,
    example: `오늘은 아주 맑은 날이네요.
그래도 일교차가 있으니 건강 조심하세요~~
항상 부모님 생각하고 있어요, 오늘도 편안한 하루 되세요!`,
  },
  business: {
    label: "비즈니스",
    voice: `간결한 존댓말. 날씨 첫 문장 짧게. 업무 덕담. ~~ 사용.`,
    example: `화창한 날입니다.
오늘도 매사 잘 풀리시길 바랍니다~~
활기차고 성과 가득한 하루 되세요!`,
  },
  friend: {
    label: "친구",
    voice: `편한 반말. "맑은 아침이야!" 처럼 짧게 시작. 재치 있고 따뜻하게. ~~ 사용.`,
    example: `맑은 아침이야!
오늘도 이 날씨처럼 화창한 하루 보내~~
넌 늘 잘 해낼 거야, 파이팅!`,
  },
  colleague: {
    label: "동료",
    voice: `유쾌한 존댓말. "좋은 아침입니다!"로 시작. 날씨 비유 활용. ~~ 사용.`,
    example: `좋은 아침입니다!
날씨처럼 화창하고 기분 좋은 하루 되세요~~
오늘도 함께 멋진 하루 만들어봐요!`,
  },
};

function ensureThreeLines(raw: string, tone?: Tone): string {
  // 1. Try splitting by explicit newlines first
  let lines = raw
    .split("\n")
    .map((l) => l.replace(/^[\d]+[.)]\s*/, "").trim()) // strip leading "1." "2." etc
    .filter((l) => l.length > 0);

  if (lines.length >= 3) return lines.slice(0, lines.length).join("\n");

  // 2. Try splitting by sentence-ending punctuation
  const joined = lines.join(" ");
  const sentenceRegex = /[^!?。.~]+(?:~~|!!|[!?。.])+/g;
  const matches = joined.match(sentenceRegex) ?? [];
  const sentences = matches.map((s) => s.trim()).filter((s) => s.length > 0);

  if (sentences.length >= 3) return sentences.join("\n");

  // 3. Fill with tone-specific fallbacks (no duplicate lines)
  const fallbacks = tone ? TONE_FALLBACKS[tone] : GENERIC_FALLBACKS;
  const result = sentences.length > 0 ? [...sentences] : [...lines];

  // Avoid duplicating lines that already exist
  const existing = new Set(result.map((l) => l.trim()));
  let fbIdx = 0;

  while (result.length < 3 && fbIdx < fallbacks.length) {
    const fb = fallbacks[fbIdx];
    if (!existing.has(fb.trim())) {
      result.push(fb);
      existing.add(fb.trim());
    }
    fbIdx++;
  }

  // Edge case: all fallbacks were already in result
  while (result.length < 3) {
    result.push(fallbacks[result.length % fallbacks.length]);
  }

  return result.join("\n");
}

function buildPrompt(
  keyword: string,
  weather: WeatherInput | undefined,
  recipientName?: string,
  tone?: Tone
): string {
  const toneInfo = tone ? TONE_STYLE[tone] : null;
  const recipientLine = recipientName ? `수신자 이름: ${recipientName}` : "";
  const toneLine = toneInfo ? `관계/톤앤매너: ${toneInfo.label}` : "관계/톤앤매너: 일반";

  const weatherContext = weather
    ? `날씨: ${weather.city}, ${weather.currentTemp}(체감 ${weather.feelsLike}), ${weather.weather}, 습도 ${weather.humidity}, 바람 ${weather.windSpeed}`
    : "날씨 정보 없음";

  const keywordGuide = `키워드 "${keyword}"의 감성:
- 응원 → 격려, 화이팅  /  유머 → 재치, 웃음  /  감사 → 따뜻한 마음
- 명상 → 평온  /  도전 → 가능성  /  따뜻함 → 포근함  /  그 외 → 해당 감성`;

  if (!toneInfo) {
    return `[입력] 키워드: ${keyword} | ${toneLine} | ${recipientLine} | ${weatherContext}

${keywordGuide}

[지시] 아래 형식으로 정확히 3줄을 각각 새 줄에 작성하세요:
(날씨 관련 문장)
(감성/응원 문장)
(따뜻한 마무리)

규칙: 줄 번호 없이 메시지 본문만. 각 줄은 반드시 새 줄(엔터)로 구분. "안녕하세요" 금지.
지금 바로 3줄 작성:`;
  }

  return `[입력] 키워드: ${keyword} | 톤: ${toneInfo.label} | ${recipientLine} | ${weatherContext}

${keywordGuide}

[${toneInfo.label} 톤] 문체: ${toneInfo.voice}

[참고 예시 - 이 형식과 스타일을 따르세요]
${toneInfo.example}

[지시] 위 예시와 동일한 형식으로, 오늘의 날씨와 키워드를 반영해 새로운 메시지를 정확히 3줄로 작성하세요.
각 줄은 반드시 새 줄(엔터)로 구분하고, 줄 번호 없이 메시지 본문만 출력하세요.
지금 바로 3줄 작성:`;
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
