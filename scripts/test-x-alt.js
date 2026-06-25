const https = require('https');

function get(url, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout }, (r) => {
      let d = '';
      r.on('data', (c) => (d += c));
      r.on('end', () => resolve({ status: r.statusCode, len: d.length, body: d.slice(0, 500) }));
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('timeout')));
  });
}

const urls = [
  'https://rsshub.app/twitter/user/business',
  'https://rsshub.rssforever.com/twitter/user/business',
  'https://nitter.poast.org/business/rss',
  'https://nitter.privacydev.net/business/rss',
  'https://api.vxtwitter.com/business/statuses',
];

(async () => {
  for (const url of urls) {
    try {
      const r = await get(url, 20000);
      console.log(url.split('/').slice(2, 4).join('/'), r.status, r.len, r.body.replace(/\s+/g, ' ').slice(0, 120));
    } catch (e) {
      console.log(url, 'ERR', e.message);
    }
  }
})();
