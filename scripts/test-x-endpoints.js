const https = require('https');

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (r) => {
      let d = '';
      r.on('data', (c) => (d += c));
      r.on('end', () => resolve({ status: r.statusCode, body: d, len: d.length }));
    }).on('error', reject);
  });
}

const urls = [
  'https://cdn.syndication.twimg.com/timeline/profile?screen_name=sama',
  'https://cdn.syndication.twimg.com/timeline/profile?screen_name=sama&limit=20',
  'https://syndication.twitter.com/srv/timeline-search/?q=AI',
  'https://syndication.twitter.com/srv/timeline-search/?q=AI%20OR%20startup',
  'https://publish.twitter.com/oembed?url=https://x.com/sama/status/1889059531625464090',
];

(async () => {
  for (const url of urls) {
    try {
      const { status, len, body } = await get(url);
      const hasNext = body.includes('__NEXT_DATA__');
      const tweets = (body.match(/"entry_id":"tweet-/g) || []).length;
      console.log(status, len, 'tweets', tweets, 'next', hasNext, url.slice(0, 80));
    } catch (e) {
      console.log('ERR', url.slice(0, 60), e.message);
    }
  }
})();
