const https = require('https');

function get(u) {
  return new Promise((res, rej) => {
    https.get(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' } }, (r) => {
      let d = '';
      r.on('data', (c) => (d += c));
      r.on('end', () => res({ status: r.statusCode, body: d }));
    }).on('error', rej);
  });
}

(async () => {
  const { status, body } = await get('https://syndication.twitter.com/srv/timeline-profile/screen-name/business');
  console.log('status', status, 'len', body.length, 'body', body.slice(0, 200));
})();
