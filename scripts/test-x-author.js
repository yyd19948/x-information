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
  const xml = await get('https://news.google.com/rss/search?q=' + encodeURIComponent('site:x.com AI startup') + '&hl=en-US&gl=US&ceid=US:en');
  const titles = [...xml.matchAll(/<title>(.*?)<\/title>/g)].slice(1);
  let withMention = 0;
  const mentions = new Set();
  for (const t of titles) {
    const ms = [...t[1].matchAll(/@([A-Za-z0-9_]{1,15})/g)];
    if (ms.length) withMention++;
    ms.forEach((m) => mentions.add(m[1]));
  }
  console.log('titles', titles.length, 'with @', withMention, 'unique mentions', mentions.size);
  console.log([...mentions].slice(0, 20));
})();
