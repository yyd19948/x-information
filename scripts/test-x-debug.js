const https = require('https');

function get(u) {
  return new Promise((res, rej) => {
    https.get(u, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (r) => {
      let d = '';
      r.on('data', (c) => (d += c));
      r.on('end', () => res({ status: r.statusCode, body: d }));
    }).on('error', rej);
  });
}

(async () => {
  for (const a of ['CNBC', 'cnbc', 'TechCrunch', 'techcrunch', 'Reuters', 'business', 'WSJ']) {
    const { status, body } = await get(`https://syndication.twitter.com/srv/timeline-profile/screen-name/${a}`);
    const hasNext = body.includes('__NEXT_DATA__');
    let entries = 0;
    if (hasNext) {
      const data = JSON.parse(body.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)[1]);
      entries = (data?.props?.pageProps?.timeline?.entries || []).length;
    }
    console.log(a, status, body.length, 'entries', entries);
    await new Promise((r) => setTimeout(r, 300));
  }
})();
