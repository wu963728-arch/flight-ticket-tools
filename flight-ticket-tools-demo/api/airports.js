'use strict';
const { createAmadeus } = require('../lib/amadeus');
const { host, accessToken, resetToken } = createAmadeus();
const cache = new Map();

module.exports = async function airports(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ message: '請使用 GET 搜尋機場。' });
  }
  const keyword = new URL(req.url, 'http://localhost').searchParams.get('keyword')?.trim().toUpperCase();
  if (!keyword || !/^[A-Z0-9 '-]{2,40}$/.test(keyword)) {
    return res.status(400).json({ message: '請輸入至少兩個英文字母的城市名稱或機場代碼。' });
  }
  if (!process.env.AMADEUS_CLIENT_ID || !process.env.AMADEUS_CLIENT_SECRET) {
    return res.status(503).json({ message: '全球機場搜尋尚未連接 Amadeus，可選常用機場或直接輸入三碼機場代碼。' });
  }
  const previous = cache.get(keyword);
  if (previous && Date.now() - previous.time < 3600000) return res.status(200).json(previous.data);
  try {
    const token = await accessToken();
    const params = new URLSearchParams({ subType: 'AIRPORT', keyword, 'page[limit]': '15' });
    const response = await fetch(host + '/v1/reference-data/locations?' + params, {
      headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) {
      if (response.status === 401) resetToken();
      return res.status(502).json({ message: '機場資料來源暫時無法查詢。' });
    }
    const result = await response.json();
    const data = { airports: (result.data || []).filter(item => /^[A-Z]{3}$/.test(item.iataCode)).map(item => ({
      code: item.iataCode, name: item.name, city: item.address?.cityName || '', country: item.address?.countryCode || ''
    })) };
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    cache.set(keyword, { time: Date.now(), data });
    return res.status(200).json(data);
  } catch { return res.status(502).json({ message: '機場搜尋逾時，請稍後再試。' }); }
};
