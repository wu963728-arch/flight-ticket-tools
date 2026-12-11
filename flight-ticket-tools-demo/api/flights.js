'use strict';
const { createAmadeus } = require('../lib/amadeus');
const { validate, datePairs, normalizeOffer } = require('../lib/flights');

function createHandler({ fetchImpl = fetch, env = process.env, now = () => new Date() } = {}) {
  const { host, production, accessToken, resetToken } = createAmadeus({ fetchImpl, env, now });
  const cache = new Map();
  const inFlight = new Map();
  const requests = new Map();

  async function onePair(query, pair, bearer) {
    const params = new URLSearchParams({
      originLocationCode: query.origin, destinationLocationCode: query.destination,
      departureDate: pair.depart, returnDate: pair.back,
      adults: '1', travelClass: 'ECONOMY', currencyCode: 'TWD',
      nonStop: String(query.nonStop), max: '20'
    });
    const response = await fetchImpl(host + '/v2/shopping/flight-offers?' + params, {
      headers: { Authorization: 'Bearer ' + bearer },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) {
      if (response.status === 401) resetToken();
      throw new Error('日期組合查價失敗。');
    }
    const payload = await response.json();
    if (!Array.isArray(payload.data)) throw new Error('機票資料格式異常。');
    return payload.data.map(offer => normalizeOffer(offer, pair, query, payload.dictionaries?.carriers))
      .filter(Boolean);
  }

  async function search(query, pairs) {
    const bearer = await accessToken();
    const offers = new Map();
    let failedPairs = 0;
    for (let index = 0; index < pairs.length; index += 3) {
      const batch = await Promise.allSettled(pairs.slice(index, index + 3).map(pair => onePair(query, pair, bearer)));
      for (const result of batch) {
        if (result.status === 'rejected') { failedPairs++; continue; }
        for (const offer of result.value) {
          if (!offers.has(offer.id) || offers.get(offer.id).amount > offer.amount) offers.set(offer.id, offer);
        }
      }
    }
    if (failedPairs === pairs.length) throw new Error('所有日期查價失敗，請稍後重新搜尋。');
    return {
      provider: 'Amadeus', mode: production ? 'production' : 'test',
      checkedAt: now().toISOString(), searchedPairs: pairs.length, failedPairs,
      offers: [...offers.values()].sort((a, b) => a.amount - b.amount).slice(0, 20)
    };
  }

  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ message: '請使用 POST 搜尋。' });
    }
    let query;
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(now());
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      query = validate(body, today);
    } catch (error) {
      return res.status(400).json({ message: error instanceof SyntaxError ? '查詢格式錯誤。' : error.message });
    }
    if (!env.AMADEUS_CLIENT_ID || !env.AMADEUS_CLIENT_SECRET) {
      return res.status(503).json({ code: 'NOT_CONFIGURED', message: '此網站尚未設定機票資料連線，請管理者依部署說明設定 Amadeus。' });
    }
    const ip = String(req.headers?.['x-forwarded-for'] || 'local').split(',')[0];
    const current = now().getTime();
    for (const [key, value] of requests) if (current - value.start >= 60000) requests.delete(key);
    const limit = requests.get(ip) || { start: current, count: 0 };
    if (limit.count >= 10 || requests.size > 5000) {
      res.setHeader('Retry-After', '60');
      return res.status(429).json({ message: '查詢較頻繁，請一分鐘後再試。' });
    }
    limit.count++;
    requests.set(ip, limit);
    const pairs = datePairs(query, today);
    if (!pairs.length) return res.status(400).json({ message: '沒有可用的未來出發日期，請調整條件。' });
    const key = JSON.stringify(query);
    const cached = cache.get(key);
    if (cached && current - cached.time < 600000) return res.status(200).json({ ...cached.data, cached: true });
    try {
      if (!inFlight.has(key)) inFlight.set(key, search(query, pairs));
      const data = await inFlight.get(key);
      if (!data.failedPairs) {
        if (cache.size >= 100) cache.delete(cache.keys().next().value);
        cache.set(key, { time: now().getTime(), data });
      }
      return res.status(200).json({ ...data, cached: false });
    } catch (error) {
      return res.status(502).json({ message: error.message || '機票資料暫時無法取得。' });
    } finally { inFlight.delete(key); }
  };
}

module.exports = createHandler();
module.exports.createHandler = createHandler;
