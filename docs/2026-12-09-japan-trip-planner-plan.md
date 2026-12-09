# 일본 여행 플래너 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 지도에서 도시를 고르면 맛집·숙소·경비가 모이고, 예산 그래프·일정표·준비물·공유가 한 화면에 이어지는 웹 페이지.

**Architecture:** 정적 페이지(Claude 아티팩트로 배포). 순수 계산 로직(`logic.js`)과 내장 데이터(`data.js`)를 화면 코드(`app.js`)와 분리해, 나중에 B/C안으로 옮길 때 로직·데이터를 그대로 재사용한다.

**Tech Stack:** HTML/CSS/바닐라 JS, 인라인 SVG, `CompressionStream`, Node `node:test`.

**Spec:** `docs/2026-12-09-japan-trip-planner-design.md`

## Global Constraints
- 외부 fetch 금지(아티팩트 CSP) → 환율은 기본값 1엔 = 9.4원, 직접 수정 가능. 확인용 링크 제공.
- URL 해시로 상태 전달 불가 → 공유는 "공유 코드"(접두사 `JP1.`, deflate-raw + base64url) 복사/붙여넣기.
- 같은 브라우저 자동 저장: localStorage 키 `jtp.plan.v1`, 실패해도 동작.
- 도시 12곳(설계서 목록). 금액은 엔화 기준 추정치이며, 화면에 그렇게 표시한다.
- 360px 폭에서도 깨지지 않음. 드래그 외에 버튼으로도 일정 이동(터치 대응).

## Review Focus
1. 잘못된/잘린 공유 코드 붙여넣기 → 오류 메시지, 기존 계획 유지.
2. 인원 0·음수·빈칸 → 1로 보정. 박수 0 → 0박으로 계산(예산 음수 없음).
3. 도시를 경로에서 빼면 그 도시 일정 항목은 사라지지 않고 남은 날로 옮겨짐.
4. 저장된 옛/손상 데이터 → 기본 계획으로 시작, 크래시 없음.
5. 예산 항목을 직접 입력 후 비우면 자동 계산값으로 돌아감.

---

### Task 1: logic.js + 테스트
**Files:** Create `japan-trip-planner/logic.js`, `japan-trip-planner/test/logic.test.mjs`

**Interfaces (Produces, `globalThis.JTP` 및 CommonJS export):**
- `defaultPlan(): Plan` — `{v:1, people:2, rate:9.4, start:'', stops:[], flightKrw:0, overrides:{}, days:[], checklist:[]}`
- `normalizePlan(raw): Plan` — 누락/잘못된 필드 보정(Review 2,4)
- `buildDays(plan): {index, city}[]` — 총일수 = Σnights + 1, 마지막 날은 마지막 도시
- `syncDays(plan): Plan` — `plan.days` 길이를 buildDays에 맞춤, 넘친 항목은 마지막 날로(Review 3)
- `estimateBudget(plan, cities): {key,label,yen,auto,manual}[]` — keys: flight, stay, food, transport, sights, shopping. 방수 = ceil(people/2)
- `moveItem(plan, fromDay, fromIdx, toDay, toIdx): Plan`
- `encodePlan(plan): Promise<string>` / `decodePlan(code): Promise<Plan>` — 실패 시 throw Error('코드를 읽을 수 없어요')
- `yenToKrw(yen, rate)`, `fmtYen`, `fmtKrw`

- [ ] 테스트 작성: budget 2인 도쿄 3박 숙박 = 3 × 1실 × hotelYen; 인원 -3 → 1; override '' → auto; encode→decode 왕복 동일; decode('JP1.zzz') reject; 도시 제거 시 항목 보존.
- [ ] `node --test` 실패 확인 → 구현 → 통과 확인.

### Task 2: data.js (도시 12곳)
`JTP_CITIES = {id:{name, ja, lon, lat, label:{dx,dy,anchor}, daily:{hotel, food, transport, sights, shopping}, eats:[{name,area,kind,yen}], stays:[{name,area,tier,yen}], tip}}`
- [ ] 각 도시 맛집 4~5, 숙소 3. 테스트: 12개, 필드 모두 숫자.

### Task 3: index.html + app.js 화면
- 지도 SVG(간략 해안선 + 오키나와 인셋), 도시 클릭 → 패널, "경로에 추가(박수)".
- 설정(출발일·인원·100엔=원), 예산 도넛 + 항목 행(직접 입력 칸), 일정표(드래그 + ▲▼ + 날짜 이동), 준비물, 공유(코드 생성/복사/불러오기, 카톡 요약 복사).
- [ ] Playwright로 360px·1280px 스크린샷 확인, 콘솔 오류 0, 공유 왕복 동작 확인.

### Task 4: 배포
- [ ] publish_files로 아티팩트 게시, 링크 전달.
