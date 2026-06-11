import { Router } from "express";

const router = Router();

const KEYWORD_PRESETS = [
  { id: 1, label: "응원", description: "따뜻한 응원과 격려의 메시지" },
  { id: 2, label: "유머", description: "유쾌하고 재치 있는 메시지" },
  { id: 3, label: "비즈니스", description: "동기부여와 생산성 관련 메시지" },
  { id: 4, label: "감사", description: "감사와 긍정적인 마음을 전하는 메시지" },
  { id: 5, label: "명상", description: "마음의 평화와 정서적 안정 메시지" },
  { id: 6, label: "도전", description: "새로운 도전과 성장을 격려하는 메시지" },
  { id: 7, label: "따뜻함", description: "따뜻하고 포근한 일상 메시지" },
  { id: 8, label: "위트", description: "영리하고 날카로운 위트 있는 메시지" },
];

router.get("/keywords", (_req, res) => {
  res.json(KEYWORD_PRESETS);
});

export default router;
