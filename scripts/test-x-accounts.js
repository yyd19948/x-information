const https = require('https');

const ACCOUNTS = ['sama', 'naval', 'paulg', 'karpathy', 'pmarca', 'elonmusk', 'ylecun', 'sundarpichai'];

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' } }, (r) => {
      let d = '';
      r.on('data', (c) => (d += c));
      r.on('end', () => resolve(d));
    }).on('error', reject);
  });
}

function extractTweets(html, screenName) {
  const items = [];
  const nextMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!nextMatch) return items;
  const data = JSON.parse(nextMatch[1]);
  const entries = data?.props?.pageProps?.timeline?.entries || [];
  for (const entry of entries) {
    const tweet = entry?.content?.tweet;
    if (!tweet?.id_str) continue;
    items.push({
      id: tweet.id_str,
      text: tweet.full_text || '',
      created_at: new Date(tweet.created_at).toISOString(),
      screenName,
    });
  }
  return items;
}

const MAX_AGE = 3 * 24 * 60 * 60 * 1000;

(async () => {
  for (const acc of ACCOUNTS) {
    try {
      const html = await get(`https://syndication.twitter.com/srv/timeline-profile/screen-name/${acc}`);
      const tweets = extractTweets(html, acc);
      const fresh = tweets.filter((t) => Date.now() - new Date(t.created_at) <= MAX_AGE);
      console.log(acc, 'total', tweets.length, 'fresh3d', fresh.length, fresh[0]?.text?.slice(0, 60) || '');
      await new Promise((r) => setTimeout(r, 500));
    } catch (e) {
      console.log(acc, 'ERR', e.message);
    }
  }
})();
