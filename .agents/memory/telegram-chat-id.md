---
name: Telegram Chat ID issue
description: "Bad Request: chat not found" 원인 분석 및 해결 방법
---

## 문제
`sendMessage` API에서 `Bad Request: chat not found` 에러 발생.
DB에 저장된 Chat ID가 Telegram에 존재하지 않거나, 봇에 /start 메시지를 보내지 않아 유저 정보가 없을 때 발생.

## 원인 두 가지
1. Chat ID를 수동 입력 시 오타/잘못된 값 입력
2. 유저가 봇에 아직 메시지를 보내지 않아 Telegram이 해당 chat을 인식하지 못함 (봇은 먼저 대화를 시작할 수 없음)

## 해결
- `GET /api/telegram/lookup` 엔드포인트: Telegram `getUpdates`를 호출해 최근 봇에 메시지를 보낸 유저 목록(chatId, firstName, username) 반환
- UI에 "봇에서 찾기" 버튼 추가 → 패널에서 클릭 한 번으로 Chat ID 자동 입력
- 봇 미시작 상태이면 단계별 안내(`@봇 검색 → /start 전송 → 새로고침`) 표시

**Why:** Telegram Bot API는 봇이 먼저 메시지를 보낼 수 없고, 유저가 먼저 대화를 시작해야 Chat ID가 유효해진다. getUpdates가 실질적인 유일한 자동 조회 방법.

**How to apply:** 수신자 추가 시 Chat ID를 직접 입력하는 대신 "찾기" 버튼으로 봇 업데이트에서 선택하도록 UX 유도.
