/* AI 일정표: Claude(Anthropic API)가 Day별 일정을 써 줌.
   키(ANTHROPIC_API_KEY)는 Vercel 환경변수에만 두고 브라우저에는 보내지 않음.
   POST /api/plan  { cities: ['osaka','osaka','kyoto'], startDate: '2027-01-20', wish: '맛집 위주',
                     want: [{c:'osaka',k:'sight',n:'오사카성'}](고른 곳만으로), fixed: [[{time,title}]](체크인·체크아웃, 그 시간은 비움) }
   → { days: [[{time,title,yen}], ...] }
   키가 없으면 503 { error: 'nokey' } → 화면에서 무료 자동 채우기로 대신함 */
const C = require('../data.js');
const S = require('../sights.js');
require('../restaurants.js'); // C[도시].foods(맛집)를 붙임
const { cleanDays } = require('../autoplan.js');

const MODEL = process.env.PLAN_MODEL || 'claude-haiku-5-5'; // 저렴형. 1회 약 5원
const MAX_DAYS = 14;
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const WD = ['일', '월', '화', '수', '목', '금', '토'];

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['days'],
  properties: {
    days: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['items'],
        properties: {
          items: {
            type: 'array',
            items: {
              type: 'object', additionalProperties: false, required: ['time', 'title', 'yen'],
              properties: { time: { type: 'string' }, title: { type: 'string' }, yen: { type: 'integer' } },
            },
          },
        },
      },
    },
  },
};

