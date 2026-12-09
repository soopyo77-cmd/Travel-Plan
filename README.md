# 일본 여행 플래너

지도에서 도시를 고르면 날짜별 일정·1인 예산(원화)·대표음식·숙소·관광지를 한 화면에서 짤 수 있는 정적 웹페이지입니다. 빌드 과정 없이 `index.html`만 열면 동작합니다.

## Vercel에 올리기
1. 이 저장소를 GitHub에 올립니다.
2. https://vercel.com 에서 GitHub로 로그인 → **Add New… → Project** → 이 저장소 **Import**.
3. Framework Preset은 **Other**, Build Command·Output Directory는 비워 두고 **Deploy**.

배포된 사이트에서는 페이지를 열 때 오늘의 원·엔 환율을 자동으로 불러옵니다(open.er-api.com, 실패하면 frankfurter.app). 둘 다 실패하면 `logic.js`의 기준 환율(`RATE`)을 씁니다.

## 개발
- 테스트: `node --test test/*.mjs`
- 데이터: `data.js`(도시·경비·대표음식), `hotels.js`(숙소 평점), `sights.js`(관광지)
- 금액은 모두 1인 기준이며 대략적인 추정치입니다.
