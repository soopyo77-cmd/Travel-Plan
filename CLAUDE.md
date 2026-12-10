# 일본 여행 플래너: 작업 메모

## 꼭 지킬 것
- **답변은 한국어로만** 한다. 영어는 꼭 필요할 때만 쓴다.
- 고친 내용은 **GitHub(main)에 push**한다. Vercel이 자동으로 배포한다.
  - 저장소: https://github.com/soopyo77-cmd/Travel-Plan
  - 배포 주소: https://travel-plan-sage-ten.vercel.app
  - push한 뒤 `git ls-remote origin refs/heads/main`으로 올라갔는지 확인한다.
- **claude.ai 아티팩트에는 올리지 않는다.** 사용자가 직접 요청할 때만 올린다.
- 커밋 메시지는 한국어로 쓴다.
- 스크린샷이나 임시 스크립트는 프로젝트 밖(scratchpad)에 둔다. 루트의 `/*.png`는 .gitignore에 들어 있다.

## 구조 (빌드 없는 순수 JS 정적 페이지)
불러오는 순서: data.js → hotels.js → sights.js → design.js → map.js → prefectures.js → logic.js → autoplan.js → sortable.js → app.js → design-ui.js

- `data.js`: 도시 13곳(JTP_CITIES). 이름, 현 코드, 좌표, 이름표 위치, 하루 경비(엔), 팁, 대표음식(eats)
- `hotels.js`: 도시별 숙소. 여기어때 평점, 평가 수(500건 이상), 링크
- `sights.js`: 도시별 관광지 5곳과 입장료
- `logic.js`: 계획 정규화, 예산 계산, 환전 계획, 원화 100원 단위 반올림, 공유 코드
- `map.js`, `prefectures.js`: SVG 일본 지도, 이름표 배치
- `app.js`: 화면 그리기와 이벤트 처리
- `api/rates.js`: Vercel 서버 기능. Xotelo(트립어드바이저 기반, 무료·키 없음, 비공식)에서 호텔 1박 요금(엔, 1실)을 받아 줌. 브라우저에서 바로 부르면 CORS로 막힘
- `autoplan.js`: 일정 자동 작성. `ruleDays`(무료 규칙 기반: 도착→점심→관광→저녁, 이동일·귀국일 처리), `cleanDays`(AI 응답 정리)
- `api/plan.js`: Vercel 서버 기능. "AI로 일정 채우기" 버튼이 부름. Claude Haiku 5.5(`PLAN_MODEL`로 바꿀 수 있음)에 JSON 스키마로 일정을 받음. 키(`ANTHROPIC_API_KEY`, Vercel 환경변수)가 없거나 실패하면 화면이 무료 `ruleDays`로 대신 채움. 다른 사이트에서 온 요청(origin)은 막고 최대 14일
- `design.js`, `design-ui.js`: 디자인 설정 패널(JD1. 코드)
- 저장: localStorage `jtp.plan.v1`(계획), `jtp.design.v1`(디자인)

## 주요 규칙
- 예산은 **1인 기준**이다. 숙박비는 2인 1실 금액의 절반이고, 마지막 날은 숙박이 없다.
- 도넛 그래프는 항공권을 뺀 "여행 경비"다. 항공권은 표의 합계에만 들어간다.
- 환전 계획은 현지에서 쓸 돈(식비+교통+관광+쇼핑)을 IC카드(교통비), 현금(비율 지정), 카드(나머지)로 나눈다.
- 환율은 open.er-api.com에서 받아 오고, 안 되면 frankfurter, 그것도 안 되면 기준값(logic.js RATE)을 쓴다. 입력칸 옆에 업데이트 날짜를 보여 준다.
- 금액 입력칸에는 쉼표가 자동으로 들어간다(`input.money`).
- 모바일 화면
  - 지도 위 Day 탭이 화면 위에 붙어 있다.
  - 대표음식, 숙소, 관광지는 탭으로 바꿔 본다.
  - 그래프 강조는 눌렀을 때만 된다(터치로 스크롤할 때는 강조하지 않는다).

## 테스트와 확인
- 단위 테스트: `node --test test/*.mjs` (현재 46개 통과)
- 화면 확인: Playwright로 390px(모바일)과 1280px(PC)에서 콘솔 오류가 없는지, 가로로 넘치지 않는지 본다. 스크립트는 scratchpad에 두고, scratchpad 폴더에서 실행한다.
- 이 작업 환경에서는 환율 API 접속이 막혀 있다. 테스트할 때는 응답을 가짜로 만들어 쓴다.

## 남은 할 일 / 사용자 결정 대기
1. 항공권 사진 스캔으로 출발·도착 시간 자동 입력: Anthropic API 키(`ANTHROPIC_API_KEY`, Vercel 환경변수)가 필요하다. Vercel 서버 기능(`api/`)으로 만든다.
2. "AI로 일정표 만들기" 버튼: 2026-12-10 만듦(저렴형 Haiku + 무료 대체). 사용자가 Vercel에 `ANTHROPIC_API_KEY`를 등록해야 AI로 동작한다.
3. 맛집, 숙소, 관광지 목록을 매일 자동 갱신: Google Places API 키가 필요하다(사용자가 아직 정하지 않음).
4. 호텔을 고르면 숙박비에 반영: 가격 데이터가 없다. 도시 평균을 미리 채우고 사용자가 고치는 입력 방식을 제안해 둔 상태다.
   - 2026-12-10: 숙소 탭에서 출발 날짜를 넣으면 호텔별 실제 최저 1박 요금을 /api/rates로 불러와 보여 주고, "예산에 넣기"를 누르면 plan.stayPick[도시]에 저장돼 숙박비가 도시 평균 대신 그 요금으로 계산된다. hotels.js의 `ta`(트립어드바이저 키)가 없는 6곳은 요금 없이 링크만.
   - 2026-12-10: 사용자 요청으로 표시 요금·링크를 아고다로 고정(`ag` 아고다 숙소 번호, partnersearch.aspx 주소에 날짜). 아고다 요금이 없으면 부킹닷컴(영문 이름 `en` + 날짜 검색), 그것도 없으면 최저가 + 여기어때. 받아 온 요금은 세금 전이라 10%를 더해 보여 준다(TAX).
   - 2026-12-10: 출발 날짜(plan.startDate)를 넣으면 숙소 탭의 여기어때 링크에 그 도시 숙박 날짜가 들어가 최저가가 바로 보인다(무료, 키 없음). 구글 호텔·아고다는 주소로 날짜를 넘길 수 없어 뺐다.
   - 2026-12-10: 숙소 탭에서 도시별 체크인·체크아웃 날짜를 직접 정할 수 있다(plan.stayDate[도시] = {in, out}, 없으면 출발 날짜+일정으로 계산, "일정에 맞추기"로 되돌림). 호텔을 고르면 체크인(기본 15:00)·체크아웃(기본 11:00) 시간을 고칠 수 있고(stayPick.ci/co), `L.syncStays`가 일정표에 note `stay:in|out:도시` 항목으로 자동으로 넣는다(고를 때·날짜/시간 바꿀 때·AI 채우기 때 다시 계산). 호텔별 실제 체크인 시간 데이터는 없어서 기본값을 쓴다.
5. 기준 환율 자동 갱신(GitHub Actions): 키 없이 만들 수 있다.
