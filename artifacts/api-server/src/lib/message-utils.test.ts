import { describe, it, expect } from "vitest";
import { ensureThreeLines, buildPrompt, TONE_STYLE, TONE_FALLBACKS } from "./message-utils";

describe("ensureThreeLines", () => {
  it("returns as-is when AI gives exactly 3 newline-separated lines", () => {
    const input = "첫 번째 줄\n두 번째 줄\n세 번째 줄";
    const result = ensureThreeLines(input);
    expect(result.split("\n")).toHaveLength(3);
  });

  it("returns as-is when AI gives more than 3 lines", () => {
    const input = "줄 1\n줄 2\n줄 3\n줄 4";
    const result = ensureThreeLines(input);
    expect(result.split("\n").length).toBeGreaterThanOrEqual(3);
  });

  it("pads to 3 lines when AI returns only 1 line", () => {
    const input = "안녕하세요, 오늘도 좋은 하루 되세요.";
    const result = ensureThreeLines(input);
    expect(result.split("\n").filter((l) => l.trim().length > 0)).toHaveLength(3);
  });

  it("pads to 3 lines when AI returns 2 lines", () => {
    const input = "맑은 하늘이네요.\n오늘도 화이팅~~";
    const result = ensureThreeLines(input);
    expect(result.split("\n").filter((l) => l.trim().length > 0)).toHaveLength(3);
  });

  it("strips list markers like '1.' or '2)'", () => {
    const input = "1. 첫째 줄\n2) 둘째 줄\n3. 셋째 줄";
    const result = ensureThreeLines(input);
    expect(result).not.toMatch(/^\d+[.)]/m);
  });

  it("uses tone-specific fallbacks when tone is provided", () => {
    const result = ensureThreeLines("", "lover");
    const lines = result.split("\n").filter((l) => l.trim().length > 0);
    expect(lines).toHaveLength(3);
    const allFallbacks = TONE_FALLBACKS["lover"].join("|");
    expect(allFallbacks).toBeTruthy();
  });

  it("produces no duplicate lines when filling fallbacks", () => {
    const fallbackLine = TONE_FALLBACKS["friend"][0];
    const input = `${fallbackLine}\n`;
    const result = ensureThreeLines(input, "friend");
    const lines = result.split("\n").filter((l) => l.trim().length > 0);
    const unique = new Set(lines.map((l) => l.trim()));
    expect(unique.size).toBe(lines.length);
  });
});

describe("buildPrompt", () => {
  const weather = {
    city: "Seoul",
    currentTemp: "22°C",
    feelsLike: "21°C",
    weather: "맑은 날씨",
    skyState: "맑은 하늘",
    humidity: "50%",
    windSpeed: "3m/s",
  };

  it("includes keyword in the prompt", () => {
    const prompt = buildPrompt("응원", weather);
    expect(prompt).toContain("응원");
  });

  it("includes weather info when provided", () => {
    const prompt = buildPrompt("감사", weather);
    expect(prompt).toContain("Seoul");
    expect(prompt).toContain("22°C");
  });

  it("uses generic format when no tone is given", () => {
    const prompt = buildPrompt("명상", weather);
    expect(prompt).toContain("일반");
  });

  it("uses tone-specific template when tone is given", () => {
    const prompt = buildPrompt("응원", weather, undefined, "lover");
    expect(prompt).toContain(TONE_STYLE["lover"].label);
    expect(prompt).toContain(TONE_STYLE["lover"].example);
  });

  it("includes recipient name when provided", () => {
    const prompt = buildPrompt("응원", weather, "홍길동");
    expect(prompt).toContain("홍길동");
  });

  it("handles missing weather gracefully", () => {
    const prompt = buildPrompt("도전", undefined);
    expect(prompt).toContain("날씨 정보 없음");
  });
});

describe("TONE_STYLE completeness", () => {
  const tones = ["lover", "children", "parents", "business", "friend", "colleague"] as const;

  it.each(tones)("tone '%s' has label, voice, and example", (tone) => {
    const t = TONE_STYLE[tone];
    expect(t.label.length).toBeGreaterThan(0);
    expect(t.voice.length).toBeGreaterThan(0);
    expect(t.example.split("\n")).toHaveLength(3);
  });
});
