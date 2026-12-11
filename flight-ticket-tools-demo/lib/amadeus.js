'use strict';
function createAmadeus({ fetchImpl = fetch, env = process.env, now = () => new Date() } = {}) {
  let token;
  let tokenPromise;

  const production = env.AMADEUS_ENV === 'production';
  const host = production ? 'https://api.amadeus.com' : 'https://test.api.amadeus.com';

  async function accessToken() {
    if (token && token.expires > now().getTime() + 30000) return token.value;
    if (tokenPromise) return tokenPromise;
    tokenPromise = (async () => {
      const response = await fetchImpl(host + '/v1/security/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: env.AMADEUS_CLIENT_ID,
          client_secret: env.AMADEUS_CLIENT_SECRET
        }),
        signal: AbortSignal.timeout(8000)
      });
      if (!response.ok) throw new Error('機票資料來源驗證失敗，請管理者確認連線設定。');
      const data = await response.json();
      if (!data.access_token || !Number.isFinite(data.expires_in)) throw new Error('機票資料來源回應異常。');
      token = { value: data.access_token, expires: now().getTime() + data.expires_in * 1000 };
      return token.value;
    })();
    try { return await tokenPromise; } finally { tokenPromise = null; }
  }

  return { host, production, accessToken, resetToken: () => { token = null; } };
}
module.exports = { createAmadeus };
