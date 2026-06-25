const https = require('https');

function get(url) {
  return new Promise((res, rej) => {
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (r) => {
      let d = '';
      r.on('data', (c) => (d += c));
      r.on('end', () => res(d));
    }).on('error', rej);
  });
}

(async () => {
  const js = await get('https://abs.twimg.com/responsive-web/client-web/main.955dd37a.js');
  const idx = js.indexOf('operationName:"ExplorePage"');
  console.log(js.slice(idx - 20, idx + 2500));
})();
