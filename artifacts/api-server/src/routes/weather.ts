import { Router } from "express";
import { fetchWeatherData } from "../lib/weather-utils";

const router = Router();

router.get("/weather", async (req, res) => {
  const city = (req.query.city as string) || "Seoul";

  if (!city || city.trim().length === 0) {
    res.status(400).json({ error: "city 파라미터가 필요합니다" });
    return;
  }

  try {
    const result = await fetchWeatherData(city);
    res.json(result);
  } catch (err) {
    const e = err as { status?: number; message?: string };
    if (e.status === 400) {
      res.status(400).json({ error: e.message });
      return;
    }
    if (e.status === 503) {
      req.log.warn("OpenWeatherMap API key not yet activated or invalid");
      res.status(503).json({
        error: "API_KEY_NOT_ACTIVE",
        message: "API 키가 아직 활성화되지 않았습니다. 신규 키는 최대 2시간 후 사용 가능합니다.",
      });
      return;
    }
    req.log.error({ err }, "Failed to fetch weather");
    res.status(502).json({ error: "날씨 정보를 가져오는 중 오류가 발생했습니다" });
  }
});

export default router;
