// ─── Shared weather utilities ─────────────────────────────────────────────────
// Single source of truth used by both routes/weather.ts and scheduler.ts

export const WEATHER_DESCRIPTIONS: Record<string, string> = {
  Thunderstorm: "천둥번개",
  Drizzle: "이슬비",
  Rain: "비",
  Snow: "눈",
  Mist: "안개",
  Smoke: "연무",
  Haze: "실안개",
  Dust: "먼지",
  Fog: "짙은 안개",
  Sand: "모래바람",
  Ash: "화산재",
  Squall: "돌풍",
  Tornado: "토네이도",
  Clear: "맑음",
  Clouds: "구름",
};

export const SKY_STATE_MAP: Record<string, string> = {
  "clear sky": "맑은 하늘",
  "few clouds": "구름 조금",
  "scattered clouds": "구름 낌",
  "broken clouds": "구름 많음",
  "overcast clouds": "흐림",
  "light rain": "가벼운 비",
  "moderate rain": "보통 비",
  "heavy intensity rain": "강한 비",
  "very heavy rain": "매우 강한 비",
  "extreme rain": "폭우",
  "freezing rain": "어는 비",
  "light intensity shower rain": "가벼운 소나기",
  "shower rain": "소나기",
  "heavy intensity shower rain": "강한 소나기",
  "light snow": "가벼운 눈",
  snow: "눈",
  "heavy snow": "폭설",
  sleet: "진눈깨비",
  thunderstorm: "천둥번개",
  "thunderstorm with light rain": "약한 뇌우",
  "thunderstorm with rain": "뇌우",
  "thunderstorm with heavy rain": "강한 뇌우",
  mist: "안개",
  fog: "짙은 안개",
  haze: "실안개",
  drizzle: "이슬비",
};

export function toKoreanSkyState(description: string): string {
  const lower = description.toLowerCase();
  return SKY_STATE_MAP[lower] ?? description;
}

export function toKoreanWeather(main: string, description: string): string {
  if (main === "Clear") return "맑은 날씨";
  if (main === "Clouds")
    return description.includes("overcast") ? "흐린 날씨" : "구름 낀 날씨";
  if (main === "Rain")
    return `비 올 확률 ${description.includes("heavy") ? "높음" : "보통"}`;
  if (main === "Thunderstorm") return "천둥번개 예보";
  if (main === "Snow") return "눈 예보";
  return WEATHER_DESCRIPTIONS[main] ?? toKoreanSkyState(description);
}

export interface WeatherApiData {
  city: string;
  currentTemp: string;
  feelsLike: string;
  weather: string;
  skyState: string;
  humidity: string;
  windSpeed: string;
  icon?: string;
  fetchedAt: string;
}

/** Fetch and normalise weather data from OpenWeatherMap. */
export async function fetchWeatherData(city: string): Promise<WeatherApiData> {
  const apiKey = process.env.OPENWEATHERMAP_API_KEY;
  if (!apiKey) throw new Error("OPENWEATHERMAP_API_KEY not set");

  const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&appid=${apiKey}&units=metric&lang=en`;
  const response = await fetch(url);

  if (!response.ok) {
    if (response.status === 404)
      throw Object.assign(new Error(`'${city}' 도시를 찾을 수 없습니다`), { status: 400 });
    if (response.status === 401)
      throw Object.assign(new Error("API_KEY_NOT_ACTIVE"), { status: 503 });
    throw Object.assign(
      new Error("날씨 정보를 가져오지 못했습니다"),
      { status: 502 }
    );
  }

  const data = (await response.json()) as {
    name: string;
    main: { temp: number; feels_like: number; humidity: number };
    weather: Array<{ main: string; description: string; icon: string }>;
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
    icon: w.icon,
    fetchedAt: new Date().toISOString(),
  };
}
