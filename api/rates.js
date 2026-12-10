/* 호텔 실제 요금: Xotelo(트립어드바이저 기반, 무료·키 없음)에서 받아 엔화 1박 1실 요금으로 돌려줌.
   브라우저에서 바로 부르면 CORS로 막혀서 Vercel 서버 기능으로 대신 부름.
   GET /api/rates?key=g298560-d19858802&in=2027-01-20&out=2027-01-22 */
const KEY = /^g\d{3,9}-d\d{3,10}$/, YMD = /^\d{4}-\d{2}-\d{2}$/;

module.exports = async (req, res) => {
  const { key, in: ci, out: co } = req.query || {};
  if (!KEY.test(key || '') || !YMD.test(ci || '') || !YMD.test(co || '') || co <= ci) {
    res.status(400).json({ error: 'bad request' }); return;
  }
  const url = `https://data.xotelo.com/api/rates?hotel_key=${key}&chk_in=${ci}&chk_out=${co}&currency=JPY`;
  try {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 8000);
    const r = await fetch(url, { signal: ac.signal }).finally(() => clearTimeout(t));
    const j = await r.json();
    const rates = ((j && j.result && j.result.rates) || [])
      .filter(x => x && Number.isFinite(x.rate) && x.rate > 0)
      .map(x => ({ site: String(x.name || x.code || ''), yen: Math.round(x.rate) }))
      .sort((a, b) => a.yen - b.yen);
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400'); // 같은 날짜는 1시간 동안 다시 묻지 않음
    res.status(200).json({ min: rates[0] || null, rates, at: new Date().toISOString() });
  } catch (e) {
    res.status(502).json({ error: 'upstream' });
  }
};