function buildPrompt(cities, startDate, wish, want = [], fixed = []) {
  const used = [...new Set(cities)];
  const info = used.map(id => {
    const c = C[id];
    const eats = c.eats.map(e => `${e.name} · ${e.area} (${e.yen}엔)`).join(', ');
    const sights = (S[id] || []).map(s => `${s.name} · ${s.area} (${s.yen ? s.yen + '엔' : '무료'})`).join(', ');
    return `- ${c.name}: 관광지 ${sights} / 대표음식 ${eats} / 팁 ${c.tip}`;
  }).join('\n');
  const days = cities.map((id, i) => {
    let date = '';
    if (startDate) { const d = new Date(startDate + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + i); date = ` (${d.toISOString().slice(5, 10)} ${WD[d.getUTCDay()]})`; }
    return `Day ${i + 1}${date}: ${C[id].name}`;
  }).join('\n');
  const picks = want.length ? used.map(id => {
    const e = want.filter(w => w.c === id && w.k === 'eat').map(w => w.n), s = want.filter(w => w.c === id && w.k === 'sight').map(w => w.n);
    return e.length || s.length ? `- ${C[id].name}: 관광지 ${s.join(', ') || '없음'} / 음식 ${e.join(', ') || '없음'}` : '';
  }).filter(Boolean).join('\n') : '';
  const fixedTxt = fixed.map((f, i) => (f && f.length ? `Day ${i + 1}: ${f.map(x => `${x.time} ${x.title}`).join(', ')}` : '')).filter(Boolean).join('\n');
  return `일본 여행 일정표를 Day별로 짜 주세요.

[날짜별 도시]
${days}

${picks ? '[도시 정보: 금액·동네 참고용]' : '[도시 정보: 이 목록을 우선 쓰고, 필요하면 그 도시의 유명한 곳을 더해도 됩니다]'}
${info}
${wish ? `\n[여행자 요청]\n${wish}\n` : ''}${picks ? `\n[여행자가 고른 곳: 이것만 넣기]\n${picks}\n- 위 목록에 있는 관광지·음식만 넣고, 그 밖의 항목은 아무것도 넣지 마세요(도착·이동·귀국 항목도 넣지 않음. 시간을 정할 때만 고려).\n- 고른 곳은 모두 그 도시의 Day에 한 번씩 넣고, 같은 동네끼리 같은 날에 묶어 동선과 시간을 추천해 주세요. 하루에 몰리지 않게 나눠 주세요.\n` : ''}${fixedTxt ? `\n[이미 정해진 일정: 바꾸지 말고 이 시간은 비워 두기]\n${fixedTxt}\n` : ''}
[규칙]
- Day 1은 오전에 도착, 마지막 Day는 오후에 공항으로 이동해 귀국합니다(여행이 하루면 도착만).
- 도시가 바뀌는 날은 아침에 이동 항목을 넣습니다.
- ${picks ? '고른 곳이 적은 날은 비어 있어도 됩니다.' : '하루 4~6개 항목: 오전 관광, 점심, 오후 관광, 저녁.'} 같은 동네끼리 묶어 이동을 줄입니다.
- 같은 관광지·음식은 여행 중 한 번만.
- 호텔 체크인·체크아웃 항목은 넣지 않습니다(앱이 따로 넣음).
- time은 "HH:00" 24시간 형식. title은 "이름 · 동네" 형태의 짧은 한국어(40자 이내), 식사는 "점심 "·"저녁 "으로 시작.
- yen은 1인 예상 금액(입장료·식사비, 무료면 0).
- days 배열 길이는 정확히 ${cities.length}개.`;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ error: 'method' }); return; }
  // 다른 사이트에서 이 기능을 불러 크레딧을 쓰지 못하게 같은 사이트에서 온 요청만 받음
  const origin = req.headers && (req.headers.origin || req.headers.referer) || '';
  const host = req.headers && req.headers.host || '';
  if (origin && host && !origin.replace(/^https?:\/\//, '').startsWith(host)) { res.status(403).json({ error: 'origin' }); return; }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const cities = body && Array.isArray(body.cities) ? body.cities : [];
  if (!cities.length || cities.length > MAX_DAYS || !cities.every(c => typeof c === 'string' && C[c])) {
    res.status(400).json({ error: 'bad request' }); return;
  }
  const startDate = typeof body.startDate === 'string' && YMD.test(body.startDate) ? body.startDate : '';
  const wish = typeof body.wish === 'string' ? body.wish.trim().slice(0, 200) : '';
  const want = (Array.isArray(body.want) ? body.want : []).filter(w => w && C[w.c] && (w.k === 'eat' || w.k === 'sight') && typeof w.n === 'string')
    .slice(0, 80).map(w => ({ c: w.c, k: w.k, n: w.n.slice(0, 60) }))
    .filter(w => (w.k === 'eat' ? [...C[w.c].eats, ...(C[w.c].foods || [])] : S[w.c] || []).some(x => x.name === w.n)); // 앱 목록에 있는 이름만
  const fixed = (Array.isArray(body.fixed) ? body.fixed : []).slice(0, MAX_DAYS).map(d => (Array.isArray(d) ? d : []).slice(0, 4)
    .filter(x => x && /^\d{2}:\d{2}$/.test(x.time) && typeof x.title === 'string').map(x => ({ time: x.time, title: x.title.slice(0, 60) })));

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) { res.status(503).json({ error: 'nokey' }); return; }

  try {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 50000);
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: ac.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2026-10-21' },
      body: JSON.stringify({
        model: MODEL, max_tokens: 8000,
        output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
        system: '당신은 일본 여행 일정을 짜는 도우미입니다. 한국인 여행자를 위해 현실적인 동선으로 짭니다.',
        messages: [{ role: 'user', content: buildPrompt(cities, startDate, wish, want, fixed) }],
      }),
    }).finally(() => clearTimeout(t));
    const j = await r.json();
    if (!r.ok) { res.status(502).json({ error: 'upstream', status: r.status, type: j && j.error && j.error.type }); return; }
    if (j.stop_reason === 'refusal' || j.stop_reason === 'max_tokens') { res.status(502).json({ error: j.stop_reason }); return; }
    const text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    const days = cleanDays(JSON.parse(text), cities.length);
    res.status(200).json({ days, model: MODEL });
  } catch (e) {
    res.status(502).json({ error: 'upstream' });
  }
};
module.exports.config = { maxDuration: 60 };
module.exports.buildPrompt = buildPrompt;
