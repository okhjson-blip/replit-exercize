# 모닝 텔레그램 자동발송

매일 아침 날씨·AI 메시지를 자동으로 텔레그램 수신자에게 발송하는 PWA 모바일 웹앱.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — API 서버 실행 (port 5000)
- `pnpm --filter @workspace/api-server run test` — 유닛 테스트 실행
- `pnpm run typecheck` — 전체 타입 검사
- `pnpm run build` — 빌드
- `pnpm --filter @workspace/api-spec run codegen` — OpenAPI → Zod/React Query 훅 재생성
- `pnpm --filter @workspace/db run push` — DB 스키마 push (dev only)

## Required Env Secrets

| 키 | 필수 | 설명 |
|---|---|---|
| `DATABASE_URL` | ✅ | PostgreSQL 연결 문자열 |
| `GEMINI_API_KEY` | ✅ | Google Gemini AI |
| `OPENWEATHERMAP_API_KEY` | ✅ | 날씨 API |
| `TELEGRAM_BOT_TOKEN` | ✅ | 텔레그램 봇 토큰 |
| `SESSION_SECRET` | ✅ | 세션 서명 키 |

서버 시작 시 `DATABASE_URL`, `GEMINI_API_KEY`, `OPENWEATHERMAP_API_KEY` 미설정이면 즉시 종료.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 + Pino logging
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- AI: Google Gemini 2.5 Flash
- 날씨: OpenWeatherMap API
- 발송: Telegram Bot API
- API codegen: Orval (OpenAPI 3.1 spec → React Query hooks + Zod)
- Frontend: React + Vite (모바일 최적화 PWA)
- Scheduler: node-cron (meta-cron 패턴)
- Tests: Vitest

## Where things live

```
artifacts/
  api-server/
    src/
      lib/
        logger.ts          — Pino 싱글톤
        message-utils.ts   — Tone 상수·ensureThreeLines·buildPrompt (공유)
        weather-utils.ts   — 날씨 매핑·fetchWeatherData (공유)
      routes/
        settings.ts        — GET/PUT /api/settings
        recipients.ts      — CRUD /api/recipients
        weather.ts         — GET /api/weather
        message.ts         — POST /api/message/generate
        logs.ts            — GET/DELETE/POST /api/logs
      scheduler.ts         — node-cron 스케줄러 + runDispatchPipeline
      index.ts             — 서버 진입점 + 환경변수 검증
  telegram-bot-ui/
    src/
      pages/Home.tsx       — 메인 설정 UI (탭: 설정·수신자·테스트·로그)
lib/
  db/src/schema/           — Drizzle 스키마 (settings, recipients, dispatch_logs)
  api-spec/openapi.yaml    — OpenAPI 3.1 소스 오브 트루스
  api-zod/                 — 생성된 Zod 스키마
  api-client/              — 생성된 React Query 훅
```

## Architecture decisions

- **OpenAPI → Zod → TypeScript**: 계층 전체를 단일 스펙에서 생성하여 타입 불일치 차단.
- **공유 유틸리티는 `src/lib/`로 집중**: `message-utils.ts`와 `weather-utils.ts`가 라우터·스케줄러 양쪽에서 import되어 중복 방지.
- **Meta-cron 패턴**: 매 분 DB 설정을 확인해 sendHour/sendMinute 변경 시 내부 cron을 재스케줄. `isActive=false`면 내부 태스크 즉시 정지.
- **withRetry 헬퍼**: Gemini·Telegram·날씨 API는 각각 최대 3회 지수 백오프 재시도 (일시적 503/429 자동 복구).
- **서버 시작 시 환경변수 검증**: 필수 키 누락이면 `process.exit(1)` — 무언의 폴백 대신 명시적 실패.

## Product

5모듈 자동 모닝 발송 앱:

1. **설정(Settings UI)** — 발송 시간, 도시, 키워드, 스케줄 on/off
2. **날씨(Weather API)** — OpenWeatherMap → 한국어 변환
3. **AI 메시지(Gemini)** — 날씨·키워드·톤을 반영한 3줄 메시지 생성
4. **텔레그램 발송** — 수신자별 Telegram Bot API, 재시도 포함
5. **스케줄러(node-cron)** — meta-cron 패턴, 발송 로그 DB 저장

## Gotchas

- `zod/v4`는 `api-server` routes에서 직접 import 금지 → `@workspace/api-zod` 스키마만 사용
- `import * as cron from "node-cron"` — 기본 import 아님 (TypeScript namespace 필요)
- Gemini free plan: 분당 5회 제한 → withRetry + 2초 지수 백오프
- `pnpm run dev` 루트에서 직접 실행 금지 → 워크플로우 또는 `--filter` 사용
- DB 스키마 변경 후 반드시 `pnpm --filter @workspace/db run push` 실행
- 테스트는 esbuild 번들 밖에서 실행 (`vitest run`) — 빌드 없이 ts 직접 실행

## User preferences

- 한국어로 소통
- 코드 주석은 영어로 작성

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
