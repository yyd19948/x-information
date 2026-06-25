const https = require('https');

const token = decodeURIComponent('AAAAAAAAAAAAAAAAAAAAAGdJ%2BQEAAAAAF5BuJmYo3DCo60MWeykEV7DAzg4%3DTS9kxlEdIURtpw6JuuTJ44oNamSgw1V3upLeJd92GciDSwesWM');

function get(url, headers) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers }, (r) => {
      let d = '';
      r.on('data', (c) => (d += c));
      r.on('end', () => resolve({ status: r.statusCode, body: d }));
    }).on('error', reject);
  });
}

(async () => {
  const q = encodeURIComponent('(AI OR startup OR stock) -is:retweet lang:en');
  const url = `https://api.x.com/2/tweets/search/recent?query=${q}&max_results=10&tweet.fields=created_at,public_metrics,author_id&expansions=author_id&user.fields=username,name`;
  const r = await get(url, { Authorization: `Bearer ${token}` });
  console.log('status', r.status, r.body.slice(0, 300));
})();
