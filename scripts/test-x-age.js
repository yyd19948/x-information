const https = require('https');
const ACCOUNTS = ['sama', 'naval', 'paulg', 'karpathy', 'pmarca', 'elonmusk', 'ylecun', 'sundarpichai', 'benedictevans', 'Reuters', 'business', 'WSJ'];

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
    .map((t) => ({ created: new Date(t.created_at).getTime(), text: (t.full_text || '').slice(0, 50) }));
}

(async () => {
  let w7 = 0;
  let w14 = 0;
  for (const a of ACCOUNTS) {
    const h = await get(`https://syndication.twitter.com/srv/timeline-profile/screen-name/${a}`);
    const tw = extract(h);
    const now = Date.now();
    const f7 = tw.filter((t) => now - t.created <= 7 * 864e5).length;
    const f14 = tw.filter((t) => now - t.created <= 14 * 864e5).length;
    w7 += f7;
    w14 += f14;
    console.log(a, f7, f14);
    await new Promise((r) => setTimeout(r, 400));
  }
  console.log('total 7d', w7, '14d', w14);
})();
