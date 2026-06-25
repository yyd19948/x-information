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
  const re = /queryId:"([^"]+)",operationName:"SearchTimeline"/g;
  let m;
  while ((m = re.exec(js))) console.log('SearchTimeline', m[1]);
  const re2 = /operationName:"SearchTimeline",queryId:"([^"]+)"/g;
  while ((m = re2.exec(js))) console.log('SearchTimeline2', m[1]);

  const idx = js.indexOf('operationName:"SearchTimeline"');
  if (idx >= 0) console.log('\ncontext:\n', js.slice(idx - 50, idx + 1200));
})();
