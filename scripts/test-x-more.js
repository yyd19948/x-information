const https = require('https');
const ACCOUNTS = [
  'Bloomberg', 'CNBC', 'financialtimes', 'TechCrunch', 'verge', 'nytimes',
  'unusual_whales', 'DeItaone', 'zerohedge', 'markets', 'stocktalkweekly',
  'OpenAI', 'AnthropicAI', 'GoogleDeepMind', 'a16z', 'ycombinator',
];

function get(u) {
  return new Promise((res, rej) => {
    https.get(u, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (r) => {
      let d = '';
      r.on('data', (c) => (d += c));
      r.on('end', () => res(d));
    }).on('error', rej);
  });
}

function extract(html) {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return [];
  const data = JSON.parse(m[1]);
  return (data?.props?.pageProps?.timeline?.entries || [])
    .map((e) => e?.content?.tweet)
    .filter(Boolean)
    .map((t) => ({
      created: new Date(t.created_at).getTime(),
      text: (t.full_text || '').slice(0, 60),
      likes: t.favorite_count || 0,
    }));
}

(async () => {
  for (const a of ACCOUNTS) {
    try {
      const h = await get(`https://syndication.twitter.com/srv/timeline-profile/screen-name/${a}`);
      const tw = extract(h);
      const now = Date.now();
      const f3 = tw.filter((t) => now - t.created <= 3 * 864e5);
      const f7 = tw.filter((t) => now - t.created <= 7 * 864e5);
      console.log(a, 'total', tw.length, '3d', f3.length, '7d', f7.length, f3[0]?.text || f7[0]?.text || '');
    } catch (e) {
      console.log(a, 'ERR', e.message);
    }
    await new Promise((r) => setTimeout(r, 400));
  }
})();
