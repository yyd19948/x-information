const https = require('https');

const PUBLIC_BEARER = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';

function request(method, url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request({
      hostname: u.hostname,
      path: u.pathname + u.search,
      method,
      headers: {
        'User-Agent': 'Mozilla/5.0',
        Authorization: PUBLIC_BEARER,
        'x-twitter-active-user': 'yes',
        ...headers,
      },
    }, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => resolve({ status: res.statusCode, body: d }));
    });
    req.on('error', reject);
    req.end();
  });
}

(async () => {
  const g = await request('POST', 'https://api.x.com/1.1/guest/activate.json');
  const guest = JSON.parse(g.body).guest_token;
  const h = { 'x-guest-token': guest };

  const urls = [
    'https://api.x.com/1.1/search/typeahead.json?q=AI%20startup&result_type=users',
    'https://api.x.com/1.1/users/search.json?q=artificial%20intelligence&count=5',
    'https://api.x.com/2/users/by/username/sama',
  ];
  for (const url of urls) {
    const r = await request('GET', url, h);
    console.log(url.split('.com')[1], r.status, r.body.slice(0, 300));
  }
})();
